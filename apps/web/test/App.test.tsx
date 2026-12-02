import '@testing-library/jest-dom/vitest';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { visualDraft, visualSuggestions } from '../src/dev/fixtures/contribute';
import { visualRecent, treeOf, visualSearch, visualTree } from '../src/dev/fixtures/home-search';
import { visualTopicList } from '../src/dev/fixtures/discussions';
import { visualProposal, visualProposalList } from '../src/dev/fixtures/review';
import {
  visualHistory,
  visualPage,
  visualPageTopic,
  visualSession,
} from '../src/dev/fixtures/reading';
import { visualQueueItems } from '../src/dev/fixtures/credibility';
import { credibilityHandlers } from '../src/dev/fixtures/credibility-handlers';
import { visualGraph } from '../src/dev/fixtures/graph';
import { createAppRouter } from '../src/router';

const server = setupServer(
  ...credibilityHandlers('*/api/v1'),
  http.get('*/api/v1/meta', () =>
    HttpResponse.json({ wikiName: 'A runtime wiki', wikiDescription: '' }),
  ),
  http.get('*/api/v1/auth/session', () => HttpResponse.json(visualSession)),
  http.get('*/api/v1/wiki/pages/:path', () => HttpResponse.json(visualPage)),
  http.get('*/api/v1/wiki/pages/:path/history', () => HttpResponse.json(visualHistory)),
  http.get('*/api/v1/wiki/tree', ({ request }) => {
    const topic = new URL(request.url).searchParams.get('topic');
    if (topic === visualPageTopic.id) return HttpResponse.json(treeOf([visualPageTopic]));
    return HttpResponse.json(
      topic ? treeOf(visualTree.topics.filter(({ id }) => id === topic)) : visualTree,
    );
  }),
  http.get('*/api/v1/wiki/graph', ({ request }) =>
    HttpResponse.json(visualGraph(new URL(request.url).searchParams)),
  ),
  http.get('*/api/v1/wiki/recent', () => HttpResponse.json(visualRecent)),
  http.post('*/api/v1/drafts', () => HttpResponse.json(visualDraft(false))),
  http.get('*/api/v1/drafts/:id', () => HttpResponse.json(visualDraft(false))),
  http.get('*/api/v1/me/suggestions', () => HttpResponse.json(visualSuggestions)),
  http.get('*/api/v1/search', ({ request }) =>
    HttpResponse.json(visualSearch(new URL(request.url).searchParams)),
  ),
  http.get('*/api/v1/proposals', ({ request }) =>
    HttpResponse.json(visualProposalList(new URL(request.url).searchParams.get('tab'))),
  ),
  http.get('*/api/v1/proposals/:slug', ({ params }) =>
    HttpResponse.json(visualProposal(String(params.slug), null)),
  ),
  http.get('*/api/v1/topics', ({ request }) =>
    HttpResponse.json(visualTopicList(new URL(request.url).searchParams.get('filter'))),
  ),
);
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});
afterAll(() => {
  server.close();
});

const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockClear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  // jsdom has no 2D canvas; the graph draws nothing but stays interactive.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  vi.restoreAllMocks();
});

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<RouterProvider router={router} />);
  return router;
}

it('renders the conflict screen without the workspace for the resolve route', async () => {
  const router = open('/me/suggestions/detector-table/resolve');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'The page changed under your proposal' }),
  ).toBeVisible();
  expect(router.state.matches.at(-1)?.routeId).toBe('/me/suggestions/$id/resolve');
  expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument();
  await screen.findByText('A runtime wiki');
  const banner = screen.getByRole('banner');
  expect(within(banner).queryByRole('link', { current: 'page' })).not.toBeInTheDocument();
});

it.each([
  ['/', 'Home'],
  ['/#recent', 'Recent changes'],
])('renders Home and its active link at %s', async (path, active) => {
  const router = open(path);
  expect(await screen.findByRole('heading', { name: 'A runtime wiki' })).toBeVisible();
  expect(router.state.matches.at(-1)?.routeId).toBe('/');
  expect(screen.getByRole('link', { name: active, current: 'page' })).toBeVisible();
  const search = screen.getByRole('search', { name: 'Search from home' });
  expect(search).toHaveAttribute('action', '/search');
  // Signed in: *Pages you use* is the default scope (F-01, §7.7.9).
  expect(screen.getByRole('button', { name: 'Pages you use' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(
    await within(await screen.findByRole('table')).findByRole('link', {
      name: 'Confocal microscopy',
    }),
  ).toHaveAttribute('href', '/wiki/confocal-microscopy.md');
  expect(screen.getByRole('img', { name: /^41% confirmed/u })).toBeVisible();
  // D-102: the section subline and *What changed* come from the version's publication.
  const row = within(screen.getByRole('table')).getByRole('row', { name: /Confocal microscopy/u });
  expect(row).toHaveTextContent('Detectors');
  expect(row).toHaveTextContent('Hybrid detectors named HyD; link to Detectors page');
  expect(screen.getByRole('columnheader', { name: 'What changed' })).toBeVisible();
  expect(await screen.findByText('On pages you use')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Check again' })).toHaveAttribute(
    'href',
    '/wiki/point-spread-function.md#table',
  );
});

it('sends search controls through the generated binding, keeps recheck, and links to the section', async () => {
  const requests: URLSearchParams[] = [];
  server.use(
    http.get('*/api/v1/search', ({ request }) => {
      const params = new URL(request.url).searchParams;
      requests.push(params);
      return HttpResponse.json(visualSearch(params));
    }),
  );
  open('/search?q=pinhole+size');
  const user = userEvent.setup();
  expect(await screen.findByRole('heading', { name: 'Results for “pinhole size”' })).toBeVisible();
  const results = screen.getByRole('region', { name: 'Results' });
  const principle = await within(results).findByRole('link', {
    name: 'Confocal microscopy › Principle',
  });
  expect(principle).toHaveAttribute('href', '/wiki/confocal-microscopy.md#principle');
  expect(results.querySelector('mark')).toHaveTextContent('pinhole');
  expect(within(results).queryByRole('link', { name: /Why this label/u })).not.toBeInTheDocument();
  // P6-05: *Ask a question* opens the compose form on the best hit's section (D-119).
  expect(within(results).getByRole('link', { name: 'Ask a question' })).toHaveAttribute(
    'href',
    '/ask?path=confocal-microscopy.md&section=principle&q=pinhole+size',
  );
  await user.click(screen.getByRole('button', { name: 'Most checked first' }));
  expect((await within(results).findAllByRole('article'))[0]).toHaveTextContent(
    'Pinhole alignment',
  );
  expect(requests.at(-1)?.get('sort')).toBe('trust');
  for (const label of [/^Confirmed(?! error)/u, /^Reviewed/u, /^Initial/u, /^Confirmed error/u]) {
    await user.click(screen.getByRole('checkbox', { name: label }));
    await within(results).findByRole('note');
  }
  expect(requests.at(-1)?.getAll('labels[]')).toEqual(['recheck']);
  expect(within(results).getAllByRole('article')).toHaveLength(1);
  expect(within(results).getByRole('note')).toHaveTextContent('Under re-check since 22 Nov');
  await user.click(screen.getByRole('checkbox', { name: /^Microscopy techniques/u }));
  await within(results).findByRole('note');
  expect(requests.at(-1)?.getAll('topics[]')).toEqual(['microscopy-techniques']);
  await user.click(screen.getByRole('radio', { name: 'Last 30 days' }));
  await within(results).findByRole('note');
  expect(requests.at(-1)?.get('updated')).toBe('30d');
});

it('renders Home for a signed-in reader with session initials and no Workspace link', async () => {
  server.use(
    http.get('*/api/v1/auth/session', () =>
      HttpResponse.json({
        ...visualSession,
        user: { ...visualSession.user, name: 'Ana Pérez', roles: ['reader'] },
      }),
    ),
  );
  open('/');
  const banner = await screen.findByRole('banner');
  expect(await within(banner).findByRole('link', { name: /^AP — You/u })).toBeVisible();
  expect(within(banner).queryByRole('link', { name: /Workspace/u })).not.toBeInTheDocument();
});

it('renders the Inbox at /work', async () => {
  const router = open('/work');
  expect(await screen.findByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
  expect(router.state.matches.at(-1)?.routeId).toBe('/work');
  expect(screen.getByRole('tablist', { name: 'Inbox filter' })).toBeVisible();
});

it('F-12 Credibility lists the queue by reach, shows the detail and saves a decision', async () => {
  const decisions: unknown[] = [];
  server.use(
    http.post('*/api/v1/credibility/decisions', async ({ request }) => {
      const body = (await request.json()) as { id: string };
      decisions.push(body);
      const item = visualQueueItems.find(({ id }) => id === body.id);
      return HttpResponse.json({ ...item, can: { decide: false } });
    }),
  );
  const router = open('/work/credibility');
  expect(await screen.findByRole('heading', { level: 1, name: 'Credibility' })).toBeVisible();
  expect(router.state.matches.at(-1)?.routeId).toBe('/work/credibility');
  expect(
    within(screen.getByRole('navigation', { name: 'Workspace' })).getByRole('link', {
      name: 'Credibility',
      current: 'page',
    }),
  ).toBeVisible();
  expect(await screen.findByRole('tab', { name: 'Needs a person 5' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const detail = await screen.findByRole('region', { name: 'Source retracted' });
  expect(within(detail).getByText('Deconvolution › Richardson–Lucy')).toBeVisible();
  const user = userEvent.setup();
  await user.click(within(detail).getByRole('button', { name: 'Save decision' }));
  expect(
    await within(detail).findByText('Give a reason. It is shown in the section’s evidence.'),
  ).toBeVisible();
  expect(decisions).toEqual([]);
  await user.type(
    within(detail).getByLabelText('Reason (shown in the section’s evidence)'),
    'Replaced by Pawley ch. 25',
  );
  await user.click(within(detail).getByRole('button', { name: 'Save decision' }));
  await vi.waitFor(() => {
    expect(decisions).toEqual([
      {
        type: 'retraction',
        id: visualQueueItems[0]?.id,
        outcome: 'still_correct',
        reason: 'Replaced by Pawley ch. 25',
      },
    ]);
  });
  await user.click(screen.getByRole('tab', { name: /^Sources/u }));
  expect(router.state.location.search).toEqual({ tab: 'sources' });
  expect(await screen.findByRole('table', { name: 'Sources' })).toBeVisible();
});

it.each(['', '123', 'null', '"quoted"', '日本語 & | ! :*', 'a'.repeat(201)])(
  'keeps the literal search query: %s',
  async (q) => {
    const path = `/search?${new URLSearchParams({ q })}`;
    const router = open(path);
    expect(await screen.findByRole('searchbox')).toHaveValue(q);
    expect(router.history.location.href).toBe(path);
  },
);

it('captures the whole nested wiki path separately from the editor suffix and section', async () => {
  const router = open('/wiki/lab-notes/example/%C3%A9.md/edit?section=123');
  await screen.findByRole('main');
  const match = router.state.matches.at(-1);
  expect(match?.params).toMatchObject({ _splat: 'lab-notes/example/é.md' });
  expect(match?.search).toEqual({ section: '123' });
});

const problem = (code: string, status: number, headers: Record<string, string> = {}) =>
  HttpResponse.json(
    { code },
    { status, headers: { ...headers, 'Content-Type': 'application/problem+json' } },
  );

it.each([
  ['/', 'Recently updated', 'No recent changes on the pages you follow.'],
  ['/search?q=objective', 'Results', 'Didn’t find what you need?'],
])('renders loading, retry and empty states at %s', async (path, region, empty) => {
  let finish = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  if (path === '/') {
    server.use(
      http.get(
        '*/api/v1/wiki/recent',
        async () => {
          await pending;
          return problem('STORAGE_ERROR', 500);
        },
        { once: true },
      ),
      http.get('*/api/v1/wiki/recent', () => HttpResponse.json({ items: [], nextCursor: null })),
    );
  } else {
    server.use(
      http.get(
        '*/api/v1/search',
        async () => {
          await pending;
          return problem('STORAGE_ERROR', 500);
        },
        { once: true },
      ),
    );
  }
  open(path);
  const list = await screen.findByRole('region', { name: region, busy: true });
  finish();
  expect(await within(list).findByRole('alert')).toHaveTextContent(
    'The wiki storage is unavailable.',
  );
  await userEvent.click(within(list).getByRole('button', { name: 'Try again' }));
  expect(await within(list).findByText(empty, { exact: false })).toBeVisible();
});

it('loads a nested wiki path as one API parameter and renders the requested section anchor', async () => {
  const expectedPath = 'microscopy/basics.md';
  const read = vi.fn(({ params }: { params: Record<string, unknown> }) => {
    expect(params.path).toBe(expectedPath);
    return HttpResponse.json({ ...visualPage, path: expectedPath });
  });
  server.use(http.get('*/api/v1/wiki/pages/:path', read));
  const router = open(`/wiki/${expectedPath}#principle`);
  expect(await screen.findByRole('region', { name: 'Principle' })).toHaveAttribute(
    'id',
    'principle',
  );
  expect(router.state.matches.at(-1)?.params).toMatchObject({ _splat: expectedPath });
  expect(read).toHaveBeenCalled();
  expect(scrollIntoView).toHaveBeenCalled();
});

it('shows page and section labels, follows section anchors and omits deferred regions', async () => {
  const tree = vi.fn(({ request }: { request: Request }) => {
    // The page tree shows the whole wiki (D-255), not only the page's topic.
    expect(new URL(request.url).searchParams.get('topic')).toBeNull();
    return HttpResponse.json(treeOf([visualPageTopic]));
  });
  server.use(http.get('*/api/v1/wiki/tree', tree));
  const router = open(`/wiki/${visualPage.path}`);
  const nav = await screen.findByRole('navigation', { name: 'Pages and contents' });
  expect(
    await within(nav).findByRole('treeitem', {
      name: 'Confocal microscopy: Under re-check',
      current: 'page',
    }),
  ).toBeVisible();
  expect(tree).toHaveBeenCalled();
  const principle = within(nav).getByRole('link', { name: 'Principle: Under re-check' });
  expect(principle).toHaveAttribute('aria-current', 'location');
  expect(router.history.location.href).toBe(`/wiki/${visualPage.path}`);
  const overview = within(nav).getByRole('link', { name: 'Overview: Reviewed' });
  await userEvent.setup().click(overview);
  expect(overview).toHaveAttribute('aria-current', 'location');
  expect(principle).not.toHaveAttribute('aria-current');
  expect(router.history.location.href).toBe(`/wiki/${visualPage.path}#overview`);
  const article = screen.getByRole('article', { name: visualPage.title });
  expect(within(article).getByText('1 section under re-check')).toBeVisible();
  expect(within(article).getByRole('img', { name: /5 sections/ })).toBeVisible();
  const note = within(article).getByRole('note');
  expect(note).toHaveTextContent(visualPage.sections[1]?.warn?.reason ?? 'missing reason');
  expect(within(note).getByRole('link', { name: 'See the proposed fix' })).toHaveAttribute(
    'href',
    '/work/proposals/confocal-pinhole-wording',
  );
  expect(within(article).getByRole('link', { name: 'History' })).toHaveAttribute(
    'href',
    `/wiki/${visualPage.path}/history`,
  );
  // Phase 4: roles ≥ contributor get *Suggest an edit* for the selected section.
  expect(within(article).getByRole('link', { name: 'Suggest an edit' })).toHaveAttribute(
    'href',
    `/wiki/${visualPage.path}/edit?section=overview`,
  );
  // P6-05: *Ask a question* carries the selected section (D-119).
  expect(within(article).getByRole('link', { name: 'Ask a question' })).toHaveAttribute(
    'href',
    `/ask?path=${visualPage.path}&section=overview`,
  );
  // Phase 9 (F-03): Follow, the *This section:* row, page feedback and the rail.
  expect(await within(article).findByRole('button', { name: 'Following' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(within(article).getByRole('group', { name: 'This section: Overview' })).toBeVisible();
  expect(within(article).queryByText('Did this page help with your work?')).not.toBeInTheDocument();
  expect(within(article).queryByText('Changed outside review')).not.toBeInTheDocument();
  const rail = screen.getByRole('complementary', { name: 'About this page' });
  expect(
    within(rail).getByRole('heading', { name: 'Why “Overview” has this label' }),
  ).toBeVisible();
  expect(await within(rail).findByText('Approved by the reviewer agent')).toBeVisible();
});

it.each(['click', 'Enter', 'Space'] as const)(
  'selects a section with the heading TrustBadge by %s and shows it in the Why rail',
  async (input) => {
    const url = `/wiki/${visualPage.path}?section=overview`;
    const router = open(`${url}#overview`);
    const article = await screen.findByRole('article', { name: visualPage.title });
    const nav = screen.getByRole('navigation', { name: 'Pages and contents' });
    const overview = within(nav).getByRole('link', { name: 'Overview: Reviewed' });
    expect(overview).toHaveAttribute('aria-current', 'location');
    const region = within(article).getByRole('region', { name: 'Resolution' });
    const badge = within(region).getByRole('button', {
      name: /^Resolution: Confirmed by/u,
    });
    const user = userEvent.setup();
    if (input === 'click') {
      await user.click(badge);
    } else {
      badge.focus();
      await user.keyboard(input === 'Enter' ? '{Enter}' : ' ');
    }
    expect(router.history.location.href).toBe(`${url}#resolution`);
    expect(badge).toHaveFocus();
    expect(region).toHaveClass('bg-subtle-section');
    expect(overview).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: /^Resolution:/u })).toHaveAttribute(
      'aria-current',
      'location',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const rail = screen.getByRole('complementary', { name: 'About this page' });
    expect(
      within(rail).getByRole('heading', { name: 'Why “Resolution” has this label' }),
    ).toBeVisible();
  },
);

it('opens nested History, loads cursor pages and retries without dropping existing versions', async () => {
  const path = 'microscopy/Guide 文.md';
  const pageUrl = '/wiki/microscopy/Guide%20%E6%96%87.md';
  const cursor = 'test+opaque/=cursor';
  const [first] = visualHistory.items;
  if (!first) throw new Error('Missing history fixture');
  const older = { ...first, versionLabel: '20261122-1' };
  let attempts = 0;
  const read = vi.fn(
    ({ params, request }: { params: Record<string, unknown>; request: Request }) => {
      expect(params.path).toBe(path);
      const value = new URL(request.url).searchParams.get('cursor');
      if (value == null) return HttpResponse.json({ ...visualHistory, nextCursor: cursor });
      expect(value).toBe(cursor);
      if (++attempts === 1) return problem('STORAGE_ERROR', 500);
      return HttpResponse.json({ items: [older], nextCursor: null });
    },
  );
  server.use(
    http.get('*/api/v1/wiki/pages/:path', ({ params }) => {
      expect(params.path).toBe(path);
      return HttpResponse.json({ ...visualPage, path });
    }),
    http.get('*/api/v1/wiki/pages/:path/history', read),
  );
  const router = open(pageUrl);
  const user = userEvent.setup();
  const historyLink = await screen.findByRole('link', { name: 'History' });
  expect(historyLink).toHaveAttribute('href', `${pageUrl}/history`);
  await user.click(historyLink);
  expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeVisible();
  expect(router.state.matches.at(-1)?.params).toMatchObject({ _splat: path });
  const table = await screen.findByRole('table', { name: 'Versions' });
  expect(within(table).getByText(visualPage.versionLabel)).toHaveClass('font-mono');
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The wiki storage is unavailable.');
  expect(within(table).getByText(visualPage.versionLabel)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await within(table).findByText(older.versionLabel)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  expect(read).toHaveBeenCalledTimes(3);
  await user.click(
    within(screen.getByRole('article', { name: 'History' })).getByRole('link', {
      name: visualPage.title,
    }),
  );
  expect(await screen.findByRole('heading', { level: 1, name: visualPage.title })).toBeVisible();
});

it('shows the whole wiki as a tree: expand and collapse, keyboard navigation and filter', async () => {
  const [sibling] = visualPageTopic.pages;
  if (!sibling) throw new Error('Missing sibling fixture');
  const other = {
    id: 'lab-notes',
    name: 'Lab notes',
    pageCount: 2,
    pages: [
      { ...sibling, path: 'lab-notes/setup/zeiss.md', title: 'Zeiss setup' },
      { ...sibling, path: 'lab-notes/rota.md', title: 'Rota' },
    ],
  };
  server.use(
    http.get('*/api/v1/wiki/tree', () => HttpResponse.json(treeOf([visualPageTopic, other]))),
  );
  open(`/wiki/${visualPage.path}`);
  const tree = await screen.findByRole('tree', { name: 'Wiki pages' });
  const user = userEvent.setup();
  const current = within(tree).getByRole('treeitem', { current: 'page' });
  expect(current).toHaveAttribute('tabindex', '0');
  // Stored folders (D-259): root files sit at the top level, folders keep their stored names.
  expect(current).toHaveAttribute('aria-level', '1');
  expect(current).toHaveAttribute('title', visualPage.path);
  const lab = within(tree).getByRole('treeitem', { name: 'lab-notes, 2 pages' });
  expect(lab).toHaveAttribute('aria-expanded', 'false');
  expect(within(tree).queryByRole('treeitem', { name: /^Rota:/u })).not.toBeInTheDocument();
  // Click expands; folders come before files, with counts.
  await user.click(lab);
  expect(lab).toHaveAttribute('aria-expanded', 'true');
  expect(within(tree).getByRole('treeitem', { name: 'setup, 1 page' })).toHaveAttribute(
    'aria-level',
    '2',
  );
  expect(within(tree).getByRole('treeitem', { name: /^Rota:/u })).toHaveAttribute(
    'href',
    '/wiki/lab-notes/rota.md',
  );
  // Keyboard: Left collapses, Right expands, Right again enters; Left on a child goes up.
  lab.focus();
  await user.keyboard('{ArrowLeft}');
  expect(lab).toHaveAttribute('aria-expanded', 'false');
  await user.keyboard('{ArrowRight}');
  expect(lab).toHaveAttribute('aria-expanded', 'true');
  await user.keyboard('{ArrowRight}');
  expect(within(tree).getByRole('treeitem', { name: 'setup, 1 page' })).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(lab).toHaveFocus();
  expect(lab).toHaveAttribute('aria-expanded', 'true');
  // Files are ordered by their stored name; End reaches the last one.
  await user.keyboard('{End}');
  expect(document.activeElement).toHaveAttribute(
    'title',
    [...visualPageTopic.pages.map(({ path }) => path)].sort().at(-1),
  );
  await user.keyboard('{Home}{ArrowDown}');
  expect(document.activeElement).toHaveAttribute('aria-level', '2');
  // Filter opens every branch with a match and says how many pages match.
  const filter = screen.getByRole('searchbox', { name: 'Filter pages' });
  await user.type(filter, 'zeiss');
  expect(screen.getByRole('status')).toHaveTextContent('1 page matches');
  expect(
    within(tree)
      .getAllByRole('treeitem')
      .map((item) => item.getAttribute('aria-label')),
  ).toEqual(['lab-notes, 1 page', 'setup, 1 page', expect.stringMatching(/^Zeiss setup:/u)]);
  await user.keyboard('{ArrowDown}');
  expect(within(tree).getByRole('treeitem', { name: 'lab-notes, 1 page' })).toHaveFocus();
  filter.focus();
  await user.clear(filter);
  await user.type(filter, 'nothing like this');
  expect(screen.getByRole('status')).toHaveTextContent('No pages match “nothing like this”.');
  expect(screen.queryByRole('tree')).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(filter).toHaveValue('');
  expect(await screen.findByRole('tree', { name: 'Wiki pages' })).toBeVisible();
});

it('keeps page content readable when the topic tree fails and can retry into an empty tree', async () => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get('*/api/v1/wiki/tree', async () => {
      await pending;
      return problem('STORAGE_ERROR', 500);
    }),
  );
  open(`/wiki/${visualPage.path}`);
  const nav = await screen.findByRole('navigation', { name: 'Pages and contents' });
  expect(within(nav).getByRole('region', { name: 'Wiki pages' })).toHaveAttribute(
    'aria-busy',
    'true',
  );
  release();
  expect(await within(nav).findByRole('alert')).toHaveTextContent(
    'The wiki storage is unavailable.',
  );
  expect(screen.getByRole('article', { name: visualPage.title })).toBeVisible();
  server.use(http.get('*/api/v1/wiki/tree', () => HttpResponse.json(treeOf([]))));
  await userEvent.setup().click(within(nav).getByRole('button', { name: 'Try again' }));
  expect(await within(nav).findByText('No pages yet.')).toBeVisible();
  expect(within(nav).getByRole('link', { name: 'Principle: Under re-check' })).toBeVisible();
});

it('shows an approved loading card then a neutral empty state for History', async () => {
  let finish = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.use(
    http.get('*/api/v1/wiki/pages/:path/history', async () => {
      await pending;
      return HttpResponse.json({ items: [], nextCursor: null });
    }),
  );
  open(`/wiki/${visualPage.path}/history`);
  expect(await screen.findByRole('region', { name: 'Versions' })).toHaveAttribute(
    'aria-busy',
    'true',
  );
  finish();
  expect(await screen.findByText('No versions yet.')).toBeVisible();
});

it('renders the approved loading, query-error and empty states', async () => {
  let finishLoading = () => {};
  const loading = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  server.use(
    http.get('*/api/v1/wiki/pages/:path', async () => {
      await loading;
      return problem('STORAGE_ERROR', 500);
    }),
  );
  open('/wiki/sample.md');
  expect(await screen.findByRole('region', { name: 'Wiki page' })).toHaveAttribute(
    'aria-busy',
    'true',
  );
  finishLoading();
  expect(await screen.findByRole('alert')).toHaveTextContent('The wiki storage is unavailable.');
  server.use(
    http.get('*/api/v1/wiki/pages/:path', () =>
      HttpResponse.json({ ...visualPage, markdown: '', sections: [] }),
    ),
  );
  await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('This page is empty.')).toBeVisible();
});

it('redirects on a protected page 401 and returns to its URL after sign-in', async () => {
  let signedIn = false;
  server.use(
    http.get('*/api/v1/auth/session', () =>
      HttpResponse.json(signedIn ? visualSession : { user: null, csrfToken: null }),
    ),
    http.get('*/api/v1/wiki/pages/:path', () =>
      signedIn ? HttpResponse.json(visualPage) : problem('UNAUTHENTICATED', 401),
    ),
    http.post('*/api/v1/auth/login', async ({ request }) => {
      expect(await request.json()).toEqual({ email: 'mn@example.test', password: 'sample' });
      signedIn = true;
      return HttpResponse.json(visualSession);
    }),
  );
  const target = '/wiki/confocal-microscopy.md?section=principle#principle';
  const router = open(target);
  const submit = await screen.findByRole('button', { name: 'Sign in' });
  expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  expect(router.history.location.href).toBe(`/login?${new URLSearchParams({ next: target })}`);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'mn@example.test');
  await user.type(screen.getByLabelText('Password'), 'sample');
  await user.click(submit);
  expect(await screen.findByRole('region', { name: 'Principle' })).toBeVisible();
  expect(router.history.location.href).toBe(target);
});

it.each([
  ['INVALID_CREDENTIALS', 401, 'The email or password is incorrect.'],
  ['ACCOUNT_DISABLED', 403, 'This account is disabled.'],
  ['VALIDATION_FAILED', 400, 'Check your input and try again.'],
  ['RATE_LIMITED', 429, 'Try again in 30 seconds.'],
])('keeps credentials only in the login form on %s', async (code, status, message) => {
  server.use(
    http.post('*/api/v1/auth/login', () => problem(code, status, { 'Retry-After': '30' })),
  );
  const path = '/login?next=%2Fsearch%3Fq%3Dobjective';
  const router = open(path);
  const user = userEvent.setup();
  const email = await screen.findByLabelText('Email');
  const password = screen.getByLabelText('Password');
  await user.type(email, 'reader@example.test');
  await user.type(password, 'sample');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(email).toHaveValue('reader@example.test');
  expect(password).toHaveValue('sample');
  expect(router.history.location.href).toBe(path);
  expect(JSON.stringify(sessionStorage)).not.toContain('sample');
});

it('opens the Graph from the top bar: topics, search and the most linked pages (D-256)', async () => {
  const router = open('/graph');
  const user = userEvent.setup();
  expect(await screen.findByRole('heading', { level: 1, name: 'Graph' })).toBeVisible();
  const nav = screen.getByRole('navigation', { name: 'Wiki' });
  const link = within(nav).getByRole('link', { name: 'Graph' });
  expect(link).toHaveAttribute('href', '/graph');
  expect(link).toHaveAttribute('aria-current', 'page');
  const canvas = await screen.findByRole('img', { name: /^Graph of \d+ pages · \d+ links\./u });
  expect(canvas).toHaveAttribute('tabindex', '0');
  const filters = screen.getByRole('complementary', { name: 'Graph filters' });
  const topic = within(filters).getByRole('checkbox', {
    name: new RegExp(`^${visualPageTopic.name}`, 'u'),
  });
  expect(topic).toBeChecked();
  const pageLink = () =>
    within(within(filters).getByRole('region', { name: 'Most linked pages' })).queryByRole('link', {
      name: new RegExp(`^${visualPage.title}`, 'u'),
    });
  expect(pageLink()).toHaveAttribute('href', `/wiki/${visualPage.path}`);
  // Hiding the page's topic removes its pages.
  await user.click(topic);
  expect(pageLink()).toBeNull();
  await user.click(topic);
  await user.type(screen.getByRole('searchbox', { name: 'Search the graph' }), 'zzz-no-match');
  expect(within(filters).getByRole('region', { name: 'Matching pages' })).toHaveTextContent(
    'No pages match this search.',
  );
  await user.clear(screen.getByRole('searchbox', { name: 'Search the graph' }));
  await user.click(pageLink() as HTMLElement);
  expect(router.state.location.pathname).toBe(`/wiki/${visualPage.path}`);
  // The Page rail links back to the Graph focused on the page; zoom controls are buttons.
  await user.click(await screen.findByRole('link', { name: 'Open in the full graph' }));
  expect(router.state.location.search).toEqual({ focus: visualPage.path });
  expect(await screen.findByRole('button', { name: 'Zoom in' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Fit' })).toBeVisible();
});

it('shows the wiki tree beside the Graph: tree and graph share the selection (D-257)', async () => {
  open(`/graph?focus=${encodeURIComponent(visualPage.path)}`);
  const user = userEvent.setup();
  const tree = await screen.findByRole('tree', { name: 'Wiki pages' });
  // `?focus=` selects the page in the tree (its branch open) and in the Selected card.
  const pageRow = within(tree).getByRole('treeitem', { selected: true });
  expect(pageRow).toHaveAccessibleName(new RegExp(`^${visualPage.title}`, 'u'));
  expect(within(pageRow).queryByRole('link')).toBeNull();
  const selectedCard = () => screen.queryByRole('region', { name: 'Selected' });
  expect(
    within(selectedCard() as HTMLElement).getByRole('link', { name: 'Open page' }),
  ).toHaveAttribute('href', `/wiki/${visualPage.path}`);
  const filters = screen.getByRole('complementary', { name: 'Graph filters' });
  expect(within(filters).getByRole('region', { name: 'Most linked pages' })).toBeVisible();

  // Selecting a folder marks the pages stored below it: the list shows only them.
  const folder = visualTree.root.folders[0];
  if (!folder) throw new Error('Missing folder fixture');
  const topicRow = within(tree).getByRole('treeitem', {
    name: new RegExp(`^${folder.name}, `, 'u'),
  });
  await user.click(topicRow);
  expect(topicRow).toHaveAttribute('aria-selected', 'true');
  expect(pageRow).toHaveAttribute('aria-selected', 'false');
  const branch = within(filters).getByRole('region', { name: `Pages in ${folder.name}` });
  expect(within(branch).getAllByRole('link')).toHaveLength(Math.min(30, folder.pageCount));
  expect(selectedCard()).toHaveTextContent(`${String(folder.pageCount)} pages marked`);

  // Keyboard: Enter on a page row selects it.
  await user.click(topicRow);
  await user.click(topicRow);
  const row = within(tree).getByRole('treeitem', {
    name: new RegExp(`^${visualPage.title}`, 'u'),
  });
  row.focus();
  await user.keyboard('{Enter}');
  expect(row).toHaveAttribute('aria-selected', 'true');

  await user.click(screen.getByRole('button', { name: 'Clear selection' }));
  expect(selectedCard()).toBeNull();
  expect(within(tree).queryByRole('treeitem', { selected: true })).toBeNull();
});

it('shows the local graph in the Page rail with depth 1 or 2 and the page’s direct links', async () => {
  const graph = vi.fn(({ request }: { request: Request }) => {
    return HttpResponse.json(visualGraph(new URL(request.url).searchParams));
  });
  server.use(http.get('*/api/v1/wiki/graph', graph));
  open(`/wiki/${visualPage.path}`);
  const rail = await screen.findByRole('complementary', { name: 'About this page' });
  const card = await within(rail).findByRole('region', { name: 'Linked pages' });
  expect(
    await within(card).findByRole('img', { name: /^Pages within 1 link of this page:/u }),
  ).toBeVisible();
  const [sibling] = visualPageTopic.pages.filter(({ path }) => path !== visualPage.path);
  expect(within(card).getByRole('link', { name: sibling?.title ?? '' })).toHaveAttribute(
    'href',
    `/wiki/${sibling?.path ?? ''}`,
  );
  expect(within(card).getByText(/^links to \d+ pages · linked from \d+$/u)).toBeVisible();
  const lastUrl = () => new URL(graph.mock.calls.at(-1)?.[0].request.url ?? 'http://x');
  expect(lastUrl().searchParams.get('path')).toBe(visualPage.path);
  expect(lastUrl().searchParams.get('depth')).toBe('1');
  const group = within(card).getByRole('group', { name: 'Link depth' });
  await userEvent.setup().click(within(group).getByRole('button', { name: '2 steps' }));
  expect(within(group).getByRole('button', { name: '2 steps' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(
    await within(card).findByRole('img', { name: /^Pages within 2 links of this page:/u }),
  ).toBeVisible();
  expect(lastUrl().searchParams.get('depth')).toBe('2');
  expect(within(card).getByRole('link', { name: 'Open in the full graph' })).toHaveAttribute(
    'href',
    `/graph?focus=${encodeURIComponent(visualPage.path)}`,
  );
});
