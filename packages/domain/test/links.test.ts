import { describe, expect, it } from 'vitest';
import {
  buildLinkGraph,
  extractPageLinks,
  graphNeighbourhood,
  resolveLinkHref,
  resolveWikiLinkTarget,
  type GraphPageInput,
} from '../src/index.js';

const from = 'microscopy/basics.md';

describe('resolveLinkHref', () => {
  it.each([
    ['confocal.md', 'microscopy/confocal.md'],
    ['./confocal.md', 'microscopy/confocal.md'],
    ['../lab-notes/refs.md', 'lab-notes/refs.md'],
    ['sub/deep.md#part', 'microscopy/sub/deep.md'],
    ['confocal.md?view=1#x', 'microscopy/confocal.md'],
    ['/wiki/lab-notes/refs.md', 'lab-notes/refs.md'],
    ['/wiki/microscopy/Guide%20%E6%96%87.md', 'microscopy/Guide 文.md'],
    ['  confocal.md  ', 'microscopy/confocal.md'],
    ['a/../b.md', 'microscopy/b.md'],
  ])('resolves %s', (href, path) => {
    expect(resolveLinkHref(href, from)).toBe(path);
  });

  it.each([
    [''],
    ['#overview'],
    ['https://example.org/page.md'],
    ['mailto:someone@example.org'],
    ['//cdn.example.org/x.md'],
    ['/search?q=x'],
    ['/wiki/microscopy/basics.md/history'],
    ['../../outside.md'],
    ['image.png'],
    ['%E0%A4%A.md'],
    ['a\\b.md'],
    ['.md'],
  ])('rejects %j', (href) => {
    expect(resolveLinkHref(href, from)).toBeNull();
  });

  it('resolves against the wiki root for root-level pages', () => {
    expect(resolveLinkHref('other.md', 'empty.md')).toBe('other.md');
    expect(resolveLinkHref('../other.md', 'empty.md')).toBeNull();
  });
});

describe('resolveWikiLinkTarget', () => {
  it('appends .md, drops anchors and validates like the renderer', () => {
    expect(resolveWikiLinkTarget('lab-notes/refs')).toBe('lab-notes/refs.md');
    expect(resolveWikiLinkTarget('lab-notes/refs.md#a')).toBe('lab-notes/refs.md');
    expect(resolveWikiLinkTarget(' microscopy/basics ')).toBe('microscopy/basics.md');
    expect(resolveWikiLinkTarget('Bad Name')).toBeNull();
    expect(resolveWikiLinkTarget('../x')).toBeNull();
    expect(resolveWikiLinkTarget('a#b#c')).toBeNull();
    expect(resolveWikiLinkTarget('')).toBeNull();
    expect(resolveWikiLinkTarget('a\u0001b')).toBeNull();
  });
});

describe('extractPageLinks', () => {
  it('collects markdown, reference and wikilinks once each, in document order', () => {
    const markdown = [
      '# Title',
      '',
      'See [confocal](confocal.md) and [[lab-notes/refs|the refs]] and [again](./confocal.md#x).',
      '',
      'A [reference][ref] and [[lab-notes/refs]] again, [[microscopy/widefield#setup]].',
      '',
      '[ref]: ../lab-notes/setup.md',
      '[unused]: unused.md',
    ].join('\n');
    expect(extractPageLinks(markdown, from)).toEqual([
      'microscopy/confocal.md',
      'lab-notes/refs.md',
      'lab-notes/setup.md',
      'microscopy/widefield.md',
    ]);
  });

  it('ignores external links, anchors, images and code', () => {
    const markdown = [
      '[web](https://example.org) [anchor](#intro) ![img](figure.md)',
      '',
      '`[[inline/code]]` and `[x](code.md)`',
      '',
      '```',
      '[[fenced/code]] [y](fenced.md)',
      '```',
    ].join('\n');
    expect(extractPageLinks(markdown, from)).toEqual([]);
  });

  it('keeps self-links and links to missing pages (the graph decides)', () => {
    expect(extractPageLinks('[me](basics.md) [[nowhere/page]]', from)).toEqual([
      'microscopy/basics.md',
      'nowhere/page.md',
    ]);
  });

  it('handles empty input, CRLF, BOM, links in tables and headings', () => {
    expect(extractPageLinks('', from)).toEqual([]);
    const markdown = '﻿# [Head](head.md)\r\n\r\n| a |\r\n| - |\r\n| [[x/y]] |\r\n';
    expect(extractPageLinks(markdown, from)).toEqual(['microscopy/head.md', 'x/y.md']);
  });
});

const pages: GraphPageInput[] = [
  { path: 'a/one.md', title: 'One', topic: 'a' },
  { path: 'a/two.md', title: 'Two', topic: 'a' },
  { path: 'b/three.md', title: 'Three', topic: 'b' },
  { path: 'b/four.md', title: 'Four', topic: 'b' },
];

describe('buildLinkGraph', () => {
  const graph = buildLinkGraph(
    pages,
    new Map([
      ['a/one.md', ['a/two.md', 'a/two.md', 'a/one.md', 'gone/deleted.md', 'wiki-meta/hidden.md']],
      ['a/two.md', ['b/three.md']],
      ['b/three.md', ['a/one.md']],
      // A page that is not visible: its links never appear.
      ['wiki-meta/hidden.md', ['a/one.md']],
    ]),
  );

  it('drops self-links and duplicates and keeps cycles', () => {
    expect(graph.edges).toEqual([
      { source: 'a/one.md', target: 'a/two.md' },
      { source: 'a/two.md', target: 'b/three.md' },
      { source: 'b/three.md', target: 'a/one.md' },
    ]);
  });

  it('counts links per node; broken, deleted and hidden targets are only unresolved', () => {
    expect(graph.nodes).toEqual([
      { path: 'a/one.md', title: 'One', topic: 'a', linksOut: 1, linksIn: 1, unresolved: 2 },
      { path: 'a/two.md', title: 'Two', topic: 'a', linksOut: 1, linksIn: 1, unresolved: 0 },
      { path: 'b/four.md', title: 'Four', topic: 'b', linksOut: 0, linksIn: 0, unresolved: 0 },
      { path: 'b/three.md', title: 'Three', topic: 'b', linksOut: 1, linksIn: 1, unresolved: 0 },
    ]);
    expect(graph.nodes.map(({ path }) => path)).not.toContain('wiki-meta/hidden.md');
  });

  it('lists each unresolved link once, sorted, and never one from a page that is not visible', () => {
    expect(graph.unresolvedLinks).toEqual([
      { source: 'a/one.md', target: 'gone/deleted.md' },
      { source: 'a/one.md', target: 'wiki-meta/hidden.md' },
    ]);
  });

  it('keeps both directions of a mutual link and ignores duplicate page rows', () => {
    const mutual = buildLinkGraph(
      [...pages, pages[0] as GraphPageInput],
      new Map([
        ['a/one.md', ['a/two.md']],
        ['a/two.md', ['a/one.md']],
      ]),
    );
    expect(mutual.edges).toHaveLength(2);
    expect(mutual.nodes).toHaveLength(4);
  });

  it('is empty for no pages', () => {
    expect(buildLinkGraph([], new Map([['x.md', ['y.md']]]))).toEqual({
      nodes: [],
      edges: [],
      unresolvedLinks: [],
    });
  });
});

describe('graphNeighbourhood', () => {
  const chain = buildLinkGraph(
    pages,
    new Map([
      ['a/one.md', ['a/two.md']],
      ['b/three.md', ['a/two.md']],
      ['b/four.md', ['b/three.md']],
    ]),
  );
  const paths = (depth: number, center = 'a/one.md') =>
    graphNeighbourhood(chain, center, depth)?.nodes.map(({ path }) => path);

  it('follows links in both directions up to the depth', () => {
    expect(paths(0)).toEqual(['a/one.md']);
    expect(paths(1)).toEqual(['a/one.md', 'a/two.md']);
    expect(paths(2)).toEqual(['a/one.md', 'a/two.md', 'b/three.md']);
    expect(paths(3)).toEqual(['a/one.md', 'a/two.md', 'b/four.md', 'b/three.md']);
  });

  it('keeps only edges inside the neighbourhood and global counts', () => {
    const local = graphNeighbourhood(chain, 'a/two.md', 1);
    expect(local?.edges).toEqual([
      { source: 'a/one.md', target: 'a/two.md' },
      { source: 'b/three.md', target: 'a/two.md' },
    ]);
    expect(local?.nodes.find(({ path }) => path === 'b/three.md')?.linksIn).toBe(1);
  });

  it('keeps the unresolved links of the pages it reached only', () => {
    const broken = buildLinkGraph(
      pages,
      new Map([
        ['a/one.md', ['a/two.md', 'gone/one.md']],
        ['b/three.md', ['gone/three.md']],
      ]),
    );
    expect(graphNeighbourhood(broken, 'a/two.md', 1)?.unresolvedLinks).toEqual([
      { source: 'a/one.md', target: 'gone/one.md' },
    ]);
    expect(graphNeighbourhood(broken, 'b/three.md', 0)?.unresolvedLinks).toEqual([
      { source: 'b/three.md', target: 'gone/three.md' },
    ]);
  });

  it('terminates on cycles and returns null for an unknown centre', () => {
    const cycle = buildLinkGraph(
      pages.slice(0, 2),
      new Map([
        ['a/one.md', ['a/two.md']],
        ['a/two.md', ['a/one.md']],
      ]),
    );
    expect(graphNeighbourhood(cycle, 'a/one.md', 5)?.nodes).toHaveLength(2);
    expect(graphNeighbourhood(cycle, 'missing.md', 1)).toBeNull();
    expect(paths(1, 'b/four.md')).toEqual(['b/four.md', 'b/three.md']);
  });
});
