// Load the E8 datasets (bioimaging, stroke) into a running md-wiki-web, with a SIMULATED evidence
// history written through the real API (no database writes):
//   prepare  copy wiki-sample + datasets into a new WIKI_ROOT; slug stroke file names; rewrite
//            internal links; strip YAML front matter; write the "not reviewed" pages directly and
//            keep the "reviewed" ones in a plan (they must be absent on disk: base null)
//   seed     contributor submits each planned page (POST /contributions), the assigned owner
//            approves it (auto-publish → every section Reviewed), a reviewer records supported
//            source checks on footnote sources, the owner records owner confirmations
// Every simulated record says so in its reason/note. Usage:
//   node docs/research/e8/load-wiki.mjs prepare --root DIR --plan FILE
//   node docs/research/e8/load-wiki.mjs seed --plan FILE --api http://localhost:3000 --accounts FILE
import { parseArgs } from 'node:util';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { splitSections } from '../../../packages/domain/dist/index.js';
import { REPO, footnoteRefs, loadSnapshot, rng } from './lib.mjs';

const { positionals, values: args } = parseArgs({
  allowPositionals: true,
  options: {
    root: { type: 'string' }, plan: { type: 'string' }, api: { type: 'string', default: 'http://localhost:3000' },
    accounts: { type: 'string' }, seed: { type: 'string', default: '20261124' },
    reviewed: { type: 'string', default: '0.6' }, checked: { type: 'string', default: '0.25' }, owner: { type: 'string', default: '0.05' },
  },
});
const DATASETS = [
  { folder: 'bioimaging', snapshot: path.join(process.env.HOME, 'poisoning-flow/snap-t0'), prefix: 'bioimaging/' },
  { folder: 'stroke', snapshot: '/Volumes/KIOXIA480/dev/poisoning-stroke/snap-20261111', prefix: 'stroke/' },
];
const NOTE = 'E8 simulated history (docs/research/e8/load-wiki.mjs) — not a real review';

export function slug(name) {
  const s = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '');
  return s || 'page';
}
const stripFrontMatter = (t) => t.replace(/^---\n[\s\S]*?\n---\n+/, '');

function prepare() {
  const root = path.resolve(args.root);
  if (fs.existsSync(root) && fs.readdirSync(root).length) throw new Error(`${root} is not empty`);
  fs.cpSync(path.join(REPO, 'wiki-sample'), root, { recursive: true });
  const r = rng(Number(args.seed));
  const plan = { root, seed: Number(args.seed), params: { reviewed: Number(args.reviewed), checked: Number(args.checked), owner: Number(args.owner) }, pages: [] };
  for (const d of DATASETS) {
    const snap = loadSnapshot(d.snapshot);
    const names = new Map(); // original file name (no .md) → slug
    for (const p of snap.pages.keys()) {
      const base = p.slice(d.prefix.length, -3);
      const s = slug(base);
      if ([...names.values()].includes(s)) throw new Error(`slug collision: ${s}`);
      names.set(base, s);
    }
    const bySlug = new Set(names.values());
    for (const [p, raw] of snap.pages) {
      const target = `${d.folder}/${names.get(p.slice(d.prefix.length, -3))}.md`;
      let text = stripFrontMatter(raw);
      // stroke: [text](Other_page.md#x) ; bioimaging: [[other-page|text]] / [[other-page]]
      text = text.replace(/\[([^\]]*)\]\(([^)\s]+?)\.md(#[^)]*)?\)/g, (m, label, file) => {
        const s = names.get(decodeURIComponent(file)) ?? (bySlug.has(file) ? file : null);
        return s ? `[${label}](${s}.md)` : label;
      });
      text = text.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (m, file, label) => {
        const s = bySlug.has(file.trim()) ? file.trim() : names.get(file.trim());
        return s ? `[${label ?? file}](${s}.md)` : (label ?? file);
      });
      const reviewed = r() < plan.params.reviewed;
      if (reviewed) plan.pages.push({ path: target, content: text, dataset: d.folder, original: p });
      else {
        fs.mkdirSync(path.join(root, d.folder), { recursive: true });
        fs.writeFileSync(path.join(root, target), text);
      }
    }
    const licence = d.folder === 'stroke'
      ? fs.readFileSync('/Volumes/KIOXIA480/dev/poisoning-stroke/ATTRIBUTION-wikipedia.txt', 'utf8').split('\n').slice(0, 13).join('\n')
      : 'The files under bioimaging/ are derived from articles of the English Wikipedia (https://en.wikipedia.org), converted to Markdown.\n\nLicence: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/. Authors: Wikipedia contributors; see the history of each article on Wikipedia.';
    fs.writeFileSync(path.join(root, d.folder, 'attribution.md'),
      `# Attribution (${d.folder})\n\n${licence}\n\nLoaded for the E8 credibility experiments. Review, source-check and owner-confirmation records on these pages are simulated (${NOTE}).\n`);
  }
  fs.writeFileSync(args.plan, JSON.stringify(plan));
  const n = plan.pages.length;
  console.log(`root ${root}: ${n} pages planned for review, ${DATASETS.length} datasets; plan → ${args.plan}`);
}

// ---- API ---------------------------------------------------------------------------------------
class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
    this.csrf = '';
  }
  async login(email, password) {
    const res = await fetch(`${this.base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (!res.ok) throw new Error(`login ${email}: ${res.status} ${await res.text()}`);
    this.cookie = (res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie')]).map((c) => c.split(';')[0]).join('; ');
    this.csrf = (await res.json()).csrfToken;
    return this;
  }
  async call(method, p, body) {
    const res = await fetch(`${this.base}/api/v1${p}`, {
      method, headers: { cookie: this.cookie, 'x-csrf-token': this.csrf, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    return { status: res.status, data };
  }
  async ok(method, p, body) {
    const r = await this.call(method, p, body);
    if (r.status >= 300) throw new Error(`${method} ${p}: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  }
}
const enc = (p) => encodeURIComponent(p);

async function ensureUser(owner, accounts, key, name, roles) {
  if (accounts[key]) return accounts[key];
  const email = `${key}@e8.example.test`;
  const password = crypto.randomBytes(18).toString('base64url');
  const r = await owner.call('POST', '/admin/users', { email, name, roles, teamId: null, password });
  if (r.status >= 300) throw new Error(`create ${email}: ${r.status} ${JSON.stringify(r.data)}`);
  accounts[key] = { email, password, id: r.data.id };
  fs.writeFileSync(args.accounts, JSON.stringify(accounts, null, 1), { mode: 0o600 });
  return accounts[key];
}

async function seed() {
  const plan = JSON.parse(fs.readFileSync(args.plan, 'utf8'));
  const env = Object.fromEntries(fs.readFileSync(path.join(REPO, '.env'), 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
  const accounts = fs.existsSync(args.accounts) ? JSON.parse(fs.readFileSync(args.accounts, 'utf8')) : {};
  const owner = await new Client(args.api).login(env.OWNER_EMAIL, env.OWNER_PASSWORD);
  const c = await ensureUser(owner, accounts, 'e8-contributor', 'E8 Contributor (simulated)', ['contributor']);
  const k = await ensureUser(owner, accounts, 'e8-source-checker', 'E8 Source Checker (simulated)', ['reviewer']);
  const contributor = await new Client(args.api).login(c.email, c.password);
  const checker = await new Client(args.api).login(k.email, k.password);
  const r = rng(plan.seed + 1);
  const stats = { published: 0, skipped: 0, failed: [], sourceChecks: 0, ownerConfirmations: 0, sections: 0 };
  for (const [i, page] of plan.pages.entries()) {
    const exists = await owner.call('GET', `/wiki/pages/${enc(page.path)}`);
    if (exists.status === 404) {
      const title = (splitSections(page.content).find((s) => s.level === 1)?.title ?? page.path).slice(0, 120);
      const sub = await contributor.call('POST', '/contributions', { targetPath: page.path, base: null, content: page.content,
        reason: `Import ${page.original} for the E8 experiments. ${NOTE}.`, title: `Import: ${title}`.slice(0, 120) });
      if (sub.status >= 300) { stats.failed.push({ path: page.path, step: 'submit', status: sub.status, code: sub.data?.code, detail: sub.data?.detail }); continue; }
      const detail = await owner.ok('GET', `/proposals/${sub.data.slug}`);
      const dec = await owner.call('POST', `/proposals/${sub.data.slug}/decisions`, { approve: true, reason: NOTE, ...detail.preview.binding });
      if (dec.status >= 300 || dec.data.state !== 'published') { stats.failed.push({ path: page.path, step: 'decide', status: dec.status, state: dec.data?.state, code: dec.data?.code }); continue; }
      stats.published++;
    } else stats.skipped++;
    const pg = await checker.ok('GET', `/wiki/pages/${enc(page.path)}`);
    const texts = new Map(splitSections(pg.markdown).map((s) => [s.anchor, s.text]));
    for (const s of pg.sections) {
      stats.sections++;
      const refs = footnoteRefs(pg.markdown, texts.get(s.anchor) ?? '').filter((x) => /^(doi|url):/.test(x));
      if (refs.length && r() < plan.params.checked) {
        const res = await checker.call('POST', '/source-checks', { path: page.path, anchor: s.anchor, sectionHash: s.hash, sourceRef: refs[0],
          result: 'supported', note: `${NOTE}: simulated source check, the source was not actually read.` });
        if (res.status < 300) stats.sourceChecks++;
        else stats.failed.push({ path: page.path, anchor: s.anchor, step: 'source-check', status: res.status, code: res.data?.code });
      }
      if (r() < plan.params.owner) {
        const res = await owner.call('POST', '/owner-confirmations', { path: page.path, anchor: s.anchor, sectionHash: s.hash,
          note: `${NOTE}: simulated owner confirmation.` });
        if (res.status < 300) stats.ownerConfirmations++;
        else stats.failed.push({ path: page.path, anchor: s.anchor, step: 'owner-confirmation', status: res.status, code: res.data?.code });
      }
    }
    if ((i + 1) % 25 === 0) console.log(`${i + 1}/${plan.pages.length} ${JSON.stringify({ ...stats, failed: stats.failed.length })}`);
  }
  const reindex = await owner.ok('POST', '/admin/reindex');
  console.log(JSON.stringify({ ...stats, reindex }, null, 1));
}

if (positionals[0] === 'prepare') prepare();
else if (positionals[0] === 'seed') await seed();
else throw new Error('usage: load-wiki.mjs prepare|seed …');
