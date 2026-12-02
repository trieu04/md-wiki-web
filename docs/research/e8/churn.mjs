// Evidence lapse per real edit with the web's section split (splitSections) and anchor relinking
// (detectRenames): a section keeps its evidence when the new version has the same anchor and hash,
// or a pure rename links it. Footnote-definition edits are counted separately: the web hash covers
// only the section's own text, so changing a cited definition does not reset the citing section.
//   node docs/research/e8/churn.mjs --pairs pairs.jsonl --out DIR
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import { detectRenames, splitSections } from '../../../packages/domain/dist/index.js';
import { footnoteRefs, sha256, writeRun } from './lib.mjs';

const { values: args } = parseArgs({ options: { pairs: { type: 'string' }, out: { type: 'string' } } });
const rows = [];
for (const line of fs.readFileSync(args.pairs, 'utf8').split('\n').filter(Boolean)) {
  const e = JSON.parse(line);
  const before = splitSections(e.before);
  const after = splitSections(e.after);
  const now = new Map(after.map((s) => [s.anchor, s]));
  const renames = new Map(detectRenames(before, after).map((r) => [r.oldAnchor, r]));
  let kept = 0;
  let renamed = 0;
  let sourceSwapped = 0;
  let changedClaims = 0;
  const isRefs = (t) => {
    const lines = t.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l));
    return lines.length > 0 && lines.filter((l) => /^\[\^[^\]]+\]:/.test(l.trim())).length / lines.length >= 0.5;
  };
  for (const s of before) {
    const n = now.get(s.anchor);
    if (n && n.hash === s.hash) {
      kept++;
      // same text, but a footnote it cites now resolves to another definition
      const a = footnoteRefs(e.before, s.text).join('|');
      const b = footnoteRefs(e.after, n.text).join('|');
      if (a !== b) sourceSwapped++;
    } else if (renames.has(s.anchor)) (kept++, renamed++);
    else if (!isRefs(s.text)) changedClaims++;
  }
  const sections = before.length;
  rows.push({ id: e.id, page: e.page, period: e.period, reverted: e.reverted, minor: e.minor, sections,
    changed: sections - kept, changedClaims, renamed, sourceSwapped, share: (sections - kept) / Math.max(1, sections) });
}
const describe = (items) => {
  const shares = items.map((r) => r.share).sort((a, b) => a - b);
  return {
    n: items.length,
    mean_share: shares.reduce((a, b) => a + b, 0) / shares.length,
    median_share: shares[Math.floor(shares.length / 2)],
    p90_share: shares[Math.floor(0.9 * (shares.length - 1))],
    one_section: items.filter((r) => r.changed === 1).length / items.length,
    all_sections: items.filter((r) => r.changed === r.sections).length / items.length,
    one_claim_section: items.filter((r) => r.changedClaims === 1).length / items.length,
    references_section_only: items.filter((r) => r.changed > 0 && r.changedClaims === 0).length / items.length,
    edits_with_pure_rename: items.filter((r) => r.renamed > 0).length,
    edits_with_cited_source_swapped_under_same_hash: items.filter((r) => r.sourceSwapped > 0).length,
    single_section_pages: items.filter((r) => r.sections === 1).length,
  };
};
const groups = { all: rows };
for (const r of rows)
  for (const g of [`period=${r.period}`, `reverted=${r.reverted}`, `minor=${r.minor}`]) (groups[g] ??= []).push(r);
const results = Object.fromEntries(Object.entries(groups).sort().map(([g, v]) => [g, describe(v)]));
const file = writeRun(args.out, 'churn', args, { pairs: sha256(fs.readFileSync(args.pairs)) }, results);
console.log(JSON.stringify(results, null, 1));
console.log(`Bản ghi: ${file}`);
