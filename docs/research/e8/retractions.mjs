// E8a retractions on md-wiki-web: the wiki's DOIs against Retraction Watch (offline CSV), as the
// web code sees them (citedSources on each section's text) and as the page cites them (footnotes),
// then each hit applied as a retraction InvalidationEvent through the World mirror.
//   node docs/research/e8/retractions.mjs --snapshot DIR --rw retraction_watch.csv --seed N --out DIR
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import { baseWorld, loadSnapshot, readCsv, sha256, writeRun } from './lib.mjs';
import { citedSources } from '../../../packages/domain/dist/index.js';

const { values: args } = parseArgs({
  options: { snapshot: { type: 'string' }, rw: { type: 'string' }, seed: { type: 'string', default: '20261124' }, out: { type: 'string' } },
});
const snap = loadSnapshot(args.snapshot);
const rw = new Map();
for (const row of readCsv(args.rw)) {
  const doi = (row.OriginalPaperDOI || '').trim().toLowerCase().replace(/[.,;:]+$/, '');
  if (doi.startsWith('10.')) rw.set(doi, [...(rw.get(doi) ?? []), { nature: row.RetractionNature, date: row.RetractionDate, reason: (row.Reason || '').slice(0, 160) }]);
}

// DOIs as the page states them in Wikipedia-style definitions: "doi:10.x/… (https://doi.org/10.x%2F…)".
const FULL = /doi:(10\.\d{4,9}\/\S+?) \(https:\/\/doi\.org\//gi;
const pageDois = new Set();
const truncated = [];
const webDois = new Set();
for (const [, text] of snap.pages) {
  const seen = new Set(citedSources(text).filter((r) => r.startsWith('doi:')).map((r) => r.slice(4)));
  for (const d of seen) webDois.add(d);
  for (const m of text.matchAll(FULL)) {
    const full = m[1].toLowerCase();
    pageDois.add(full);
    if (!seen.has(full)) truncated.push(full);
  }
}
const w = baseWorld(snap.pages, Number(args.seed));
const sectionVisible = new Set([...w.sec.values()].flatMap((s) => s.cited.filter((r) => r.startsWith('doi:')).map((r) => r.slice(4))));
const all = new Set([...pageDois, ...webDois]);
const hits = [...all].filter((d) => rw.has(d)).map((d) => ({ doi: d, entries: rw.get(d), seen_by_citedSources_on_page: webDois.has(d),
  seen_in_a_section_text: sectionVisible.has(d) }));

// Apply each retraction (nature "Retraction") and record label changes of the sections that cite it via footnotes.
const changes = {};
const perHit = [];
for (const h of hits.filter((h) => h.entries.some((e) => /^retraction/i.test(e.nature)))) {
  const before = w.clone();
  const citing = [...w.sec.entries()].filter(([, s]) => s.foot.includes(`doi:${h.doi}`) || s.cited.includes(`doi:${h.doi}`)).map(([k]) => k);
  const labels0 = Object.fromEntries(citing.map((k) => [k, before.label(k)]));
  const affected = w.invalidate('retraction', `doi:${h.doi}`, 'Retraction Watch');
  const after = citing.map((k) => ({ key: k.replace('\0', '#'), before: labels0[k], after: w.label(k) }));
  for (const a of after) changes[`${a.before}→${a.after}`] = (changes[`${a.before}→${a.after}`] ?? 0) + 1;
  perHit.push({ doi: h.doi, citing_sections: citing.length, affected_by_web: affected.length, after });
}
const results = {
  retraction_watch_dois: rw.size, page_dois: pageDois.size, dois_seen_by_citedSources: webDois.size,
  dois_seen_in_section_text: sectionVisible.size, page_dois_truncated_or_missed: truncated.length,
  truncated_examples: truncated.slice(0, 8), hits: hits.length, hits_detail: hits, label_changes: changes, per_hit: perHit,
};
const file = writeRun(args.out, 'retractions', args, { snapshot_hash: snap.hash, rw: sha256(fs.readFileSync(args.rw)) }, results);
console.log(JSON.stringify({ ...results, hits_detail: hits.map((h) => ({ doi: h.doi, natures: h.entries.map((e) => e.nature), web: h.seen_in_a_section_text })), per_hit: undefined }, null, 1));
console.log(`Bản ghi: ${file}`);
