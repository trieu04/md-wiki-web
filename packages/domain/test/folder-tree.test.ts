import { describe, expect, it } from 'vitest';
import { buildFolderTree, type FolderNode } from '../src/folder-tree.js';

const shape = (folder: FolderNode<{ path: string }>): unknown => ({
  [`${folder.name || '/'} (${String(folder.pageCount)})`]: [
    ...folder.folders.map(shape),
    ...folder.pages.map(({ path }) => path),
  ],
});

describe('buildFolderTree (D-259)', () => {
  it('mirrors the stored folders: root files at the root, folders before files, by name', () => {
    const tree = buildFolderTree([
      { path: 'readme.md' },
      { path: 'microscopy/setup/zeiss-lsm.md' },
      { path: 'microscopy/basics.md' },
      { path: 'microscopy/setup/deep/old_notes.md' },
      { path: 'lab-notes/2026/obs.md' },
      { path: 'Lab-notes/upper.md' },
      { path: 'index.md' },
    ]);
    expect(shape(tree)).toEqual({
      '/ (7)': [
        {
          'lab-notes (1)': [{ '2026 (1)': ['lab-notes/2026/obs.md'] }],
        },
        { 'Lab-notes (1)': ['Lab-notes/upper.md'] },
        {
          'microscopy (3)': [
            {
              'setup (2)': [
                { 'deep (1)': ['microscopy/setup/deep/old_notes.md'] },
                'microscopy/setup/zeiss-lsm.md',
              ],
            },
            'microscopy/basics.md',
          ],
        },
        'index.md',
        'readme.md',
      ],
    });
    expect(tree.folders[2]?.folders[0]?.path).toBe('microscopy/setup');
    expect(tree.path).toBe('');
  });

  it('keeps folder names as stored and orders numbers naturally', () => {
    const tree = buildFolderTree([
      { path: 'notes/step-10.md' },
      { path: 'notes/step-2.md' },
      { path: 'sample_prep/a.md' },
    ]);
    expect(tree.folders.map(({ name }) => name)).toEqual(['notes', 'sample_prep']);
    expect(tree.folders[0]?.pages.map(({ path }) => path)).toEqual([
      'notes/step-2.md',
      'notes/step-10.md',
    ]);
  });

  it('handles an empty wiki, duplicates and carries the page objects through', () => {
    expect(buildFolderTree([])).toEqual({
      name: '',
      path: '',
      pageCount: 0,
      folders: [],
      pages: [],
    });
    const first = { path: 'a/x.md', title: 'First' };
    const tree = buildFolderTree([first, { path: 'a/x.md', title: 'Second' }]);
    expect(tree.pageCount).toBe(1);
    expect(tree.folders[0]?.pages).toEqual([first]);
  });
});
