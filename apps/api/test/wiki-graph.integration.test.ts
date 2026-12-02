import 'reflect-metadata';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import type { CreatedTokenDto, LoginDto } from '../src/auth/identity.dto.js';
import { API_CONFIG, loadConfig } from '../src/config/env.js';
import { configureHttp } from '../src/config/http.js';
import type { GraphDto } from '../src/wiki/read.dto.js';
import { testSchema } from './test-schema.js';

const database = testSchema();
const email = 'graph-owner@example.org';
const password = 'graph test password';
const a = 'microscopy/alpha.md';
const b = 'microscopy/beta.md';
const c = 'lab-notes/gamma.md';
const d = 'lab-notes/delta.md';
const body = <T>(res: Omit<Response, 'body'> & { body: T }): T => res.body;
let app: INestApplication | undefined;
let root = '';
let cookie = '';
let csrf = '';

function http() {
  return request(app?.getHttpServer() as Parameters<typeof request>[0]);
}
function graph(query: Record<string, string> = {}) {
  return http().get('/api/v1/wiki/graph').query(query).set('Cookie', cookie);
}
async function reindex() {
  await http()
    .post('/api/v1/admin/reindex')
    .set('Cookie', cookie)
    .set('X-CSRF-Token', csrf)
    .expect(200);
}
const edges = (dto: GraphDto) => dto.edges.map(({ source, target }) => `${source} → ${target}`);
const node = (dto: GraphDto, path: string) => dto.nodes.find((n) => n.path === path);

beforeAll(async () => {
  database.migrate();
  root = await mkdtemp(join(tmpdir(), 'md-wiki-graph-'));
  await mkdir(join(root, 'microscopy'));
  await mkdir(join(root, 'lab-notes'));
  await mkdir(join(root, 'wiki-meta'));
  await writeFile(
    join(root, a),
    [
      '# Alpha',
      '',
      'See [beta](beta.md), [beta again](./beta.md#x), [[lab-notes/gamma|gamma]], [me](alpha.md),',
      '[gone](gone.md), [web](https://example.org) and `[[lab-notes/delta]]` in code.',
      '',
    ].join('\n'),
  );
  await writeFile(join(root, b), '# Beta\n\nBack to [alpha](/wiki/microscopy/alpha.md).\n');
  await writeFile(join(root, c), '# Gamma\n\nNo links here.\n');
  await writeFile(join(root, d), '# Delta\n\nLinks [[microscopy/alpha]].\n');
  await writeFile(
    join(root, 'wiki-meta/topics.md'),
    '| folder | name |\n| --- | --- |\n| microscopy | Imaging |\n',
  );
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue({
      ...loadConfig(),
      DATABASE_URL: database.url,
      WIKI_ROOT: root,
      OWNER_EMAIL: email,
      OWNER_PASSWORD: password,
    })
    .compile();
  app = module.createNestApplication();
  configureHttp(app, { public: true });
  await app.get(AuthService).seedOwner();
  await app.init();
  const res = await http().post('/api/v1/auth/login').send({ email, password }).expect(200);
  const header: unknown = res.header['set-cookie'];
  const first: unknown = Array.isArray(header) ? header[0] : header;
  cookie = typeof first === 'string' ? (first.split(';')[0] ?? '') : '';
  csrf = body<LoginDto>(res).csrfToken;
  await reindex();
}, 30_000);

afterAll(async () => {
  try {
    await app?.close();
  } finally {
    try {
      await database.drop();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

it('returns every readable page as a node and page links as deduplicated edges', async () => {
  const dto = body<GraphDto>(await graph().expect(200));
  expect(dto.nodes.map(({ path }) => path)).toEqual([d, c, a, b, 'wiki-meta/topics.md']);
  expect(edges(dto)).toEqual([`${d} → ${a}`, `${a} → ${c}`, `${a} → ${b}`, `${b} → ${a}`]);
  expect(node(dto, a)).toEqual({
    path: a,
    title: 'Alpha',
    topic: { id: 'microscopy', name: 'Imaging' },
    linksOut: 2,
    linksIn: 2,
    // gone.md; the self-link, the external link and the code span are not links.
    unresolved: 1,
  });
  expect(node(dto, c)?.topic).toEqual({ id: 'lab-notes', name: 'Lab Notes' });
  expect(dto.unresolved).toEqual([{ source: a, target: 'microscopy/gone.md' }]);
});

it('narrows to a neighbourhood by depth and validates the query', async () => {
  const one = body<GraphDto>(await graph({ path: c, depth: '1' }).expect(200));
  expect(one.nodes.map(({ path }) => path)).toEqual([c, a]);
  expect(edges(one)).toEqual([`${a} → ${c}`]);
  const two = body<GraphDto>(await graph({ path: c, depth: '2' }).expect(200));
  expect(two.nodes.map(({ path }) => path)).toEqual([d, c, a, b]);
  // depth defaults to 1
  expect(body<GraphDto>(await graph({ path: c }).expect(200)).nodes).toHaveLength(2);
  expect(body<{ code: string }>(await graph({ path: c, depth: '3' }).expect(400)).code).toBe(
    'VALIDATION_FAILED',
  );
  expect(body<{ code: string }>(await graph({ path: '../x.md' }).expect(400)).code).toBe(
    'INVALID_PATH',
  );
  expect(body<{ code: string }>(await graph({ path: 'nowhere/page.md' }).expect(404)).code).toBe(
    'NOT_FOUND',
  );
});

it('re-reads changed pages: removed links leave no edges, links to missing pages stay hidden', async () => {
  // The indexer keeps rows for files removed out of band, so a page missing from the index is
  // one that never existed or was never indexed (`gone.md`, `archive/old.md`).
  await writeFile(join(root, d), '# Delta\n\nNow links only [[archive/old]].\n');
  await writeFile(join(root, b), '# Beta\n\nNo way back.\n');
  await reindex();
  const dto = body<GraphDto>(await graph().expect(200));
  expect(edges(dto)).toEqual([`${a} → ${c}`, `${a} → ${b}`]);
  expect(node(dto, a)).toMatchObject({ linksIn: 0, linksOut: 2 });
  expect(node(dto, d)).toMatchObject({ linksOut: 0, linksIn: 0, unresolved: 1 });
  expect(dto.nodes.map(({ path }) => path)).not.toContain('archive/old.md');
  expect(dto.unresolved).toContainEqual({ source: d, target: 'archive/old.md' });
});

it('requires wiki.read: anonymous callers and tokens without the read scope are refused', async () => {
  await http().get('/api/v1/wiki/graph').expect(401);
  const me = body<LoginDto>(
    await http().post('/api/v1/auth/login').send({ email, password }).expect(200),
  ).user;
  const created = body<CreatedTokenDto>(
    await http()
      .post('/api/v1/admin/tokens')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ userId: me.id, name: 'discuss only', scopes: ['discuss'] })
      .expect(201),
  );
  const res = await http()
    .get('/api/v1/wiki/graph')
    .auth(created.token, { type: 'bearer' })
    .expect(403);
  expect(body<{ code: string }>(res).code).toBe('FORBIDDEN');
  const reader = body<CreatedTokenDto>(
    await http()
      .post('/api/v1/admin/tokens')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ userId: me.id, name: 'reader', scopes: ['read'] })
      .expect(201),
  );
  await http().get('/api/v1/wiki/graph').auth(reader.token, { type: 'bearer' }).expect(200);
});
