import { describe, expect, it } from 'vitest';
import {
  browseHref,
  buildPageTree,
  filterPageTree,
  pageTreeAncestors,
  pageTreeContainerIds,
  pageTreeKey,
  pageTreeRows,
  userInitials,
  wikiPageHref,
  type PageTreeNode,
} from '../src/features/navigation/model';

it.each([
  ['Mai Nguyen', 'MN'],
  ['m.nguyen', 'MN'],
  ['  Le Thu  ', 'LT'],
  [' Ada ', 'A'],
  ['Élodie 王', 'É王'],
  ['...', ''],
  [undefined, ''],
])('derives initials from %s', (name, expected) => {
  expect(userInitials(name)).toBe(expected);
});

it('keeps nested wiki paths and encodes path segments and section fragments', () => {
  expect(wikiPageHref('methods/Objective & lens.md', 'size #1')).toBe(
    '/wiki/methods/Objective%20%26%20lens.md#size%20%231',
  );
});

it('Browse opens the first page of the first topic that has pages, else keeps the default', () => {
  expect(browseHref(undefined)).toBeUndefined();
  expect(browseHref({ topics: [] })).toBeUndefined();
  expect(browseHref({ topics: [{ pages: [] }] })).toBeUndefined();
  expect(
    browseHref({
      topics: [
        { pages: [] },
        { pages: [{ path: 'stroke/abcd2_score.md' }, { path: 'stroke/x.md' }] },
      ],
    }),
  ).toBe('/wiki/stroke/abcd2_score.md');
});

describe('wiki page tree', () => {
  const label = (value: 'reviewed' | 'recheck' = 'reviewed') => ({
    label: value,
    spread: { checked: 0, reviewed: 1, not_reviewed: 0, recheck: 0, error: 0 },
  });
  const page = (path: string, title: string, value?: 'reviewed' | 'recheck') => ({
    path,
    title,
    updatedAt: '2026-11-01T00:00:00Z',
    pageLabel: label(value),
  });
  const tree = {
    topics: [
      {
        id: 'microscopy',
        name: 'Imaging',
        pageCount: 4,
        pages: [
          page('microscopy/basics.md', 'Basics'),
          page('microscopy/setup/zeiss-lsm.md', 'Zeiss LSM', 'recheck'),
          page('microscopy/setup/deep/old_notes.md', 'Old notes'),
          page('microscopy/analysis/fiji.md', 'Fiji'),
        ],
      },
      { id: 'general', name: 'General', pageCount: 1, pages: [page('readme.md', 'Read me')] },
      { id: 'empty', name: 'Empty', pageCount: 0, pages: [] },
    ],
  };
  const nodes = buildPageTree(tree);
  const names = (list: readonly PageTreeNode[]): unknown[] =>
    list.map((node) =>
      node.kind === 'page'
        ? node.name
        : { [`${node.name} (${String(node.pageCount)})`]: names(node.children) },
    );

  it('nests folders under topics, folders first by name, with page counts', () => {
    expect(names(nodes)).toEqual([
      {
        'Imaging (4)': [
          { 'Analysis (1)': ['Fiji'] },
          { 'Setup (2)': [{ 'Deep (1)': ['Old notes'] }, 'Zeiss LSM'] },
          'Basics',
        ],
      },
      { 'General (1)': ['Read me'] },
      { 'Empty (0)': [] },
    ]);
    const zeiss = pageTreeContainerIds(nodes);
    expect(zeiss).toEqual([
      'topic:microscopy',
      'folder:microscopy/analysis',
      'folder:microscopy/setup',
      'folder:microscopy/setup/deep',
      'topic:general',
      'topic:empty',
    ]);
  });

  it('builds page links with trust labels', () => {
    const imaging = nodes[0];
    const setup = imaging?.children[1];
    const lsm = setup?.kind === 'folder' ? setup.children[1] : undefined;
    expect(lsm).toEqual({
      kind: 'page',
      id: 'page:microscopy/setup/zeiss-lsm.md',
      name: 'Zeiss LSM',
      path: 'microscopy/setup/zeiss-lsm.md',
      href: '/wiki/microscopy/setup/zeiss-lsm.md',
      label: 'recheck',
      ariaLabel: 'Zeiss LSM: Under re-check',
    });
  });

  it('filters by title or path, keeps ancestors, recounts, and keeps whole matching folders', () => {
    expect(names(filterPageTree(nodes, '  ZEISS '))).toEqual([
      { 'Imaging (1)': [{ 'Setup (1)': ['Zeiss LSM'] }] },
    ]);
    expect(names(filterPageTree(nodes, 'readme.md'))).toEqual([{ 'General (1)': ['Read me'] }]);
    expect(names(filterPageTree(nodes, 'setup'))).toEqual([
      { 'Imaging (2)': [{ 'Setup (2)': [{ 'Deep (1)': ['Old notes'] }, 'Zeiss LSM'] }] },
    ]);
    expect(filterPageTree(nodes, 'no such page')).toEqual([]);
    expect(filterPageTree(nodes, '   ')).toEqual(nodes);
  });

  it('finds the containers of the current page', () => {
    expect(pageTreeAncestors(nodes, 'microscopy/setup/deep/old_notes.md')).toEqual([
      'topic:microscopy',
      'folder:microscopy/setup',
      'folder:microscopy/setup/deep',
    ]);
    expect(pageTreeAncestors(nodes, 'microscopy/basics.md')).toEqual(['topic:microscopy']);
    expect(pageTreeAncestors(nodes, 'missing.md')).toEqual([]);
  });

  const rows = pageTreeRows(
    nodes,
    new Set(['topic:microscopy', 'folder:microscopy/setup']),
    'microscopy/setup/zeiss-lsm.md',
  );

  it('flattens only expanded containers with ARIA level, position and current page', () => {
    expect(
      rows.map(({ node, level, posInSet, setSize, expanded, current }) => [
        node.name,
        level,
        `${String(posInSet)}/${String(setSize)}`,
        expanded,
        current,
      ]),
    ).toEqual([
      ['Imaging', 1, '1/3', true, false],
      ['Analysis', 2, '1/3', false, false],
      ['Setup', 2, '2/3', true, false],
      ['Deep', 3, '1/2', false, false],
      ['Zeiss LSM', 3, '2/2', undefined, true],
      ['Basics', 2, '3/3', undefined, false],
      ['General', 1, '2/3', false, false],
      ['Empty', 1, '3/3', false, false],
    ]);
  });

  it('maps keys to tree actions', () => {
    expect(pageTreeKey(rows, 'topic:microscopy', 'ArrowDown')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/analysis',
    });
    expect(pageTreeKey(rows, 'topic:microscopy', 'ArrowUp')).toBeNull();
    expect(pageTreeKey(rows, 'topic:empty', 'ArrowDown')).toBeNull();
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'End')).toEqual({
      type: 'focus',
      id: 'topic:empty',
    });
    expect(pageTreeKey(rows, 'topic:empty', 'Home')).toEqual({
      type: 'focus',
      id: 'topic:microscopy',
    });
    // Right: expand a closed container, enter an open one; nothing on a page or an empty topic.
    expect(pageTreeKey(rows, 'folder:microscopy/analysis', 'ArrowRight')).toEqual({
      type: 'expand',
      id: 'folder:microscopy/analysis',
    });
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'ArrowRight')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/setup/deep',
    });
    expect(pageTreeKey(rows, 'page:microscopy/basics.md', 'ArrowRight')).toBeNull();
    const emptyOpen = pageTreeRows(nodes, new Set(['topic:empty']), '');
    expect(pageTreeKey(emptyOpen, 'topic:empty', 'ArrowRight')).toBeNull();
    // Left: collapse an open container, else go to the parent.
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'ArrowLeft')).toEqual({
      type: 'collapse',
      id: 'folder:microscopy/setup',
    });
    expect(pageTreeKey(rows, 'page:microscopy/setup/zeiss-lsm.md', 'ArrowLeft')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/setup',
    });
    expect(pageTreeKey(rows, 'topic:general', 'ArrowLeft')).toBeNull();
    // Enter/Space toggle containers; Enter opens a page.
    expect(pageTreeKey(rows, 'topic:general', ' ')).toEqual({
      type: 'expand',
      id: 'topic:general',
    });
    expect(pageTreeKey(rows, 'topic:microscopy', 'Enter')).toEqual({
      type: 'collapse',
      id: 'topic:microscopy',
    });
    expect(pageTreeKey(rows, 'page:microscopy/basics.md', 'Enter')).toEqual({
      type: 'open',
      id: 'page:microscopy/basics.md',
    });
    expect(pageTreeKey(rows, 'page:microscopy/basics.md', ' ')).toBeNull();
    expect(pageTreeKey(rows, 'page:microscopy/basics.md', 'x')).toBeNull();
    // An unknown focus (e.g. after filtering) moves to the first row.
    expect(pageTreeKey(rows, 'gone', 'ArrowDown')).toEqual({
      type: 'focus',
      id: 'topic:microscopy',
    });
    expect(pageTreeKey([], 'gone', 'ArrowDown')).toBeNull();
  });
});
