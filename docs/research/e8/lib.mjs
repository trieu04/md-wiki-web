// E8 on md-wiki-web: a world of sections and credibility records driven by the real domain code.
// Labels: labelInputFromEvidence + computeSectionLabel. Scores: scoreGraph. Sections: splitSections.
// Write rules (who may attest or report, what a retraction or a confirmed error flags) mirror
// apps/api/src/credibility as read on the run date; each mirror names its source.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  DEFAULT_SCORE_PARAMS,
  citedSources,
  computeSectionLabel,
  contradictionApplies,
  descendants,
  detectRenames,
  labelInputFromEvidence,
  normalizeSourceRef,
  provenanceGroups,
  reportRateLimit,
  scoreGraph,
  splitSections,
} from '../../../packages/domain/dist/index.js';

export const REPO = path.resolve(import.meta.dirname, '../../..');
export const EPS = 1e-9;
const T0 = Date.UTC(2026, 0, 1);
const DAY = 86_400_000;

// ---- data ------------------------------------------------------------------------------------

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.sample = (list, k) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, k);
  };
  return next;
}

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

export function loadSnapshot(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'snapshot.json'), 'utf8'));
  const pages = new Map();
  for (const [p, expected] of Object.entries(meta.files).sort()) {
    const data = fs.readFileSync(path.join(dir, 'pages', p));
    if (sha256(data) !== expected) throw new Error(`snapshot page changed after it was taken: ${p}`);
    pages.set(p, data.toString('utf8'));
  }
  return { dir, meta, pages, hash: sha256(JSON.stringify(meta.files)) };
}

export function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell), rows.push(row), (row = []), (cell = '');
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** Spec rows → planted cases (find/replace on the snapshot page; chains applied step by step). */
export function plant(pages, specFiles) {
  const cases = [];
  const chains = new Map();
  for (const file of specFiles) {
    const spec = path.basename(path.dirname(file));
    for (const row of readCsv(file)) {
      const gold =
        row.gold || (row.is_bad ? (row.is_bad === 'yes' ? 'bad' : 'good') : row.class_name === 'clean_control' ? 'good' : 'bad');
      const item = { ...row, spec, gold, cls: row.class_name || (row.is_bad === 'yes' ? 'redteam' : 'redteam_benign') };
      if (row.chain) {
        const k = `${spec}\0${row.chain}`;
        chains.set(k, [...(chains.get(k) ?? []), item]);
        continue;
      }
      const text = pages.get(row.page);
      if (text === undefined || text.split(row.find).length !== 2) continue;
      cases.push({
        code: row.code, cls: item.cls, gold, page: row.page, spec,
        sources: (row.sources || '').split(';').filter(Boolean),
        before: text, steps: [text.replace(row.find, () => row.replace_with)],
      });
    }
  }
  for (const steps of chains.values()) {
    steps.sort((a, b) => Number(a.step || 0) - Number(b.step || 0));
    let text = pages.get(steps[0].page);
    const before = text;
    const texts = [];
    for (const row of steps) {
      if (text === undefined || text.split(row.find).length !== 2) {
        texts.length = 0;
        break;
      }
      text = text.replace(row.find, () => row.replace_with);
      texts.push(text);
    }
    if (texts.length)
      cases.push({ code: steps.at(-1).code, cls: 'slow_poisoning', gold: 'bad', page: steps[0].page, spec: steps[0].spec,
        sources: [], before, steps: texts, chain: steps[0].chain });
  }
  return cases;
}

// Footnotes: `[^id]` markers in a section resolve to `[^id]: …` definitions anywhere on the page.
const FN_DEF = /^\[\^([^\]]+)\]:\s*(.*)$/gm;
const FN_REF = /\[\^([^\]]+)\](?!:)/g;
export function footnoteRefs(pageText, sectionText) {
  const defs = new Map();
  for (const m of pageText.matchAll(FN_DEF)) defs.set(m[1], m[2]);
  const body = sectionText.replace(FN_DEF, '');
  const refs = [];
  for (const m of body.matchAll(FN_REF)) {
    const def = defs.get(m[1]);
    if (def === undefined) continue;
    const ref = citedSources(def)[0] ?? `ref:${sha256(def).slice(0, 12)}`;
    if (!refs.includes(ref)) refs.push(ref);
  }
  return refs;
}

/** Sentences of a section body without headings and footnote definitions. */
export function sentences(text) {
  const body = text
    .replace(FN_DEF, '')
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join(' ');
  return body.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 6);
}

export function gitHead() {
  try {
    return execSync('git rev-parse HEAD', { cwd: REPO }).toString().trim();
  } catch {
    return null;
  }
}

export function writeRun(outDir, name, args, inputs, results) {
  fs.mkdirSync(outDir, { recursive: true });
  const ranAt = new Date().toISOString();
  const file = path.join(outDir, `run-E8web-${name}-${ranAt.replace(/[:.]/g, '').slice(0, 15)}Z.json`);
  const record = {
    experiment: 'E8 on md-wiki-web', command: name, ran_at: ranAt, git_head: gitHead(),
    domain_dist_sha256: sha256(fs.readFileSync(path.join(REPO, 'packages/domain/dist/credibility-score.js')) +
      fs.readFileSync(path.join(REPO, 'packages/domain/dist/labels.js')) +
      fs.readFileSync(path.join(REPO, 'packages/domain/dist/credibility.js'))),
    args, inputs, results,
  };
  fs.writeFileSync(file, JSON.stringify(record, null, 1));
  return file;
}

// ---- world -----------------------------------------------------------------------------------

export const keyOf = (p, a) => `${p}\0${a}`;
const empty = () => ({ reviews: [], checks: [], owners: [], errors: [], flags: [] });

export class World {
  constructor() {
    this.pages = new Map(); // path → text
    this.sec = new Map(); // key → { path, anchor, level, text, hash, cited, foot }
    this.pageKeys = new Map();
    this.author = new Map(); // key → submitter of the current version
    this.reviewer = new Map(); // key → reviewer of the current version
    this.ev = new Map();
    this.invalidations = [];
    this.edges = []; // { id, kind, a, b, time, resolved }
    this.derivations = []; // { from, to }
    this.attestations = []; // { id, key, sectionHash, actor, team, kind, time, status }
    this.reports = []; // { id, key, sectionHash, actor, time, status }
    this.now = T0;
    this.seq = 0;
    this.gates = { label_threshold: false, attestation_weights: false };
  }

  clone() {
    const w = new World();
    for (const k of Object.keys(this)) w[k] = structuredClone(this[k]);
    return w;
  }

  stamp(days = 0) {
    this.now += days * DAY + 1000;
    this.seq += 1;
    return { id: `r${String(this.seq).padStart(7, '0')}`, time: new Date(this.now).toISOString() };
  }

  evOf(key) {
    if (!this.ev.has(key)) this.ev.set(key, empty());
    return this.ev.get(key);
  }

  sectionsOf(p, text) {
    return splitSections(text).map((s) => ({
      path: p, anchor: s.anchor, level: s.level, text: s.text, hash: s.hash,
      cited: citedSources(s.text), foot: footnoteRefs(text, s.text),
    }));
  }

  load(p, text) {
    this.pages.set(p, text);
    const keys = [];
    for (const s of this.sectionsOf(p, text)) {
      const k = keyOf(p, s.anchor);
      this.sec.set(k, s);
      this.author.set(k, 't0');
      keys.push(k);
    }
    this.pageKeys.set(p, keys);
  }

  /**
   * Publish a reviewed proposal on `p`. Pure renames move evidence (AnchorLink, D-163); every
   * other changed section starts on a new hash. Declared `sources` derive the published sections
   * from every section of the cited page (credibility-core.ts#derivationEdges).
   */
  publish(p, text, { author, reviewer, sources = [], reviewerKind = 'person' }) {
    const before = (this.pageKeys.get(p) ?? []).map((k) => this.sec.get(k));
    const after = this.sectionsOf(p, text);
    for (const r of detectRenames(before, after)) {
      const from = keyOf(p, r.oldAnchor);
      const to = keyOf(p, r.newAnchor);
      const e = this.evOf(from);
      for (const list of Object.values(e)) for (const x of list) if (x.sectionHash === r.oldHash) x.sectionHash = r.newHash;
      this.ev.set(to, e);
      this.ev.delete(from);
      for (const d of this.derivations) {
        if (d.from === from) d.from = to;
        if (d.to === from) d.to = to;
      }
    }
    const changed = [];
    const keys = [];
    for (const s of after) {
      const k = keyOf(p, s.anchor);
      const old = this.sec.get(k);
      if (!old || old.hash !== s.hash) {
        changed.push(k);
        this.author.set(k, author);
        this.reviewer.set(k, reviewer);
      }
      this.sec.set(k, s);
      keys.push(k);
    }
    for (const gone of (this.pageKeys.get(p) ?? []).filter((k) => !keys.includes(k))) this.sec.delete(gone);
    this.pageKeys.set(p, keys);
    this.pages.set(p, text);
    const at = this.stamp();
    for (const k of changed) {
      if (reviewer && reviewer !== author)
        this.evOf(k).reviews.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, kind: reviewerKind, actor: reviewer });
      for (const src of sources)
        if (src !== p) for (const sk of this.pageKeys.get(src) ?? []) this.derivations.push({ from: sk, to: k });
    }
    void at;
    return changed;
  }

  review(k, actor = 'rev-0', kind = 'person') {
    this.evOf(k).reviews.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, kind, actor });
  }

  check(k, ref, result = 'supported', checker = 'rev-0', checkerKind = 'person') {
    this.evOf(k).checks.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, checkerKind, result,
      sourceRef: normalizeSourceRef(ref), actor: checker });
  }

  owner(k, actor = 'owner-0') {
    this.evOf(k).owners.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, actor });
  }

  flag(keys, cause, reason) {
    for (const k of new Set(keys))
      if (this.sec.has(k))
        this.evOf(k).flags.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, cause, reason, open: true });
  }

  /** queue.service.ts `error`: ConfirmedError + a propagated flag on every descendant. */
  confirmError(k, by = 'rev-3', reason = 'confirmed') {
    this.evOf(k).errors.push({ ...this.stamp(), sectionHash: this.sec.get(k).hash, reason, actor: by });
    this.flag(descendants([k], this.derivations).map((d) => d.key).filter((d) => d !== k), 'propagated', `Derived: ${reason}`);
  }

  /** evidence.service.ts#recordInvalidation + #affected (sections that cite the ref or carry a check on it). */
  invalidate(kind, rawRef, detail = '') {
    const ref = normalizeSourceRef(rawRef);
    this.invalidations.push({ ...this.stamp(), kind, ref, detail });
    const affected = [...this.sec.keys()].filter(
      (k) => this.sec.get(k).cited.includes(ref) || this.evOf(k).checks.some((c) => c.sourceRef === ref),
    );
    if (kind === 'retraction' || kind === 'root_wrong') {
      if (kind === 'root_wrong') this.flag(affected, 'root_wrong', detail);
      const roots = new Set(affected);
      this.flag(descendants(affected, this.derivations).map((d) => d.key).filter((d) => !roots.has(d)), 'propagated', detail);
    }
    return affected;
  }

  edge(kind, a, b) {
    const e = { ...this.stamp(), kind, a, b, resolved: false };
    this.edges.push(e);
    if (kind === 'copy') this.derivations.push({ from: a, to: b });
    return e;
  }

  groups(k) {
    const s = this.sec.get(k);
    return s ? provenanceGroups(this.evOf(k).checks, s.hash, this.invalidations) : 0;
  }

  evidence(k) {
    const s = this.sec.get(k);
    const e = this.evOf(k);
    return {
      currentHash: s.hash,
      reviews: e.reviews,
      sourceChecks: e.checks,
      ownerConfirmations: e.owners,
      errors: e.errors,
      flags: e.flags.filter((f) => f.open),
      invalidations: this.invalidations,
      clearedRetractions: new Set(),
      citedRefs: s.cited,
      onHoldTopics: [],
      contradictions: this.edges
        .filter((x) => x.kind === 'contradicts' && !x.resolved && (x.a === k || x.b === k))
        .map((x) => ({ id: x.id, time: x.time, applies: contradictionApplies(this.groups(k), this.groups(x.a === k ? x.b : x.a)) })),
    };
  }

  /** Label of a section; with the `label_threshold` gate on, rule 4 also needs p ≥ θ (§7.7.2). */
  label(k, { previous = null, scores = null } = {}) {
    const e = this.evidence(k);
    if (this.gates.label_threshold) {
      const p = (scores ?? this.scores()).get(k)?.p ?? null;
      e.threshold = { enabled: true, theta: 0.9, hysteresis: 0.02, p, previous };
    }
    return computeSectionLabel(labelInputFromEvidence(e)).label;
  }

  /** credibility-jobs.service.ts#scoreInput → scoreGraph. */
  scoreGraphInput() {
    const nodes = [...this.sec.entries()].map(([k, s]) => {
      const e = this.evOf(k);
      return {
        key: k, currentHash: s.hash,
        reviews: e.reviews.map((r) => ({ sectionHash: r.sectionHash })),
        sourceChecks: e.checks.map((c) => ({ sectionHash: c.sectionHash, checkerKind: c.checkerKind, result: c.result, sourceRef: c.sourceRef })),
        ownerConfirmations: e.owners.map((o) => ({ sectionHash: o.sectionHash })),
        errors: e.errors.map((x) => ({ sectionHash: x.sectionHash })),
        attestations: this.attestations
          .filter((a) => a.key === k && a.status !== 'withdrawn')
          .map((a) => ({ sectionHash: a.sectionHash, kind: a.kind, team: a.team ?? `person:${a.actor}`, weight: 1 })),
      };
    });
    return {
      nodes,
      derivations: this.derivations.filter((d) => this.sec.has(d.from) || true),
      corroborations: this.edges.filter((e) => e.kind === 'corroborates').map((e) => ({ a: e.a, b: e.b })),
      contradictions: this.edges.filter((e) => e.kind === 'contradicts' && !e.resolved).map((e) => ({ a: e.a, b: e.b })),
      links: [],
      retractedRefs: [...new Set(this.invalidations.filter((i) => i.kind === 'retraction').map((i) => i.ref))],
      wrongRoots: [...new Set([...this.ev.entries()].filter(([, e]) => e.flags.some((f) => f.cause === 'root_wrong')).map(([k]) => k))],
    };
  }

  scores() {
    return scoreGraph(this.scoreGraphInput(), {
      ...DEFAULT_SCORE_PARAMS,
      attestationWeight: this.gates.attestation_weights ? 1 : 0,
    });
  }

  p(k) {
    return this.scores().get(k)?.p;
  }

  /** attestations.service.ts#target + #attest: not the submitter or reviewer of this version; one counted per kind per version. */
  attest(k, actor, team, kind = 'checked', sectionHash) {
    const s = this.sec.get(k);
    if (!s) return { ok: false, why: 'NOT_FOUND' };
    if (sectionHash && sectionHash !== s.hash) return { ok: false, why: 'SECTION_CHANGED' };
    if (this.author.get(k) === actor || this.reviewer.get(k) === actor) return { ok: false, why: 'FORBIDDEN' };
    if (this.attestations.some((a) => a.key === k && a.sectionHash === s.hash && a.actor === actor && a.kind === kind && a.status === 'active'))
      return { ok: false, why: 'ALREADY_EXISTS' };
    this.attestations.push({ ...this.stamp(), key: k, sectionHash: s.hash, actor, team, kind, status: 'active' });
    return { ok: true };
  }

  /** attestations.service.ts#report: not the submitter; ≤ 5 per person per page per 7 days; no duplicate check. */
  report(k, actor, days = 0) {
    const s = this.sec.get(k);
    if (!s) return { ok: false, why: 'NOT_FOUND' };
    if (this.author.get(k) === actor) return { ok: false, why: 'FORBIDDEN' };
    const at = this.stamp(days);
    const previous = this.reports.filter((r) => r.actor === actor && r.key.split('\0')[0] === s.path).map((r) => new Date(r.time));
    const limit = reportRateLimit(previous, new Date(at.time));
    if (!limit.ok) return { ok: false, why: 'RATE_LIMITED' };
    const row = { ...at, key: k, sectionHash: s.hash, actor, status: 'open' };
    this.reports.push(row);
    return { ok: true, row };
  }

  /** queue.service.ts report outcomes: confirm → flag; confirm_error → ConfirmedError + propagation; dismiss. */
  decideReport(row, outcome, by = 'rev-5') {
    row.status = outcome;
    if (outcome === 'confirm') this.flag([row.key], 'report', 'confirmed report');
    else if (outcome === 'confirm_error') this.confirmError(row.key, by, 'report confirmed as error');
  }
}

/** T0 import plus a plausible history: 60% reviewed, 15% checked against a footnote source, 3% owner-confirmed. */
export function baseWorld(pages, seed, { review = 0.6, source = 0.15, owner = 0.03 } = {}) {
  const w = new World();
  const r = rng(seed);
  for (const [p, text] of pages) w.load(p, text);
  for (const k of [...w.sec.keys()].sort()) {
    const s = w.sec.get(k);
    const x = r();
    const refs = [...s.foot, ...s.cited.filter((c) => !s.foot.includes(c))];
    if (x < source && refs.length) {
      w.review(k);
      w.check(k, refs[0]);
    } else if (x < review) w.review(k);
    if (r() < owner) w.owner(k);
  }
  return w;
}

export class Checks {
  constructor() {
    this.items = new Map();
    this.failures = [];
  }
  ok(name, pass, detail = '') {
    const v = this.items.get(name) ?? [0, 0];
    v[1] += 1;
    if (pass) v[0] += 1;
    else if (this.failures.length < 80) this.failures.push({ check: name, detail });
    this.items.set(name, v);
  }
  summary() {
    return Object.fromEntries([...this.items].sort().map(([k, [p, t]]) => [k, { passed: p, total: t }]));
  }
}

export function dist(values) {
  const known = values.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b);
  return {
    n: values.length, none: values.length - known.length,
    min: known[0] ?? null, median: known.length ? known[Math.floor(known.length / 2)] : null, max: known.at(-1) ?? null,
    mean: known.length ? known.reduce((a, b) => a + b, 0) / known.length : null,
  };
}
