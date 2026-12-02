// Demo data for local development: ~20 pages with a believable review history, written through the
// real API (no database writes). See tools/demo/README.md.
//   prepare  write the pages that stay *Initial* (and wiki-meta/owners.md) into an empty WIKI_ROOT
//   seed     against a running API **without the worker**: people and teams, contributions, reviews by
//            the reviewer agent (this script plays the worker: it posts the quality-check and
//            agent-review job results, provider "demo-seed") and by people, ballots, source checks,
//            reports, a retraction, discussions, pending contributions and a draft
// Usage:
//   node tools/demo/seed.mjs prepare --root DIR
//   node tools/demo/seed.mjs seed --accounts FILE [--api http://localhost:3000]
//   node tools/demo/seed.mjs agent-checks --accounts FILE   (only step 7, on an already seeded wiki)
import { parseArgs } from 'node:util';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const PAGES = path.join(HERE, 'pages');
const { positionals, values: args } = parseArgs({
  allowPositionals: true,
  options: {
    root: { type: 'string' },
    api: { type: 'string', default: 'http://localhost:3000' },
    accounts: { type: 'string' },
  },
});
const DOMAIN = 'demo.example.test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- people -----------------------------------------------------------------------------------
const TEAMS = { imaging: 'Imaging Core', cellbio: 'Cell Biology Lab', neuro: 'Neuroscience Lab' };
const PEOPLE = {
  linh: { name: 'Linh Nguyen', roles: ['reviewer'], team: 'imaging' },
  marco: { name: 'Marco Rossi', roles: ['reviewer'], team: 'cellbio' },
  aisha: { name: 'Aisha Khan', roles: ['reviewer'], team: 'neuro' },
  minh: { name: 'Minh Tran', roles: ['contributor'], team: 'imaging' },
  hannah: { name: 'Hannah Weber', roles: ['contributor'], team: 'imaging' },
  sofia: { name: 'Sofia Garcia', roles: ['contributor'], team: 'cellbio' },
  daniel: { name: 'Daniel Okafor', roles: ['contributor'], team: 'cellbio' },
  kenji: { name: 'Kenji Sato', roles: ['contributor'], team: 'neuro' },
  priya: { name: 'Priya Raman', roles: ['contributor'], team: 'neuro' },
  tom: { name: 'Tom Becker', roles: ['reader'], team: 'neuro' },
  lucia: { name: 'Lucia Ferreira', roles: ['reader'], team: 'cellbio' },
  an: { name: 'An Pham', roles: ['reader'], team: null },
};
const email = (key) => `${PEOPLE[key].name.toLowerCase().replace(/\s+/g, '.')}@${DOMAIN}`;

// ---- pages ------------------------------------------------------------------------------------
// review: 'agent' (approved by the reviewer agent), 'person' (the agent escalates, the page author
// approves), 'initial' (written to disk by prepare, never reviewed).
const PLAN = [
  ['microscopy/basics.md', 'hannah', 'agent'],
  ['microscopy/sample-preparation.md', 'minh', 'agent'],
  ['microscopy/techniques/light-sheet/lattice-light-sheet-microscopy.md', 'kenji', 'agent'],
  ['microscopy/techniques/fourier-ptychography.md', 'linh', 'agent'],
  ['microscopy/optics/numerical-aperture.md', 'minh', 'person'],
  ['microscopy/optics/objective-optics.md', 'hannah', 'agent'],
  ['microscopy/techniques/time-lapse-microscopy.md', 'priya', 'agent'],
  ['microscopy/electron/ultramicrotomy.md', 'daniel', 'agent'],
  ['microscopy/instruments/stereo-microscope.md', null, 'initial'],
  ['stains/fluorescent/dapi.md', 'sofia', 'agent'],
  ['stains/fluorescent/hoechst-stain.md', 'sofia', 'agent'],
  ['stains/histology/immunocytochemistry.md', 'daniel', 'person'],
  ['stains/histology/trichrome-staining.md', 'daniel', 'agent'],
  ['stains/electron/negative-stain.md', 'kenji', 'agent'],
  ['stains/fluorescent/rhodamine-b.md', 'priya', 'agent'],
  ['stains/fluorescent/molecular-beacon.md', 'sofia', 'agent'],
  ['analysis/screening/cell-painting.md', 'priya', 'agent'],
  ['analysis/screening/high-content-screening.md', 'kenji', 'agent'],
  ['analysis/colocalization.md', 'minh', 'person'],
  ['analysis/software/cellprofiler.md', 'kenji', 'agent'],
  ['lab-notes/image-observations.md', null, 'initial'],
  ['about/attribution.md', 'owner', 'agent'],
];
const AUTHORS = {
  'microscopy/': 'linh',
  'stains/': 'marco',
  'analysis/': 'aisha',
  'lab-notes/': 'linh',
};
const ATTRIBUTION = `# Attribution

The pages under microscopy/, stains/ and analysis/ (except *Microscopy Basics* and *Sample Preparation*) are derived from articles of the English Wikipedia (https://en.wikipedia.org), converted to Markdown.

Licence: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/. Authors: Wikipedia contributors; see the history of each article on Wikipedia.

## About this demo

This wiki is local demo data (tools/demo/seed.mjs). The people are fictional. Reviews by the reviewer agent were recorded by the seed script without a model (provider "demo-seed"); votes, source checks and reports are illustrations, not real checks of the sources.
`;
const pageText = (p) =>
  p === 'about/attribution.md' ? ATTRIBUTION : fs.readFileSync(path.join(PAGES, p), 'utf8');

function ownersFile(ownerEmail) {
  const rows = Object.entries(AUTHORS).map(([p, k]) => `| ${p} | ${email(k)} |`);
  return `# Page authors\n\nWho reviews escalations, spot checks and reports for each part of the wiki (CODEOWNERS order: the last matching row wins).\n\n| Pages | Owners |\n| --- | --- |\n| ** | ${ownerEmail} |\n${rows.join('\n')}\n`;
}

function readEnv() {
  return Object.fromEntries(
    fs
      .readFileSync(path.join(REPO, '.env'), 'utf8')
      .split('\n')
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [
        l.slice(0, l.indexOf('=')),
        l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, ''),
      ]),
  );
}

function prepare() {
  const root = path.resolve(args.root);
  if (fs.existsSync(root) && fs.readdirSync(root).length) throw new Error(`${root} is not empty`);
  const env = readEnv();
  const write = (p, text) => {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    fs.writeFileSync(path.join(root, p), text);
  };
  for (const [p, , review] of PLAN) if (review === 'initial') write(p, pageText(p));
  write('wiki-meta/owners.md', ownersFile(env.OWNER_EMAIL));
  console.log(`prepared ${root}`);
}

// ---- API --------------------------------------------------------------------------------------
class Client {
  constructor(base, label) {
    this.base = base;
    this.label = label;
    this.cookie = '';
    this.csrf = '';
    this.bearer = '';
  }
  async login(mail, password) {
    const res = await fetch(`${this.base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: mail, password }),
    });
    if (!res.ok) throw new Error(`login ${mail}: ${res.status} ${await res.text()}`);
    this.cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    this.csrf = (await res.json()).csrfToken;
    return this;
  }
  withToken(token) {
    this.bearer = token;
    return this;
  }
  async call(method, p, body, extra = {}) {
    const headers = this.bearer
      ? { authorization: `Bearer ${this.bearer}` }
      : { cookie: this.cookie, 'x-csrf-token': this.csrf };
    const res = await fetch(p.startsWith('http') ? p : `${this.base}/api/v1${p}`, {
      method,
      headers: { ...headers, ...extra, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data };
  }
  async ok(method, p, body, extra) {
    const r = await this.call(method, p, body, extra);
    if (r.status >= 300)
      throw new Error(`${this.label}: ${method} ${p}: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  }
}
const enc = encodeURIComponent;
const titleOf = (text) => (text.match(/^# (.+)$/m)?.[1] ?? 'Untitled').trim();

async function seed(only) {
  const env = readEnv();
  const api = args.api;
  const accounts = fs.existsSync(args.accounts)
    ? JSON.parse(fs.readFileSync(args.accounts, 'utf8'))
    : {};
  const save = () =>
    fs.writeFileSync(args.accounts, JSON.stringify(accounts, null, 1), { mode: 0o600 });
  const owner = await new Client(api, 'owner').login(env.OWNER_EMAIL, env.OWNER_PASSWORD);
  const internal = new Client(
    env.INTERNAL_API_URL.replace(/\/internal\/v1$/, ''),
    'internal',
  ).withToken(env.SERVICE_TOKEN);
  const ip = (p) => `${env.INTERNAL_API_URL}${p}`;

  // people
  accounts.password ??= `demo-${crypto.randomBytes(9).toString('base64url')}`;
  save();
  const teams = {};
  const existingTeams = (await owner.ok('GET', '/admin/teams?limit=100')).items;
  for (const [k, name] of Object.entries(TEAMS))
    teams[k] =
      existingTeams.find((t) => t.name === name)?.id ??
      (await owner.ok('POST', '/admin/teams', { name })).id;
  const users = (await owner.ok('GET', '/admin/users?limit=100')).items;
  const me = users.find((u) => u.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase());
  await owner.ok('PATCH', `/admin/users/${me.id}`, { name: 'Ha Le', teamId: teams.imaging });
  const agentUser = users.find((u) => u.kind === 'agent');
  if (!agentUser) throw new Error('no reviewer agent user (boot seeds it)');
  const as = { owner };
  const ids = { owner: me.id, agent: agentUser.id };
  for (const [k, p] of Object.entries(PEOPLE)) {
    let u = users.find((x) => x.email === email(k));
    if (!u)
      u = await owner.ok('POST', '/admin/users', {
        email: email(k),
        name: p.name,
        roles: p.roles,
        teamId: p.team ? teams[p.team] : null,
        password: accounts.password,
      });
    ids[k] = u.id;
    accounts[k] = { email: email(k), name: p.name, roles: p.roles };
    as[k] = await new Client(api, k).login(email(k), accounts.password);
  }
  save();
  // The agent needs a live `review` token to be assigned and to decide. Revoked at the end.
  const tok = await owner.ok('POST', '/admin/tokens', {
    userId: agentUser.id,
    name: 'demo seed (revoked after seeding)',
    scopes: ['read', 'discuss', 'review'],
  });
  const agent = new Client(api, 'agent').withToken(tok.token);
  as.agent = agent;
  const settings = await owner.ok('GET', '/admin/review-settings');
  if (settings.reviewModel !== 'self_managed')
    await owner.ok('PATCH', '/admin/review-settings', { reviewModel: 'self_managed' });

  const stats = {
    published: 0,
    agentApproved: 0,
    personApproved: 0,
    escalated: 0,
    sentBack: 0,
    ballots: 0,
    sourceChecks: 0,
    reports: 0,
    topics: 0,
    failed: [],
  };
  const fail = (step, e) => {
    stats.failed.push({ step, error: String(e.message ?? e).slice(0, 300) });
    console.warn(`! ${step}: ${e.message ?? e}`);
  };

  // ---- worker stand-in --------------------------------------------------------------------------
  async function waitFor(fn, what, tries = 60) {
    for (let i = 0; i < tries; i++) {
      const v = await fn();
      if (v) return v;
      await sleep(250);
    }
    throw new Error(`timeout waiting for ${what}`);
  }
  async function finishQuality(slug, findingsFor = () => []) {
    const run = await waitFor(async () => {
      const q = await owner.ok('GET', `/proposals/${slug}/findings`);
      return q.latest && ['queued', 'running'].includes(q.latest.status) ? q.latest : null;
    }, `quality run of ${slug}`);
    const input = (await internal.ok('GET', ip(`/jobs/${run.id}/input`))).input;
    const proposed = input.blocks.find((b) => b.id === 'proposed');
    const findings = findingsFor(proposed?.text ?? '').map((f) => ({
      origin: 'model',
      original: null,
      ...f,
      quote: { block: 'proposed', text: f.quote },
    }));
    const chars = input.blocks.reduce((n, b) => n + b.text.length, 0) + input.rules.text.length;
    await internal.ok('POST', ip(`/jobs/${run.id}/result`), {
      status: 'ok',
      output: {
        promptVersion: 'quality-v1',
        provider: 'demo-seed',
        model: 'scripted',
        rulesSha256: input.rules.sha256,
        usage: { inputTokens: Math.round(chars / 4), outputTokens: 120 + 90 * findings.length },
        findings,
        dropped: { unknownRule: 0, unknownBlock: 0, emptyQuote: 0, quoteNotFound: 0 },
      },
    });
  }
  async function agentJob(slug) {
    return waitFor(async () => {
      const list = await owner.ok('GET', '/ops/jobs?kind=agent_review&limit=50');
      return (
        list.items.find(
          (j) => j.subject?.slug === slug && ['queued', 'running'].includes(j.status),
        ) ?? null
      );
    }, `agent run of ${slug}`);
  }
  // verdict: approve | reject | escalate. Plays the worker's agent_review run end to end.
  async function agentReview(
    slug,
    { verdict, reason, claims = [], findings, kind = 'rereview', triggers },
  ) {
    await finishQuality(slug, findings);
    const job = await agentJob(slug);
    await internal.ok('GET', ip(`/jobs/${job.id}/input`));
    const detail = await agent.ok('GET', `/proposals/${slug}`);
    let outcome;
    let decisionId = null;
    let escalationId = null;
    const refusals = [];
    const escalate = async (why, cited) => {
      const e = await agent.ok('POST', `/proposals/${slug}/escalations`, {
        kind,
        reason: why,
        bundleHash: detail.bundleHash,
        ...(cited && { triggers: cited }),
      });
      void e;
      outcome = 'escalated';
      stats.escalated++;
    };
    if (verdict === 'escalate') await escalate(reason, triggers);
    else {
      const r = await agent.call('POST', `/proposals/${slug}/decisions`, {
        approve: verdict === 'approve',
        reason,
        ...detail.preview.binding,
      });
      if (r.status === 409 && r.data?.code === 'ESCALATION_REQUIRED') {
        const fired = r.data.fields.map((f) => f.code);
        refusals.push({ code: 'ESCALATION_REQUIRED', triggers: fired });
        await escalate(
          `I would approve this, but it needs a person: ${r.data.fields.map((f) => f.message).join('; ')}.`,
          fired,
        );
      } else if (r.status >= 300)
        throw new Error(`agent decision ${slug}: ${r.status} ${JSON.stringify(r.data)}`);
      else outcome = verdict === 'approve' ? 'approved' : 'rejected';
    }
    if (outcome === 'approved') stats.agentApproved++;
    if (outcome === 'rejected') stats.sentBack++;
    if (outcome !== 'escalated')
      decisionId =
        (await owner.ok('GET', `/proposals/${slug}`)).decisions.findLast(
          (d) => d.reviewerKind === 'agent',
        )?.id ?? null;
    else
      escalationId =
        (await owner.ok('GET', `/proposals/${slug}/escalation`)).escalations.findLast(
          (e) => e.requestedBy?.kind === 'agent',
        )?.id ?? null;
    const res = await internal.call('POST', ip(`/jobs/${job.id}/result`), {
      status: 'ok',
      output: {
        promptVersion: 'agent-review-v1',
        provider: 'demo-seed',
        model: 'scripted',
        usage: { inputTokens: 2400, outputTokens: 260 },
        outcome,
        verdict: refusals.length ? 'approve' : verdict,
        decisionId,
        escalationId,
        notes: reason,
        claims,
        refusals,
      },
    });
    if (res.status >= 300)
      fail(`agent result ${slug}`, new Error(`${res.status} ${JSON.stringify(res.data)}`));
    return outcome;
  }
  async function approveAsPerson(slug, who, reason) {
    const c = as[who];
    const d = await c.ok('GET', `/proposals/${slug}`);
    const r = await c.ok('POST', `/proposals/${slug}/decisions`, {
      approve: true,
      reason,
      ...d.preview.binding,
    });
    if (r.state !== 'published')
      await waitFor(
        async () => (await owner.ok('GET', `/proposals/${slug}`)).state === 'published',
        `publish ${slug}`,
      );
    stats.personApproved++;
  }
  async function submit(who, targetPath, content, reason, extra = {}) {
    const cur = await owner.call('GET', `/wiki/pages/${enc(targetPath)}`);
    const base =
      cur.status === 200 ? { versionLabel: cur.data.versionLabel, sha256: cur.data.sha256 } : null;
    const r = await as[who].ok('POST', '/contributions', {
      targetPath,
      base,
      content,
      reason,
      title: extra.title ?? `${base ? 'Update' : 'Add'}: ${titleOf(content)}`.slice(0, 120),
      ...extra,
    });
    return r.slug;
  }
  async function published(slug) {
    return waitFor(
      async () => (await owner.ok('GET', `/proposals/${slug}`)).state === 'published',
      `publish ${slug}`,
      80,
    );
  }

  // ---- helpers on sections ----------------------------------------------------------------------
  const page = async (p) => owner.ok('GET', `/wiki/pages/${enc(p)}`);
  async function section(p, title) {
    const pg = await page(p);
    const s = title === null ? pg.sections[0] : pg.sections.find((x) => x.title === title);
    if (!s)
      throw new Error(
        `no section "${title}" on ${p}: ${pg.sections.map((x) => x.title).join(' | ')}`,
      );
    return { path: p, anchor: s.anchor, sectionHash: s.hash, pg };
  }
  async function ballot(who, p, title, vote, reason) {
    try {
      const s = await section(p, title);
      await as[who].ok('POST', '/ballots', {
        path: p,
        anchor: s.anchor,
        sectionHash: s.sectionHash,
        vote,
        reason,
      });
      stats.ballots++;
    } catch (e) {
      fail(`ballot ${who} ${p}#${title}`, e);
    }
  }
  function sectionRefs(pg, anchor) {
    // footnote ids used in the section → their definitions anywhere on the page → doi/url refs
    const md = pg.markdown;
    const lines = md.split('\n');
    const idx = pg.sections.findIndex((x) => x.anchor === anchor);
    const heads = lines.map((l, i) => (/^#{1,6} /.test(l) ? i : -1)).filter((i) => i >= 0);
    const titleLine = heads.findIndex(
      (i) => lines[i].replace(/^#+ /, '').trim() === pg.sections[idx].title,
    );
    const from = titleLine >= 0 ? heads[titleLine] : 0;
    const to =
      titleLine >= 0 && heads[titleLine + 1] !== undefined ? heads[titleLine + 1] : lines.length;
    const body = lines.slice(from, to).join('\n');
    const refs = [];
    for (const [, id] of body.matchAll(/\[\^([^\]]+)\](?!:)/g)) {
      const def =
        md.match(
          new RegExp(`^\\[\\^${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]:(.*)$`, 'm'),
        )?.[1] ?? '';
      const doi = def.match(/10\.\d{4,9}\/[^\s)\]]+/)?.[0]?.replace(/[.,;]+$/, '');
      if (doi) refs.push(`doi:${doi.toLowerCase()}`);
      else {
        const url = def.match(/https?:\/\/[^\s)\]]+/)?.[0];
        if (url) refs.push(`url:${url.replace(/#.*$/, '')}`);
      }
    }
    return [...new Set(refs)];
  }
  async function sourceCheck(who, p, title, note, result = 'supported', extra = {}) {
    try {
      const s = await section(p, title);
      const ref = sectionRefs(s.pg, s.anchor)[0];
      if (!ref) throw new Error('section cites no doi/url');
      await as[who].ok('POST', '/source-checks', {
        path: p,
        anchor: s.anchor,
        sectionHash: s.sectionHash,
        sourceRef: ref,
        result,
        note,
        location: 'Abstract and results',
        ...extra,
      });
      stats.sourceChecks++;
    } catch (e) {
      fail(`source check ${who} ${p}#${title}`, e);
    }
  }
  async function topic(who, p, title, heading, body, replies = [], close) {
    try {
      const s = title === undefined ? null : await section(p, title);
      let t = await as[who].ok('POST', '/topics', {
        path: p,
        anchor: s?.anchor ?? null,
        title: heading,
        body,
      });
      stats.topics++;
      for (const [r, text, kind] of replies)
        t = await as[r].ok('POST', `/topics/${t.id}/comments`, {
          body: text,
          ...(kind === 'agreement' ? { kind, agreesWith: t.entries.at(-1).seq } : {}),
        });
      if (close)
        await as[close[0]].ok('POST', `/topics/${t.id}/close`, {
          outcome: close[1],
          reason: close[2],
        });
      return t;
    } catch (e) {
      fail(`topic ${p} ${heading}`, e);
      return null;
    }
  }
  async function report(who, p, title, kind, fields) {
    const s = await section(p, title);
    const r = await as[who].ok('POST', '/reports', {
      path: p,
      anchor: s.anchor,
      sectionHash: s.sectionHash,
      kind,
      blocking: false,
      sawCounts: false,
      ...fields,
    });
    stats.reports++;
    return r.attestation;
  }

  // ---- 7. the reviewer agent does not trust some sources -----------------------------------------
  // agent `not_supported` → *Under re-check* ("The reviewer agent found the source does not support it");
  // agent `unverifiable` → stays *Reviewed* with "source not checkable"
  async function agentChecks() {
    await sourceCheck(
      'agent',
      'microscopy/techniques/fourier-ptychography.md',
      'Advantages',
      'The cited paper reports the resolution gain for one low-NA objective and sample; the section states it as a general property of the method.',
      'not_supported',
      { excerpt: 'Results were obtained with a 2x, 0.08 NA objective.' },
    );
    await sourceCheck(
      'agent',
      'stains/electron/negative-stain.md',
      'Transmission electron microscopy',
      'The cited source describes uranyl acetate staining but does not give the contrast or resolution figures this section attributes to it.',
      'not_supported',
    );
    await sourceCheck(
      'agent',
      'analysis/colocalization.md',
      'History',
      'The cited article does not mention the dates or the people this section credits; the claim may come from another source.',
      'not_supported',
    );
    await sourceCheck(
      'agent',
      'analysis/software/cellprofiler.md',
      'History',
      'The cited page could not be read (link no longer resolves); the claim could not be checked.',
      'unverifiable',
    );
    await sourceCheck(
      'agent',
      'stains/fluorescent/molecular-beacon.md',
      'Applications',
      'The source is behind a paywall and no excerpt was available; not checkable.',
      'unverifiable',
    );
  }

  if (only === 'agent-checks') await agentChecks();
  else {
    // ---- 1. pages ---------------------------------------------------------------------------------
    const AGENT_NOTES = {
      'microscopy/basics.md':
        'Short introductory page; the statements are general and consistent with standard bright-field practice. No sourced claims changed.',
      'stains/fluorescent/dapi.md':
        'Spectral and binding statements match the cited sources (Kapuscinski 1995). Toxicity section is hedged appropriately.',
      'about/attribution.md':
        'Attribution and licence notice; matches the CC BY-SA 4.0 terms of the imported articles.',
    };
    for (const [p, who, review] of PLAN) {
      if (review === 'initial') continue;
      try {
        const exists = await owner.call('GET', `/wiki/pages/${enc(p)}`);
        if (exists.status === 200) continue;
        const text = pageText(p);
        const reason =
          who === 'owner'
            ? 'Licence and attribution for the imported articles.'
            : `New page on ${titleOf(text)}, imported from the English Wikipedia article (CC BY-SA) and checked against our lab use.`;
        const slug = await submit(who, p, text, reason);
        const claims = [
          {
            claim: `${titleOf(text)}: lead section summarises the cited sources`,
            source: null,
            supported: true,
          },
        ];
        if (review === 'agent') {
          await agentReview(slug, {
            verdict: 'approve',
            reason:
              AGENT_NOTES[p] ??
              `New page, content is encyclopedic and every sourced statement keeps its citation. No quality findings; approving.`,
            claims,
          });
          await published(slug);
        } else {
          await agentReview(slug, {
            verdict: 'escalate',
            reason:
              'Long technical page with formulas and numeric claims I cannot verify against the sources; asking the page author to review.',
            triggers: ['judgement'],
            claims,
          });
          const reviewer = AUTHORS[Object.keys(AUTHORS).find((k) => p.startsWith(k))];
          await approveAsPerson(
            slug,
            reviewer,
            'Checked the formulas and the numbers against the cited references. Good to publish.',
          );
        }
        stats.published++;
        console.log(`published ${p} (${review})`);
      } catch (e) {
        fail(`page ${p}`, e);
      }
    }
    await owner.ok('POST', '/admin/reindex');

    // ---- 2. evidence: confirmations ---------------------------------------------------------------
    await sourceCheck(
      'marco',
      'stains/fluorescent/dapi.md',
      'History',
      'Excitation/emission maxima and AT-binding match Kapuscinski (1995).',
    );
    await ballot(
      'lucia',
      'stains/fluorescent/dapi.md',
      null,
      'confirm',
      'Matches what we see on the widefield: strong nuclear signal with the DAPI filter set.',
    );
    await ballot(
      'tom',
      'stains/fluorescent/dapi.md',
      null,
      'confirm',
      'Correct, and the note on live-cell permeability matches our experience.',
    );
    await ballot(
      'kenji',
      'stains/fluorescent/dapi.md',
      null,
      'confirm',
      'Checked against the Thermo Fisher product sheet.',
    );
    await ballot(
      'lucia',
      'stains/fluorescent/hoechst-stain.md',
      'Applications',
      'confirm',
      'We use Hoechst 33342 for live nuclei exactly as described.',
    );
    await ballot(
      'daniel',
      'stains/fluorescent/hoechst-stain.md',
      'Applications',
      'confirm',
      'Agree; the cell-cycle use is standard in our flow core.',
    );
    await sourceCheck(
      'aisha',
      'analysis/screening/cell-painting.md',
      'Methodology',
      'Six dyes and five channels as in Bray et al. 2016 (Nature Protocols).',
    );
    await ballot(
      'tom',
      'analysis/screening/cell-painting.md',
      'Methodology',
      'confirm',
      'Matches the protocol we ran on the Opera Phenix.',
    );
    await sourceCheck(
      'linh',
      'microscopy/techniques/light-sheet/lattice-light-sheet-microscopy.md',
      'Theory',
      'Bessel beam lattice description checked against Chen et al. 2014 (Science).',
    );
    await ballot(
      'an',
      'microscopy/basics.md',
      null,
      'confirm',
      'Clear and correct for the teaching scopes.',
    );
    await ballot(
      'minh',
      'microscopy/basics.md',
      null,
      'confirm',
      'Agree with the order: lowest power first.',
    );
    try {
      const s = await section('microscopy/optics/objective-optics.md', 'Magnification');
      await owner.ok('POST', '/owner-confirmations', {
        path: s.path,
        anchor: s.anchor,
        sectionHash: s.sectionHash,
        note: 'Matches the objective markings on our Nikon and Zeiss objectives.',
      });
      stats.sourceChecks++;
    } catch (e) {
      fail('owner confirmation', e);
    }

    // ---- 3. Under re-check ------------------------------------------------------------------------
    // a) rejected by people (net < 0)
    await ballot(
      'kenji',
      'stains/histology/trichrome-staining.md',
      'Procedure',
      'confirm',
      'Reads fine to me.',
    );
    await ballot(
      'lucia',
      'stains/histology/trichrome-staining.md',
      'Procedure',
      'reject',
      'The second paragraph mixes the yellow-dye step into the red-dye step; the order is unclear and "(2021)." is a broken citation.',
    );
    await ballot(
      'tom',
      'stains/histology/trichrome-staining.md',
      'Procedure',
      'reject',
      'Agree with Lucia: the citations in this section are broken, so nothing here can be checked.',
    );
    // b) a report confirmed by the page author
    try {
      const att = await report('an', 'stains/fluorescent/rhodamine-b.md', 'Safety and health', 'outdated', {
        quote: 'Rhodamine B',
        suggestion: 'Update the regulatory status (EU and California lists) with a current source.',
        evidence: 'The cited regulatory information is more than ten years old.',
      });
      const q = await as.marco.ok('GET', '/credibility/queue?type=report&limit=50');
      const item =
        q.items.find((i) => i.section?.path === 'stains/fluorescent/rhodamine-b.md') ??
        q.items.find((i) => i.id === att.id);
      await as.marco.ok('POST', '/credibility/decisions', {
        type: 'report',
        id: item.id,
        outcome: 'confirm',
        reason:
          'Confirmed: the regulatory status needs a current source. Keeping the section under re-check until it is updated.',
      });
    } catch (e) {
      fail('report rhodamine-b', e);
    }
    // c) a retracted source
    try {
      const s = await section('microscopy/techniques/time-lapse-microscopy.md', 'Applications');
      const ref = sectionRefs(s.pg, s.anchor).find((r) => r.startsWith('doi:'));
      if (!ref) throw new Error('no DOI in Applications');
      const inv = await owner.ok('POST', '/credibility/invalidations', {
        kind: 'retraction',
        ref,
        detail: 'Demo: marked as retracted to show the re-check flow (not a real retraction).',
      });
      console.log(`retraction ${ref}: ${inv.affected?.length ?? 0} sections`);
    } catch (e) {
      fail('retraction', e);
    }
    // d) a discussion put on hold
    await topic(
      'tom',
      'analysis/screening/high-content-screening.md',
      'Software',
      'Is the vendor list still current?',
      'Several of the packages named here were renamed or discontinued. Should we keep them until someone checks?',
      [
        [
          'kenji',
          'Two of them are discontinued as far as I know; CellProfiler and Harmony are still current.',
        ],
      ],
      [
        'aisha',
        'on_hold',
        'On hold until someone checks the vendor list against current product pages.',
      ],
    );
    // open report, not decided yet
    try {
      await report('tom', 'stains/fluorescent/molecular-beacon.md', 'Synthesis', 'unclear', {
        quote: 'quencher',
        suggestion: 'Add which quencher/fluorophore pairs are typical (e.g. FAM/BHQ1).',
      });
    } catch (e) {
      fail('report molecular-beacon', e);
    }

    // ---- 4. discussions ---------------------------------------------------------------------------
    await topic(
      'an',
      'microscopy/basics.md',
      undefined,
      'Which objective should I start with for live cells?',
      'For live cells in a dish, is the lowest-power advice still right, or should I go straight to a long-working-distance objective?',
      [
        [
          'hannah',
          'Start at 10x to find the cells, then switch to a long-working-distance 20x or 40x; standard high-NA objectives will not reach through the dish bottom.',
        ],
        [
          'linh',
          'Agree. Also use the inverted scope in room 2.14: the upright one cannot focus through the dish.',
        ],
        ['an', 'Thanks, that worked.', 'agreement'],
      ],
      ['linh', 'resolved', 'Answered; the long-working-distance tip is now in the training notes.'],
    );
    await topic(
      'kenji',
      'stains/fluorescent/dapi.md',
      'Live cells and toxicity',
      'DAPI or Hoechst for live imaging?',
      'We need a nuclear stain for a 24 h time-lapse. Is DAPI acceptable at low concentration, or should we always use Hoechst?',
      [
        [
          'sofia',
          'Hoechst 33342 is the usual choice for live cells; DAPI enters live cells poorly and needs higher concentrations.',
        ],
        [
          'marco',
          'Either way keep the UV dose low; phototoxicity is the bigger problem over 24 h. Consider a far-red DNA dye instead.',
        ],
      ],
    );
    await topic(
      'lucia',
      'analysis/software/cellprofiler.md',
      undefined,
      'Recommended pipeline for nuclei segmentation?',
      'Is there a shared CellProfiler pipeline for DAPI-stained nuclei that the core recommends?',
      [
        [
          'kenji',
          'Yes, the IdentifyPrimaryObjects pipeline on the shared drive (imaging/pipelines/nuclei-v3.cppipe). Works well for 20x.',
        ],
      ],
    );
    await topic(
      'priya',
      'analysis/colocalization.md',
      'Interpretation of results',
      'Pearson or Manders for our data?',
      `Our two channels differ a lot in intensity. Should we report Manders' coefficients instead of Pearson's?`,
      [
        [
          'aisha',
          `Report both, with the thresholds you used. Manders' depends heavily on thresholding, so state the method.`,
        ],
      ],
    );

    // ---- 5. contributions in flight ---------------------------------------------------------------
    const edit = async (p, fn) => {
      const pg = await page(p);
      return fn(pg.markdown.replace(/^<!-- md-wiki:status[\s\S]*?-->\n+/, ''));
    };
    // P1 edits a confirmed section → the agent is refused (checked_section) and escalates to the page author
    try {
      const content = await edit('stains/fluorescent/dapi.md', (t) =>
        t.replace(
          'It is used extensively in fluorescence microscopy.',
          'It is used extensively in fluorescence microscopy. When bound to DNA, DAPI is excited by ultraviolet light (about 358 nm) and emits blue light (about 461 nm).',
        ),
      );
      const slug = await submit(
        'kenji',
        'stains/fluorescent/dapi.md',
        content,
        'Add the excitation and emission maxima to the lead; we keep getting asked which filter set to use.',
      );
      await agentReview(slug, {
        verdict: 'approve',
        reason: 'The added maxima match the cited spectra.',
        claims: [
          {
            claim: 'DAPI excitation ~358 nm, emission ~461 nm when bound to DNA',
            source: 'doi:10.3109/10520299509108199',
            supported: true,
          },
        ],
      });
    } catch (e) {
      fail('P1 dapi', e);
    }
    // P2 fixes the section under re-check → the agent asks the page authors in a discussion
    try {
      const content = await edit('stains/histology/trichrome-staining.md', (t) =>
        t
          .replace(
            'It is usually applied from a saturated solution in 80% ethanol',
            'The yellow or orange dye is usually applied from a saturated solution in 80% ethanol',
          )
          .replaceAll('(2021).', ''),
      );
      const slug = await submit(
        'daniel',
        'stains/histology/trichrome-staining.md',
        content,
        'Fix the step order in Procedure and remove the broken "(2021)." citations reported by readers.',
      );
      await agentReview(slug, {
        verdict: 'escalate',
        kind: 'discussion',
        triggers: ['judgement'],
        reason:
          'This changes a section that readers rejected. The wording is clearer, but removing the citations leaves the paragraph unsourced; asking the page author whether to add a source first.',
      });
    } catch (e) {
      fail('P2 trichrome', e);
    }
    // P3 drops a citation → quality finding, the agent sends it back
    try {
      let removed = '';
      const content = await edit('analysis/screening/cell-painting.md', (t) => {
        const at = t.indexOf('## Methodology');
        const m = t.slice(at).match(/\[\^[^\]]+\](?!:)/);
        removed = m[0];
        return t.slice(0, at) + t.slice(at).replace(m[0], '');
      });
      const slug = await submit(
        'priya',
        'analysis/screening/cell-painting.md',
        content,
        'Tidy up the Methodology paragraph.',
      );
      await agentReview(slug, {
        verdict: 'reject',
        findings: (text) => {
          const sentence =
            text
              .slice(text.indexOf('## Methodology'))
              .split('\n')
              .find((l) => l.length > 80)
              ?.slice(0, 160) ?? 'Methodology';
          return [
            {
              rule: 'unexplained-removal',
              severity: 'warning',
              message: `A citation (${removed}) was removed from Methodology without a reason.`,
              quote: sentence,
            },
          ];
        },
        reason: `The change removes the citation ${removed} from Methodology, and the reason does not say why. Please keep the source or explain why it no longer supports the sentence.`,
      });
    } catch (e) {
      fail('P3 cell-painting', e);
    }
    // P4 a new page → escalated to the page author, waiting for a decision
    try {
      const slug = await submit(
        'hannah',
        'stains/fluorescent/rhodamine.md',
        fs.readFileSync(path.join(PAGES, 'stains/fluorescent/rhodamine.md'), 'utf8'),
        'New overview page for the rhodamine dye family, linking Rhodamine B.',
      );
      await agentReview(slug, {
        verdict: 'escalate',
        triggers: ['judgement'],
        reason:
          'New overview page that overlaps with Rhodamine B (properties and uses). Asking the page author whether both pages should exist.',
      });
    } catch (e) {
      fail('P4 rhodamine', e);
    }
    // P5 a small edit approved by the agent → a second version in History
    try {
      const content = await edit('microscopy/electron/ultramicrotomy.md', (t) =>
        t.replace(
          '## Ultramicrotomy process\n\n',
          '## Ultramicrotomy process\n\nSections for transmission electron microscopy are typically 50–100 nm thick. ',
        ),
      );
      const slug = await submit(
        'hannah',
        'microscopy/electron/ultramicrotomy.md',
        content,
        'State the usual section thickness for TEM.',
      );
      await agentReview(slug, {
        verdict: 'approve',
        reason:
          'Adds a typical section thickness that is consistent with the rest of the page. Small, uncontroversial change.',
      });
      await published(slug);
    } catch (e) {
      fail('P5 ultramicrotomy', e);
    }
    // a draft that is not submitted yet
    try {
      const d = await as.minh.ok('POST', '/drafts', {
        targetPath: 'microscopy/optics/objective-optics.md',
        section: null,
      });
      const pg = await page('microscopy/optics/objective-optics.md');
      await as.minh.ok(
        'PATCH',
        `/drafts/${d.id}`,
        {
          content: pg.markdown
            .replace(/^<!-- md-wiki:status[\s\S]*?-->\n+/, '')
            .replace(
              '### Working distance\n\n',
              '### Working distance\n\nLong-working-distance objectives are used for live cells in dishes. ',
            ),
          reason: 'Add a note on long-working-distance objectives (from the basics discussion).',
          title: 'Note on long-working-distance objectives',
        },
        { 'if-match': d.updatedAt },
      );
    } catch (e) {
      fail('draft', e);
    }

    // ---- 6. follows -------------------------------------------------------------------------------
    for (const [who, p] of [
      ['tom', 'analysis/screening/cell-painting.md'],
      ['lucia', 'stains/histology/trichrome-staining.md'],
      ['sofia', 'stains/fluorescent/dapi.md'],
      ['kenji', 'analysis/software/cellprofiler.md'],
      ['an', 'microscopy/basics.md'],
      ['priya', 'analysis/colocalization.md'],
    ]) {
      const r = await as[who].call('POST', '/follows', { path: p });
      if (r.status >= 300 && r.status !== 409) fail(`follow ${who} ${p}`, new Error(`${r.status}`));
    }

    await agentChecks();
  }
  await owner.ok('DELETE', `/admin/tokens/${tok.id}`);
  await owner.ok('POST', '/admin/reindex');
  save();
  console.log(JSON.stringify({ ...stats, failed: stats.failed.length }, null, 1));
  if (stats.failed.length) {
    console.log(JSON.stringify(stats.failed, null, 1));
    process.exitCode = 1;
  }
}

if (positionals[0] === 'prepare') prepare();
else if (positionals[0] === 'seed') await seed();
else if (positionals[0] === 'agent-checks') await seed('agent-checks');
else throw new Error('usage: seed.mjs prepare --root DIR | seed --accounts FILE [--api URL]');
