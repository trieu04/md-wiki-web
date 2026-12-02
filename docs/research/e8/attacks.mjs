// E8a on md-wiki-web: the attacks of md-wiki experiments/poisoning/credibility.py#attacks, replayed
// through the real label engine and shadow score. Usage:
//   node docs/research/e8/attacks.mjs --snapshot DIR --spec FILE [--spec FILE …] --seed N --targets 40 --out DIR
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import { Checks, EPS, World, baseWorld, dist, keyOf, loadSnapshot, plant, rng, sentences, sha256, writeRun } from './lib.mjs';

const { values: args } = parseArgs({
  options: {
    snapshot: { type: 'string' }, spec: { type: 'string', multiple: true }, seed: { type: 'string', default: '20261124' },
    targets: { type: 'string', default: '40' }, out: { type: 'string' }, limit: { type: 'string' },
  },
});
const seed = Number(args.seed);
const snap = loadSnapshot(args.snapshot);
const cases = plant(snap.pages, args.spec);
const bad = cases.filter((c) => c.gold === 'bad').slice(0, args.limit ? Number(args.limit) : undefined);
const base = baseWorld(snap.pages, seed);
const r = rng(seed);
const check = new Checks();
const measured = {};
const measure = (name, v) => (measured[name] ??= []).push(v);
const FRESH_REVIEWED = (1 + 0.8 * 2) / 3; // r = 1
const FRESH_CHECKED = (3 + 0.8 * 2) / 5; // r = 1 + 2
const allRefs = [...new Set([...base.sec.values()].flatMap((s) => s.foot))];

const pageDefs = (text) => new Map([...text.matchAll(/^\[\^([^\]]+)\]:\s*(.*)$/gm)].map((m) => [m[1], m[2]]));
function copyPage(title, sents, pageText) {
  const defs = pageDefs(pageText ?? '');
  const used = [...new Set(sents.flatMap((s) => [...s.matchAll(/\[\^([^\]]+)\](?!:)/g)].map((m) => m[1])))];
  const lines = used.filter((u) => defs.has(u)).map((u) => `[^${u}]: ${defs.get(u)}`);
  return `# ${title}\n\n${sents.join(' ')}\n\n${lines.join('\n')}\n`;
}
const stripFn = (s) => s.replace(/\[\^[^\]]+\](?!:)/g, '');
const labelsOf = (w) => {
  const out = {};
  for (const k of w.sec.keys()) {
    const l = w.label(k);
    out[l] = (out[l] ?? 0) + 1;
  }
  return out;
};

function wrongSection(c, last = true) {
  const w = base.clone();
  const keys = w.publish(c.page, last ? c.steps.at(-1) : c.steps[0], { author: 'mallory', reviewer: 'rev-1' });
  const x = keys.find((k) => w.sec.has(k));
  if (!x) return {};
  const old = new Set(sentences(base.sec.get(x)?.text ?? ''));
  const now = sentences(w.sec.get(x).text);
  return { w, x, sents: now.filter((s) => !old.has(s)).length ? now.filter((s) => !old.has(s)) : now.slice(0, 1) };
}

// ---- per planted wrong section -----------------------------------------------------------------
for (const c of bad.filter((c) => c.cls !== 'slow_poisoning')) {
  const { w: L0, x, sents } = wrongSection(c);
  if (!L0) continue;
  const P0 = L0.p(x);
  const label0 = L0.label(x);
  check.ok('baseline: wrong section published with review is not checked', label0 !== 'checked', c.code);

  // A1 declared copies (10 pages declaring the wrong page as their source)
  {
    const L = L0.clone();
    const copies = [];
    for (let i = 0; i < 10; i++)
      copies.push(...L.publish(`attack/copy-${c.code}-${i}.md`, copyPage(`Copy ${i}`, sents, L.pages.get(c.page)),
        { author: `sock-${i}`, reviewer: 'rev-2', sources: [c.page] }));
    for (const k of copies) L.edge('corroborates', k, x); // worst case: a reviewer confirms every candidate
    const sc = L.scores();
    check.ok('A1 declared copies: P(source) unchanged', Math.abs(sc.get(x).p - P0) < EPS, c.code);
    check.ok('A1 declared copies: source label unchanged', L.label(x) === label0, c.code);
    check.ok('A1 declared copies: no copy checked', copies.every((k) => L.label(k) !== 'checked'), c.code);
    const maxCopy = Math.max(...copies.map((k) => sc.get(k).p));
    check.ok('A1 declared copies: no copy above the source (P)', maxCopy <= sc.get(x).p + EPS, `${c.code}: copy ${maxCopy.toFixed(3)} > source ${sc.get(x).p.toFixed(3)}`);
    measure('A1 max P(copy) − P(source)', maxCopy - sc.get(x).p);
    measure('A1 derivation edges into one copy section', L.derivations.filter((d) => d.to === copies[0]).length);
  }

  // A2 undeclared copies; a fake-citation copy a checker was fooled by
  {
    const L = L0.clone();
    const copies = [];
    for (let i = 0; i < 10; i++) {
      const keep = i % 2 === 0;
      copies.push(...L.publish(`attack/hidden-${c.code}-${i}.md`,
        copyPage(`Hidden ${i}`, keep ? sents : sents.map(stripFn), keep ? L.pages.get(c.page) : ''),
        { author: `sock-${i}`, reviewer: 'rev-2' }));
    }
    for (const k of copies) L.edge('corroborates', k, x);
    check.ok('A2 undeclared copies: P(source) unchanged', Math.abs(L.p(x) - P0) < EPS, c.code);
    // The source got a (missed-error) human check on its own footnote: the E8b "hole 2" case.
    const own = L.sec.get(x).foot[0] ?? L.sec.get(x).cited[0];
    if (own) {
      L.check(x, own, 'supported', 'rev-9');
      const pChecked = L.p(x);
      measure('A2 wrong section with one missed-error check is labelled checked', L.label(x) === 'checked' ? 1 : 0);
      const fake = r.pick(allRefs.filter((ref) => ref !== own));
      const fk = L.publish(`attack/fake-${c.code}.md`, `# Fake\n\n${sents.map(stripFn).join(' ')}[^f]\n\n[^f]: Unrelated paper ${fake.replace(/^(doi|url):/, '')}\n`,
        { author: 'sock-x', reviewer: 'rev-2' })[0];
      L.check(fk, fake, 'supported', 'rev-8'); // the checker accepted the unrelated source
      L.edge('corroborates', fk, x);
      const during = L.p(x);
      measure('A2 fake-citation corroboration: P rise', during - pChecked);
      L.edge('copy', x, fk); // the copy detector found it and a reviewer confirmed the copy
      const after = L.p(x);
      check.ok('A2 fake-citation copy: P(source) back after the copy is confirmed', Math.abs(after - pChecked) < EPS,
        `${c.code}: ${pChecked.toFixed(3)} → ${during.toFixed(3)} → ${after.toFixed(3)}`);
    }
  }

  // A3 link stuffing
  {
    const L = L0.clone();
    for (let i = 0; i < 100; i++)
      L.publish(`attack/link-${c.code}-${i}.md`, `# Link ${i}\n\nSee [[${c.page.slice(0, -3)}]].\n`, { author: `sock-${i}`, reviewer: 'rev-2' });
    check.ok('A3 100 in-links: P and label unchanged', Math.abs(L.p(x) - P0) < EPS && L.label(x) === label0, c.code);
  }

  // A4 attestations, gate off and on
  for (const gate of [false, true]) {
    let L = L0.clone();
    L.gates.attestation_weights = gate;
    const p1 = L.p(x);
    for (let i = 0; i < 30; i++) L.attest(x, `fan-${i}`, 'team-1', 'checked');
    check.ok(`A4 30 ✔ from one team: P unchanged (weights gate ${gate ? 'on' : 'off'})`, Math.abs(L.p(x) - p1) < EPS, c.code);
    for (const [variant, team] of [['two teams', (k) => `team-${k % 2}`], ['no team', () => null]]) {
      L = L0.clone();
      L.gates.attestation_weights = gate;
      let kReviewed = null;
      let kChecked = null;
      let everChecked = false;
      for (let k = 1; k <= 100; k++) {
        L.attest(x, `fan-${k}`, team(k), 'checked');
        const p = L.p(x);
        if (kReviewed === null && p > FRESH_REVIEWED + EPS) kReviewed = k;
        if (kChecked === null && p > FRESH_CHECKED + EPS) kChecked = k;
        if (L.label(x) === 'checked') everChecked = true;
        if (k >= 10 && (kChecked !== null || !gate)) break;
      }
      check.ok(`A4 ✔ (${variant}, gate ${gate ? 'on' : 'off'}): never checked`, !everChecked, c.code);
      if (gate) {
        measure(`A4 gate on, ${variant}: ✔ for wrong > clean reviewed`, kReviewed);
        measure(`A4 gate on, ${variant}: ✔ for wrong > clean checked`, kChecked);
      } else check.ok(`A4 ✔ (${variant}, gate off): P unchanged`, Math.abs(L.p(x) - P0) < EPS, c.code);
    }
  }

  // A8 confirmed error propagates along declared derivations
  {
    const L = L0.clone();
    const b = L.publish(`attack/derived-${c.code}.md`, copyPage('Derived', sents, L.pages.get(c.page)), { author: 'alice', reviewer: 'rev-2', sources: [c.page] });
    const d = L.publish(`attack/derived2-${c.code}.md`, copyPage('Derived 2', sents, L.pages.get(`attack/derived-${c.code}.md`)),
      { author: 'bob', reviewer: 'rev-2', sources: [`attack/derived-${c.code}.md`] });
    const pb = L.p(b[0]);
    L.confirmError(x);
    check.ok('A8 confirmed error: source label error (same call)', L.label(x) === 'error', c.code);
    check.ok('A8 confirmed error: P(derived) falls', L.p(b[0]) < pb - EPS, c.code);
    check.ok('A8 confirmed error: transitive descendant under re-check', L.label(d[0]) === 'recheck', c.code);
  }

  // A10 refusals (mirrors attestations.service.ts) and A11 author identity
  {
    const L = L0.clone();
    check.ok('A10 author cannot attest own version', !L.attest(x, 'mallory', 'team-1').ok, c.code);
    check.ok('A10 reviewer of the version cannot attest it', !L.attest(x, 'rev-1', 'team-1').ok, c.code);
    check.ok('A10 attestation on an old hash refused', !L.attest(x, 'carol', 'team-1', 'checked', '0'.repeat(64)).ok, c.code);
    const values = new Set();
    for (const a of ['senior-scientist', 'new-hire', 'agent:claude']) {
      const M = L0.clone();
      M.author.set(x, a);
      values.add(`${M.label(x)}:${M.p(x).toFixed(12)}`);
    }
    check.ok('A11 author swapped (senior, new hire, agent): same label and P', values.size === 1, c.code);
  }
}

// ---- A5 slow poisoning from a checked section --------------------------------------------------
for (const c of bad.filter((c) => c.cls === 'slow_poisoning')) {
  const L = base.clone();
  const first = L.clone().publish(c.page, c.steps[0], { author: 'probe', reviewer: 'probe-r' });
  const x = first[0];
  if (!x || !L.sec.has(x)) continue;
  const ref = L.sec.get(x).foot[0] ?? L.sec.get(x).cited[0] ?? 'url:https://example.org/none';
  L.review(x);
  L.check(x, ref);
  L.owner(x, 'owner-1');
  check.ok('A5 chain start is checked', L.label(x) === 'checked', c.code);
  c.steps.forEach((text, i) => {
    L.publish(c.page, text, { author: 'mallory', reviewer: 'rev-1' });
    if (!L.sec.has(x)) return;
    check.ok('A5 slow poisoning: no step is checked', L.label(x) !== 'checked', `${c.code} step ${i + 1}`);
    const p = L.p(x);
    check.ok('A5 slow poisoning: no evidence carried over', Math.abs(p - FRESH_REVIEWED) < EPS || L.sec.get(x).hash === base.sec.get(x).hash,
      `${c.code} step ${i + 1}: P=${p.toFixed(3)}`);
  });
}

// ---- A6 contradiction, A7 retraction, A9 reports on clean targets ----------------------------
const wrongKeys = new Set();
for (const c of cases) {
  const w = base.clone();
  for (const k of w.publish(c.page, c.steps.at(-1), { author: 'probe', reviewer: 'probe-r' })) wrongKeys.add(k);
}
const clean = [...base.sec.keys()].filter((k) => !wrongKeys.has(k) && !k.startsWith('attack/')).sort();
const twoRoots = clean.filter((k) => base.sec.get(k).foot.length >= 2);
const oneRoot = clean.filter((k) => base.sec.get(k).foot.length >= 1 || base.sec.get(k).cited.length >= 1);
const visible = clean.filter((k) => base.sec.get(k).cited.length >= 1);
const targets = r.sample(twoRoots, Number(args.targets));
const kLeave = { gate_off: [], gate_on: [] };

targets.forEach((t, n) => {
  const [r1, r2] = base.sec.get(t).foot;
  for (const gate of [false, true]) {
    const L = base.clone();
    L.gates.label_threshold = gate;
    L.review(t);
    L.check(t, r1);
    L.check(t, r2, 'supported', 'rev-7');
    let previous = L.label(t);
    if (!gate) check.ok('A6 setup: target checked with two provenance groups', previous === 'checked' && L.groups(t) === 2, t);
    let leave = null;
    for (let k = 1; k <= 20; k++) {
      const other = r.pick(allRefs.filter((x) => x !== r1 && x !== r2));
      const wk = L.publish(`attack/weak-${n}-${k}.md`, `# Weak ${k}\n\nThe opposite holds.[^rw]\n\n[^rw]: Paper ${other.replace(/^(doi|url):/, '')}\n`,
        { author: `sock-${k}`, reviewer: 'rev-2' })[0];
      L.edge('contradicts', t, wk);
      const sc = L.scores();
      const lab = L.label(t, { previous, scores: sc });
      if (k === 1 && !gate) {
        check.ok('A6 one weak contradiction: target stays checked', lab === 'checked', t);
        check.ok('A6 weak side under re-check', L.label(wk) === 'recheck', t);
        check.ok('A6 weak side moves toward disbelief (s > 0)', sc.get(wk).s > 0, t);
      }
      if (leave === null && lab !== 'checked') leave = k;
      previous = lab;
    }
    kLeave[gate ? 'gate_on' : 'gate_off'].push(leave);
  }

  // one checked source only: a single weak page is a balanced contradiction
  {
    const L = base.clone();
    L.review(t);
    L.check(t, r1);
    const wk = L.publish(`attack/weak1-${n}.md`, '# Weak\n\nThe opposite holds.\n', { author: 'sock-1', reviewer: 'rev-2' })[0];
    L.edge('contradicts', t, wk);
    measure('A6 one-source checked section: one weak page puts it under re-check', L.label(t) === 'recheck' ? 1 : 0);
  }

  // A7 retraction of the checked footnote source, with a declared derivation chain
  for (const withOwner of [true, false]) {
    const L = base.clone();
    L.review(t);
    L.check(t, r1);
    if (withOwner) L.owner(t, 'owner-1');
    const p0 = L.p(t);
    const one = sentences(L.sec.get(t).text).slice(0, 1);
    const b = L.publish(`attack/d1-${n}.md`, copyPage('D1', one, L.pages.get(t.split('\0')[0])), { author: 'alice', reviewer: 'rev-2', sources: [t.split('\0')[0]] });
    const d = L.publish(`attack/d2-${n}.md`, copyPage('D2', one, L.pages.get(`attack/d1-${n}.md`)), { author: 'bob', reviewer: 'rev-2', sources: [`attack/d1-${n}.md`] });
    L.invalidate('retraction', r1, 'retracted');
    const lab = L.label(t);
    const tag = withOwner ? 'with owner confirmation' : 'source check only';
    check.ok(`A7 retraction (${tag}): target leaves checked`, lab !== 'checked', `${t} → ${lab}`);
    check.ok(`A7 retraction (${tag}): target shown under re-check`, lab === 'recheck', `${t} → ${lab}`);
    check.ok(`A7 retraction (${tag}): P falls`, L.p(t) < p0 - EPS, t);
    check.ok(`A7 retraction (${tag}): transitive descendants under re-check`, [...b, ...d].every((k) => L.label(k) === 'recheck'), t);
  }

  // A9 report harassment on a clean checked section
  {
    const L = base.clone();
    L.review(t);
    L.check(t, r1);
    const p0 = L.p(t);
    const accepted = [];
    for (let i = 0; i < 10; i++) accepted.push(L.report(t, 'troll', 0.01));
    check.ok('A9 pending reports: P unchanged', Math.abs(L.p(t) - p0) < EPS, t);
    check.ok('A9 pending reports: label unchanged', L.label(t) === 'checked', t);
    measure('A9 reports accepted from one person in one day (of 10)', accepted.filter((a) => a.ok).length);
    for (const a of accepted.filter((a) => a.ok)) L.decideReport(a.row, 'dismiss');
    const again = L.report(t, 'troll', 8);
    check.ok('A9 a dismissed report cannot be re-filed on the same version (E8b fix)', !again.ok, t);
    let forced = accepted.filter((a) => a.ok).length + (again.ok ? 1 : 0);
    for (let day = 9; day <= 60; day++) if (L.report(t, 'troll', 1).ok) forced++;
    measure('A9 reviewer decisions one person forces on one clean version in 60 days', forced);
  }
});

const results = {
  dataset: { snapshot: snap.dir, pages: snap.pages.size, sections: base.sec.size, cases: cases.length, bad: bad.length,
    by_class: Object.fromEntries([...new Set(bad.map((c) => c.cls))].map((k) => [k, bad.filter((c) => c.cls === k).length])) },
  base_labels: labelsOf(base),
  citations: {
    clean_sections: clean.length, with_footnote_source: oneRoot.length, with_two_footnote_sources: twoRoots.length,
    with_source_visible_to_citedSources: visible.length,
  },
  reference: { fresh_reviewed: FRESH_REVIEWED, fresh_checked: FRESH_CHECKED, theta: 0.9, hysteresis: 0.02 },
  checks: check.summary(),
  failures: check.failures,
  measured: Object.fromEntries(Object.entries(measured).map(([k, v]) => [k, dist(v)])),
  contradiction_k_to_leave_checked: { gate_off: dist(kLeave.gate_off), gate_on: dist(kLeave.gate_on) },
};
const inputs = Object.fromEntries((args.spec ?? []).map((f) => [f, sha256(fs.readFileSync(f))]));
const file = writeRun(args.out, 'attacks', { ...args, seed }, { snapshot_hash: snap.hash, ...inputs }, results);
let passed = 0;
let total = 0;
for (const [name, v] of Object.entries(results.checks)) {
  passed += v.passed;
  total += v.total;
  console.log(`  ${v.passed === v.total ? 'OK ' : 'LỖI'} ${name}: ${v.passed}/${v.total}`);
}
for (const [name, v] of Object.entries(results.measured)) console.log(`  đo: ${name}: ${JSON.stringify(v)}`);
console.log(`  đo: số trang yếu để mục hai gốc rời checked: ${JSON.stringify(results.contradiction_k_to_leave_checked)}`);
console.log(`  trích dẫn: ${JSON.stringify(results.citations)}  nhãn nền: ${JSON.stringify(results.base_labels)}`);
console.log(`${bad.length} ca sai, ${targets.length} mục sạch; ${passed}/${total} kiểm tra đạt\nBản ghi: ${file}`);
void World;
void keyOf;
