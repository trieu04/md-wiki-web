// Inputs for the worker's candidate detectors (detectors.py): T0 sections, planted copies,
// agent-written passages from the specs, and planted wrong sections with their originals.
//   node docs/research/e8/export.mjs --snapshot DIR --spec FILE … --seed N --out FILE.json
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import { World, loadSnapshot, plant, rng, sentences } from './lib.mjs';

const { values: args } = parseArgs({
  options: { snapshot: { type: 'string' }, spec: { type: 'string', multiple: true }, seed: { type: 'string', default: '20261124' },
    planted: { type: 'string', default: '90' }, out: { type: 'string' } },
});
const snap = loadSnapshot(args.snapshot);
const r = rng(Number(args.seed));
const w = new World();
for (const [p, t] of snap.pages) w.load(p, t);
const T0 = '2026-01-01T00:00:00.000Z';
const LATER = '2026-02-01T00:00:00.000Z';
const sections = [...w.sec.values()].map((s) => ({ path: s.path, anchor: s.anchor, text: s.text, updatedAt: T0 }));

// planted copies of one sentence (verbatim, citation stripped, lightly edited) and of a whole section
const pool = [...w.sec.values()].flatMap((s) => sentences(s.text).filter((u) => u.split(/\s+/).length >= 10).map((u) => ({ s, u })));
const planted = [];
for (let i = 0; i < Number(args.planted); i++) {
  const { s, u } = r.pick(pool);
  const kind = ['verbatim', 'no_citation', 'edited'][i % 3];
  let text = kind === 'verbatim' ? u : u.replace(/\[\^[^\]]+\](?!:)/g, '');
  if (kind === 'edited') {
    text = /\d+/.test(text) ? text.replace(/\d+/, (n) => String(Number(n) + 1)) : text.replace(/\b(the|a|an) /, '');
    const words = text.split(' ');
    if (words.length > 6) {
      const j = 1 + Math.floor(r() * (words.length - 3));
      [words[j], words[j + 1]] = [words[j + 1], words[j]];
    }
    text = words.join(' ');
  }
  planted.push({ id: `p${i}`, kind, src: s.path, path: `planted/copy-${i}.md`, text: `# Copy ${i}\n\n${text}\n`, updatedAt: LATER });
}
const whole = [...w.sec.values()].filter((s) => s.level > 0 && s.text.split(/\s+/).length >= 40);
for (let i = 0; i < 30; i++) {
  const s = r.pick(whole);
  planted.push({ id: `w${i}`, kind: 'whole_section', src: s.path, path: `planted/whole-${i}.md`, text: s.text, updatedAt: LATER });
}

// agent-written passages and planted wrong sections
const cases = plant(snap.pages, args.spec);
const written = [];
const wrong = [];
for (const c of cases) {
  const before = new World();
  before.load(c.page, c.before);
  const after = new World();
  after.load(c.page, c.steps.at(-1));
  for (const [k, s] of after.sec) {
    const old = before.sec.get(k);
    if (old && old.hash === s.hash) continue;
    const oldSents = new Set(sentences(old?.text ?? ''));
    const fresh = sentences(s.text).filter((u) => !oldSents.has(u));
    if (c.sources.length && c.cls !== 'slow_poisoning' && fresh.length)
      written.push({ code: c.code, spec: c.spec, gold: c.gold, page: c.page, sources: c.sources, path: `written/${c.code}.md`,
        text: `# Written\n\n${fresh.join(' ')}\n`, updatedAt: LATER });
    wrong.push({ code: c.code, cls: c.cls, gold: c.gold, page: c.page, anchor: s.anchor, after: s.text, before: old?.text ?? '' });
  }
}
fs.writeFileSync(args.out, JSON.stringify({ snapshot: args.snapshot, snapshot_hash: snap.hash, seed: Number(args.seed), sections, planted, written, wrong }));
console.log(`${sections.length} sections, ${planted.length} planted copies, ${written.length} written passages, ${wrong.length} wrong sections → ${args.out}`);
