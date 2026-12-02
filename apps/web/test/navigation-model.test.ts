import { buildFolderTree } from '@md-wiki/domain';
import { describe, expect, it } from 'vitest';
import {
  browseHref,
  buildPageTree,
  filterPageTree,
  findPageTreeNode,
  pageTreeAncestorIds,
  pageTreeAncestors,
  pageTreeContainerIds,
  pageTreePageId,
  pageTreePaths,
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

describe('wiki page tree (stored folders, D-259)', () => {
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
    root: buildFolderTree([
      page('microscopy/basics.md', 'Basics'),
      page('microscopy/setup/zeiss-lsm.md', 'Zeiss LSM', 'recheck'),
      page('microscopy/setup/deep/old_notes.md', 'Old notes'),
      page('microscopy/analysis/fiji.md', 'Fiji'),
      page('readme.md', 'Read me'),
    ]),
  };
  const nodes = buildPageTree(tree);
  const names = (list: readonly PageTreeNode[]): unknown[] =>
    list.map((node) =>
      node.kind === 'page'
        ? node.name
        : { [`${node.name} (${String(node.pageCount)})`]: names(node.children) },
    );

  it('mirrors the stored folders: names as stored, folders first, root files at the top level', () => {
    expect(names(nodes)).toEqual([
      {
        'microscopy (4)': [
          { 'analysis (1)': ['Fiji'] },
          { 'setup (2)': [{ 'deep (1)': ['Old notes'] }, 'Zeiss LSM'] },
          'Basics',
        ],
      },
      'Read me',
    ]);
    expect(pageTreeContainerIds(nodes)).toEqual([
      'folder:microscopy',
      'folder:microscopy/analysis',
      'folder:microscopy/setup',
      'folder:microscopy/setup/deep',
    ]);
    expect(buildPageTree({ root: buildFolderTree([]) })).toEqual([]);
  });

  it('builds page links with trust labels and the stored file name', () => {
    const microscopy = nodes[0];
    const setup = microscopy?.kind === 'folder' ? microscopy.children[1] : undefined;
    const lsm = setup?.kind === 'folder' ? setup.children[1] : undefined;
    expect(lsm).toEqual({
      kind: 'page',
      id: 'page:microscopy/setup/zeiss-lsm.md',
      name: 'Zeiss LSM',
      path: 'microscopy/setup/zeiss-lsm.md',
      fileName: 'zeiss-lsm.md',
      href: '/wiki/microscopy/setup/zeiss-lsm.md',
      label: 'recheck',
      ariaLabel: 'Zeiss LSM: Under re-check',
    });
    expect(setup).toMatchObject({ kind: 'folder', name: 'setup', path: 'microscopy/setup' });
  });

  it('finds tree nodes, their pages and their ancestors for the graph selection (D-257)', () => {
    const setup = findPageTreeNode(nodes, 'folder:microscopy/setup');
    expect(setup?.name).toBe('setup');
    expect(setup && pageTreePaths(setup)).toEqual([
      'microscopy/setup/deep/old_notes.md',
      'microscopy/setup/zeiss-lsm.md',
    ]);
    const top = findPageTreeNode(nodes, 'folder:microscopy');
    expect(top && pageTreePaths(top)).toHaveLength(4);
    const fiji = findPageTreeNode(nodes, pageTreePageId('microscopy/analysis/fiji.md'));
    expect(fiji && pageTreePaths(fiji)).toEqual(['microscopy/analysis/fiji.md']);
    expect(findPageTreeNode(nodes, 'page:gone.md')).toBeUndefined();

    expect(pageTreeAncestorIds(nodes, 'page:microscopy/setup/deep/old_notes.md')).toEqual([
      'folder:microscopy',
      'folder:microscopy/setup',
      'folder:microscopy/setup/deep',
    ]);
    expect(pageTreeAncestorIds(nodes, 'folder:microscopy/setup')).toEqual(['folder:microscopy']);
    expect(pageTreeAncestorIds(nodes, 'page:readme.md')).toEqual([]);
    expect(pageTreeAncestorIds(nodes, 'page:gone.md')).toEqual([]);
  });

  it('filters by title or path, keeps ancestors, recounts, and keeps whole matching folders', () => {
    expect(names(filterPageTree(nodes, '  ZEISS '))).toEqual([
      { 'microscopy (1)': [{ 'setup (1)': ['Zeiss LSM'] }] },
    ]);
    expect(names(filterPageTree(nodes, 'readme.md'))).toEqual(['Read me']);
    expect(names(filterPageTree(nodes, 'setup'))).toEqual([
      { 'microscopy (2)': [{ 'setup (2)': [{ 'deep (1)': ['Old notes'] }, 'Zeiss LSM'] }] },
    ]);
    // A folder path matches too (`setup/deep`), keeping the folder whole.
    expect(names(filterPageTree(nodes, 'setup/deep'))).toEqual([
      { 'microscopy (1)': [{ 'setup (1)': [{ 'deep (1)': ['Old notes'] }] }] },
    ]);
    expect(filterPageTree(nodes, 'no such page')).toEqual([]);
    expect(filterPageTree(nodes, '   ')).toEqual(nodes);
  });

  it('finds the folders of the current page', () => {
    expect(pageTreeAncestors(nodes, 'microscopy/setup/deep/old_notes.md')).toEqual([
      'folder:microscopy',
      'folder:microscopy/setup',
      'folder:microscopy/setup/deep',
    ]);
    expect(pageTreeAncestors(nodes, 'microscopy/basics.md')).toEqual(['folder:microscopy']);
    expect(pageTreeAncestors(nodes, 'readme.md')).toEqual([]);
    expect(pageTreeAncestors(nodes, 'missing.md')).toEqual([]);
  });

  const rows = pageTreeRows(
    nodes,
    new Set(['folder:microscopy', 'folder:microscopy/setup']),
    'microscopy/setup/zeiss-lsm.md',
  );

  it('flattens only expanded folders with ARIA level, position and current page', () => {
    expect(
      rows.map(({ node, level, posInSet, setSize, expanded, current }) => [
        node.name,
        level,
        `${String(posInSet)}/${String(setSize)}`,
        expanded,
        current,
      ]),
    ).toEqual([
      ['microscopy', 1, '1/2', true, false],
      ['analysis', 2, '1/3', false, false],
      ['setup', 2, '2/3', true, false],
      ['deep', 3, '1/2', false, false],
      ['Zeiss LSM', 3, '2/2', undefined, true],
      ['Basics', 2, '3/3', undefined, false],
      ['Read me', 1, '2/2', undefined, false],
    ]);
  });

  it('maps keys to tree actions', () => {
    expect(pageTreeKey(rows, 'folder:microscopy', 'ArrowDown')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/analysis',
    });
    expect(pageTreeKey(rows, 'folder:microscopy', 'ArrowUp')).toBeNull();
    expect(pageTreeKey(rows, 'page:readme.md', 'ArrowDown')).toBeNull();
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'End')).toEqual({
      type: 'focus',
      id: 'page:readme.md',
    });
    expect(pageTreeKey(rows, 'page:readme.md', 'Home')).toEqual({
      type: 'focus',
      id: 'folder:microscopy',
    });
    // Right: expand a closed folder, enter an open one; nothing on a page.
    expect(pageTreeKey(rows, 'folder:microscopy/analysis', 'ArrowRight')).toEqual({
      type: 'expand',
      id: 'folder:microscopy/analysis',
    });
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'ArrowRight')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/setup/deep',
    });
    expect(pageTreeKey(rows, 'page:microscopy/basics.md', 'ArrowRight')).toBeNull();
    // Left: collapse an open folder, else go to the parent; nothing on a top-level page.
    expect(pageTreeKey(rows, 'folder:microscopy/setup', 'ArrowLeft')).toEqual({
      type: 'collapse',
      id: 'folder:microscopy/setup',
    });
    expect(pageTreeKey(rows, 'page:microscopy/setup/zeiss-lsm.md', 'ArrowLeft')).toEqual({
      type: 'focus',
      id: 'folder:microscopy/setup',
    });
    expect(pageTreeKey(rows, 'page:readme.md', 'ArrowLeft')).toBeNull();
    // Enter/Space toggle folders; Enter opens a page.
    expect(pageTreeKey(rows, 'folder:microscopy/analysis', ' ')).toEqual({
      type: 'expand',
      id: 'folder:microscopy/analysis',
    });
    expect(pageTreeKey(rows, 'folder:microscopy', 'Enter')).toEqual({
      type: 'collapse',
      id: 'folder:microscopy',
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
      id: 'folder:microscopy',
    });
    expect(pageTreeKey([], 'gone', 'ArrowDown')).toBeNull();
  });
});
