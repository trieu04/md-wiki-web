import { describe, expect, it } from 'vitest';
import { buildFolderTree } from '@md-wiki/domain';
import { buildPageTree } from '../src/features/navigation/model';
import {
  DEFAULT_GRAPH_SETTINGS,
  GRAPH_SLIDERS,
  MAX_RADIUS,
  MIN_RADIUS,
  TOPIC_COLOURS,
  approach,
  arrowHead,
  drawnSummary,
  filterGraph,
  ghostTitle,
  graphForces,
  fitView,
  graphHref,
  graphModel,
  graphSelection,
  graphSummary,
  hubDegree,
  labelOpacity,
  localLinks,
  neighbourhood,
  nodeAt,
  nodeDetails,
  nodeRadius,
  pan,
  parseGraphSettings,
  rankedPages,
  showLabel,
  toWorld,
  treeSelection,
  zoomAt,
  type GraphDto,
} from '../src/features/graph/model';

const topic = (id: string, name: string) => ({ id, name });
const node = (path: string, title: string, t = topic('a', 'Alpha'), extra = {}) => ({
  path,
  title,
  topic: t,
  linksIn: 0,
  linksOut: 0,
  unresolved: 0,
  ...extra,
});
const dto: GraphDto = {
  nodes: [
    node('a/one.md', 'One', topic('a', 'Alpha'), { linksOut: 2, linksIn: 1, unresolved: 1 }),
    node('a/two.md', 'Two', topic('a', 'Alpha'), { linksOut: 1, linksIn: 1 }),
    node('b/three.md', 'Three', topic('b', 'Beta'), { linksIn: 1 }),
    node('z/lone.md', 'Lone', topic('z', 'Aardvark')),
  ],
  edges: [
    { source: 'a/one.md', target: 'a/two.md' },
    { source: 'a/two.md', target: 'a/one.md' },
    { source: 'a/one.md', target: 'b/three.md' },
    // Defensive: self-links and edges to unknown nodes are not drawn.
    { source: 'a/one.md', target: 'a/one.md' },
    { source: 'a/one.md', target: 'gone.md' },
  ],
  unresolved: [],
};
const model = graphModel(dto);

describe('graphModel', () => {
  it('colours topics by name order from palette tokens and counts their pages', () => {
    expect(model.topics).toEqual([
      { id: 'z', name: 'Aardvark', colour: TOPIC_COLOURS[0], count: 1 },
      { id: 'a', name: 'Alpha', colour: TOPIC_COLOURS[1], count: 2 },
      { id: 'b', name: 'Beta', colour: TOPIC_COLOURS[2], count: 1 },
    ]);
    const many = graphModel({
      nodes: Array.from({ length: 8 }, (_, i) =>
        node(`t${String(i)}/p.md`, 'P', topic(`t${String(i)}`, `T${String(i)}`)),
      ),
      edges: [],
      unresolved: [],
    });
    expect(many.topics[6]?.colour).toBe(TOPIC_COLOURS[0]);
  });

  it('draws one line per page pair, marks mutual links and drops self or dangling edges', () => {
    expect(model.links).toEqual([
      { source: 'a/one.md', target: 'a/two.md', mutual: true },
      { source: 'a/one.md', target: 'b/three.md', mutual: false },
    ]);
  });

  it('sizes nodes by distinct linked pages, keeps API counts and builds hrefs', () => {
    const one = model.nodes[0];
    expect(one).toMatchObject({
      id: 'a/one.md',
      href: '/wiki/a/one.md',
      degree: 2,
      linksOut: 2,
      linksIn: 1,
      unresolved: 1,
      colour: TOPIC_COLOURS[1],
      radius: nodeRadius(2),
    });
    expect(model.nodes[3]?.radius).toBe(MIN_RADIUS);
    expect(nodeRadius(10_000)).toBe(MAX_RADIUS);
    expect(nodeRadius(-1)).toBe(MIN_RADIUS);
  });

  it('is empty for an empty wiki', () => {
    expect(graphModel({ nodes: [], edges: [], unresolved: [] })).toMatchObject({
      nodes: [],
      links: [],
      topics: [],
    });
  });
});

describe('highlight, filter and lists', () => {
  it('highlights a node and its neighbours', () => {
    expect(neighbourhood(model, 'b/three.md')).toEqual(new Set(['b/three.md', 'a/one.md']));
    expect(neighbourhood(model, 'z/lone.md')).toEqual(new Set(['z/lone.md']));
    expect(neighbourhood(model, null)).toBeNull();
  });

  it('removes hidden topics with their links and marks search matches', () => {
    const shown = filterGraph(model, { query: '', hiddenTopics: new Set(['b']) });
    expect(shown.nodes.map(({ id }) => id)).toEqual(['a/one.md', 'a/two.md', 'z/lone.md']);
    expect(shown.links).toHaveLength(1);
    expect(shown.matches).toBeNull();
    const found = filterGraph(model, { query: ' TW', hiddenTopics: new Set() });
    expect(found.matches).toEqual(new Set(['a/two.md']));
    expect(found.nodes).toHaveLength(4);
    expect(filterGraph(model, { query: 'b/', hiddenTopics: new Set() }).matches).toEqual(
      new Set(['b/three.md']),
    );
    expect(filterGraph(model, { query: 'nothing', hiddenTopics: new Set() }).matches?.size).toBe(0);
  });

  it('ranks pages by links then title', () => {
    expect(rankedPages(model.nodes, null).map(({ title }) => title)).toEqual([
      'One',
      'Three',
      'Two',
      'Lone',
    ]);
    expect(rankedPages(model.nodes, new Set(['z/lone.md'])).map(({ title }) => title)).toEqual([
      'Lone',
    ]);
  });

  it('words summaries, details and links', () => {
    expect(graphSummary(1, 1)).toBe('1 page · 1 link');
    expect(graphSummary(0, 2)).toBe('0 pages · 2 links');
    expect(nodeDetails(model.nodes[0] ?? (null as never))).toBe(
      'Alpha · 2 outgoing · 1 incoming · 1 broken',
    );
    expect(nodeDetails(model.nodes[2] ?? (null as never))).toBe('Beta · 0 outgoing · 1 incoming');
    expect(graphHref()).toBe('/graph');
    expect(graphHref('a/Guide 文.md')).toBe('/graph?focus=a%2FGuide+%E6%96%87.md');
  });

  it('lists a page’s direct links both ways, without itself', () => {
    expect(localLinks(dto, 'a/one.md')).toEqual({
      outgoing: [
        { path: 'b/three.md', title: 'Three', href: '/wiki/b/three.md' },
        { path: 'a/two.md', title: 'Two', href: '/wiki/a/two.md' },
      ],
      incoming: [{ path: 'a/two.md', title: 'Two', href: '/wiki/a/two.md' }],
      summary: 'links to 2 pages · linked from 1',
      lone: false,
    });
    expect(localLinks(dto, 'z/lone.md')).toMatchObject({ lone: true });
  });
});

describe('camera', () => {
  const view = { x: 100, y: 50, k: 2 };

  it('converts screen to world and zooms around the pointer', () => {
    expect(toWorld(view, { x: 120, y: 70 })).toEqual({ x: 10, y: 10 });
    const zoomed = zoomAt(view, { x: 120, y: 70 }, 2);
    expect(zoomed.k).toBe(4);
    expect(toWorld(zoomed, { x: 120, y: 70 })).toEqual({ x: 10, y: 10 });
    expect(zoomAt(view, { x: 0, y: 0 }, 100).k).toBe(4);
    expect(zoomAt(view, { x: 0, y: 0 }, 0.0001).k).toBe(0.1);
    expect(pan(view, 5, -5)).toEqual({ x: 105, y: 45, k: 2 });
  });

  it('fits points into the box and centres a single or empty set', () => {
    const fit = fitView(
      [
        { x: -50, y: 0 },
        { x: 50, y: 0, radius: 0 },
        { x: 0, y: 20 },
      ],
      240,
      200,
      20,
    );
    expect(fit.k).toBe(2);
    expect(toWorld(fit, { x: 120, y: 100 })).toEqual({ x: 0, y: 10 });
    expect(fitView([], 200, 100)).toEqual({ x: 100, y: 50, k: 1 });
    expect(fitView([{ x: 5, y: 5 }], 200, 100).k).toBe(2);
  });

  it('hit-tests the topmost node with screen-pixel slack', () => {
    const nodes = [
      { id: 'under', x: 0, y: 0, radius: 5 },
      { id: 'over', x: 4, y: 0, radius: 5 },
    ];
    expect(nodeAt(nodes, { x: 2, y: 0 }, 1)?.id).toBe('over');
    expect(nodeAt(nodes, { x: -7, y: 0 }, 1)?.id).toBe('under');
    expect(nodeAt(nodes, { x: -9, y: 0 }, 1)).toBeNull();
    // Slack is in screen pixels: zoomed in 10×, 3px are 0.3 world units.
    expect(nodeAt(nodes, { x: -5.2, y: 0 }, 10)?.id).toBe('under');
    expect(nodeAt(nodes, { x: -5.5, y: 0 }, 10)).toBeNull();
    expect(nodeAt([], { x: 0, y: 0 }, 1)).toBeNull();
  });

  it('shows labels for emphasised pages, everyone when zoomed in, else hubs', () => {
    expect(showLabel({ degree: 0 }, 0.5, true, 3)).toBe(true);
    expect(showLabel({ degree: 0 }, 1.2, false, 3)).toBe(true);
    expect(showLabel({ degree: 5 }, 0.7, false, 3)).toBe(true);
    expect(showLabel({ degree: 5 }, 0.4, false, 3)).toBe(false);
    expect(showLabel({ degree: 2 }, 0.7, false, 3)).toBe(false);
    expect(hubDegree([])).toBe(0);
    expect(hubDegree([{ degree: 1 }, { degree: 2 }])).toBe(3);
    expect(hubDegree(Array.from({ length: 40 }, (_, i) => ({ degree: i })))).toBe(38);
  });
});

describe('tree ↔ graph selection (D-257)', () => {
  const model = graphModel(dto);

  it('marks only the selected branch, and the search narrows inside it', () => {
    const scope = new Set(['a/one.md', 'a/two.md', 'gone.md']);
    expect(filterGraph(model, { query: '', hiddenTopics: new Set(), scope }).matches).toEqual(
      new Set(['a/one.md', 'a/two.md']),
    );
    expect(filterGraph(model, { query: 'two', hiddenTopics: new Set(), scope }).matches).toEqual(
      new Set(['a/two.md']),
    );
    expect(
      filterGraph(model, { query: 'three', hiddenTopics: new Set(), scope }).matches?.size,
    ).toBe(0);
    // A hidden topic drops its pages from the marks too; an empty branch marks nothing.
    expect(
      filterGraph(model, { query: '', hiddenTopics: new Set(['a']), scope }).matches?.size,
    ).toBe(0);
    expect(
      filterGraph(model, { query: '', hiddenTopics: new Set(), scope: new Set() }).matches?.size,
    ).toBe(0);
    expect(
      filterGraph(model, { query: '', hiddenTopics: new Set(), scope: null }).matches,
    ).toBeNull();
  });

  it('frames a page with its neighbours, a branch with its drawn pages, else everything', () => {
    expect(graphSelection(model, model.nodes, null)).toEqual({
      focusId: null,
      scope: null,
      frame: null,
    });
    const page = graphSelection(model, model.nodes, { kind: 'page', path: 'a/one.md' });
    expect(page.focusId).toBe('a/one.md');
    expect(page.scope).toBeNull();
    expect(page.frame).toEqual(new Set(['a/one.md', 'a/two.md', 'b/three.md']));
    // A lone page frames itself; a hidden or unknown page frames everything.
    expect(graphSelection(model, model.nodes, { kind: 'page', path: 'z/lone.md' }).frame).toEqual(
      new Set(['z/lone.md']),
    );
    const visible = model.nodes.filter(({ topicId }) => topicId !== 'b');
    expect(graphSelection(model, visible, { kind: 'page', path: 'b/three.md' }).frame).toBeNull();
    expect(graphSelection(model, model.nodes, { kind: 'page', path: 'gone.md' }).frame).toBeNull();
    // Neighbours in a hidden topic are left out of the frame.
    expect(graphSelection(model, visible, { kind: 'page', path: 'a/one.md' }).frame).toEqual(
      new Set(['a/one.md', 'a/two.md']),
    );

    const branch = graphSelection(model, visible, {
      kind: 'branch',
      paths: ['a/one.md', 'b/three.md'],
    });
    expect(branch.focusId).toBeNull();
    expect(branch.scope).toEqual(new Set(['a/one.md', 'b/three.md']));
    expect(branch.frame).toEqual(new Set(['a/one.md']));
    expect(graphSelection(model, model.nodes, { kind: 'branch', paths: [] }).frame).toBeNull();
  });

  it('reads a tree row id as a selection, pages even before the tree loads', () => {
    const label = {
      label: 'reviewed' as const,
      spread: { checked: 0, reviewed: 1, not_reviewed: 0, recheck: 0, error: 0 },
    };
    const page = (path: string, title: string) => ({
      path,
      title,
      updatedAt: '2026-11-01T00:00:00Z',
      pageLabel: label,
    });
    const topics = buildPageTree({
      root: buildFolderTree([page('a/one.md', 'One'), page('a/sub/two.md', 'Two')]),
    });
    expect(treeSelection(topics, null)).toEqual({ selection: null, node: undefined });
    expect(treeSelection([], 'page:a/one.md').selection).toEqual({
      kind: 'page',
      path: 'a/one.md',
    });
    expect(treeSelection(topics, 'page:a/one.md').node?.name).toBe('One');
    expect(treeSelection(topics, 'folder:a').selection).toEqual({
      kind: 'branch',
      paths: ['a/sub/two.md', 'a/one.md'],
    });
    expect(treeSelection(topics, 'folder:a/sub').selection).toEqual({
      kind: 'branch',
      paths: ['a/sub/two.md'],
    });
    // A folder needs the tree; an unknown one selects nothing.
    expect(treeSelection([], 'folder:a').selection).toBeNull();
    expect(treeSelection(topics, 'folder:a/gone').selection).toBeNull();
  });
});

describe('unresolved links as ghost nodes (D-258)', () => {
  const withGhosts = graphModel({
    ...dto,
    unresolved: [
      { source: 'a/one.md', target: 'missing/page.md' },
      { source: 'a/two.md', target: 'missing/page.md' },
      { source: 'b/three.md', target: 'other.md' },
      // Defensive: a target that is a page, or a source that is not one, is not a ghost.
      { source: 'a/one.md', target: 'a/two.md' },
      { source: 'gone.md', target: 'x.md' },
    ],
  });
  const ghosts = withGhosts.nodes.filter(({ ghost }) => ghost);

  it('adds one ghost per target, linked from each page that names it', () => {
    expect(
      ghosts.map(({ id, title, degree, linksIn }) => ({ id, title, degree, linksIn })),
    ).toEqual([
      { id: 'missing/page.md', title: 'page', degree: 2, linksIn: 2 },
      { id: 'other.md', title: 'other', degree: 1, linksIn: 1 },
    ]);
    expect(withGhosts.links).toContainEqual({
      source: 'a/two.md',
      target: 'missing/page.md',
      mutual: false,
    });
    expect(withGhosts.topics).toEqual(model.topics);
    expect(neighbourhood(withGhosts, 'missing/page.md')).toEqual(
      new Set(['missing/page.md', 'a/one.md', 'a/two.md']),
    );
    expect(ghostTitle('a/b/Some Note.MD')).toBe('Some Note');
    expect(ghosts.map(nodeDetails)).toEqual([
      'Not created yet · linked from 2 pages',
      'Not created yet · linked from 1 page',
    ]);
  });

  it('hides ghosts by default, shows them on request and drops those whose pages are hidden', () => {
    const none = filterGraph(withGhosts, { query: '', hiddenTopics: new Set() });
    expect(none.nodes.some(({ ghost }) => ghost)).toBe(false);
    const all = filterGraph(withGhosts, {
      query: '',
      hiddenTopics: new Set(),
      showUnresolved: true,
    });
    expect(all.nodes.filter(({ ghost }) => ghost)).toHaveLength(2);
    const noBeta = filterGraph(withGhosts, {
      query: '',
      hiddenTopics: new Set(['b']),
      showUnresolved: true,
    });
    expect(noBeta.nodes.map(({ id }) => id)).not.toContain('other.md');
    expect(drawnSummary(all.nodes, all.links)).toBe('4 pages · 2 links · 2 not created');
    expect(rankedPages(all.nodes, null).some(({ ghost }) => ghost)).toBe(false);
  });

  it('hides orphans: pages without a drawn link, after the other filters', () => {
    const shown = filterGraph(model, { query: '', hiddenTopics: new Set(), showOrphans: false });
    expect(shown.nodes.map(({ id }) => id)).not.toContain('z/lone.md');
    expect(shown.nodes).toHaveLength(3);
    // Hiding Alpha leaves Beta's page without links: it becomes an orphan too.
    const onlyBeta = filterGraph(model, {
      query: '',
      hiddenTopics: new Set(['a']),
      showOrphans: false,
    });
    expect(onlyBeta.nodes).toEqual([]);
    expect(onlyBeta.links).toEqual([]);
  });
});

describe('display helpers', () => {
  it('fades labels in across 70–100 % of the threshold zoom (hubs at half of it)', () => {
    expect(labelOpacity({ degree: 0 }, 0.1, true, 3)).toBe(1);
    expect(labelOpacity({ degree: 0 }, 0.84, false, 3, 1.2)).toBe(0);
    expect(labelOpacity({ degree: 0 }, 1.02, false, 3, 1.2)).toBeCloseTo(0.5);
    expect(labelOpacity({ degree: 0 }, 2, false, 3, 1.2)).toBe(1);
    expect(labelOpacity({ degree: 5 }, 0.51, false, 3, 1.2)).toBeCloseTo(0.5);
    expect(labelOpacity({ degree: 5 }, 0.51, false, 0, 1.2)).toBe(0);
  });

  it('eases toward a target and snaps when close', () => {
    expect(approach(0, 1, 0.25)).toBe(0.25);
    expect(approach(0.995, 1)).toBe(1);
    expect(approach(1, 0.18)).toBeLessThan(1);
  });

  it('puts the arrow tip on the target rim, or none when the nodes overlap', () => {
    const head = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0, radius: 10 }, 6);
    expect(head?.tip).toEqual({ x: 90, y: 0 });
    expect(head?.left.x).toBeCloseTo(84);
    expect(Math.abs((head?.left.y ?? 0) - (head?.right.y ?? 0))).toBeCloseTo(6);
    expect(arrowHead({ x: 0, y: 0 }, { x: 12, y: 0, radius: 10 }, 6)).toBeNull();
  });
});

describe('graph settings', () => {
  it('falls back to the defaults for missing, invalid or unknown stored values', () => {
    expect(parseGraphSettings(null)).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(parseGraphSettings('not json')).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(parseGraphSettings('[1,2]')).toEqual(DEFAULT_GRAPH_SETTINGS);
    expect(
      parseGraphSettings(
        JSON.stringify({ arrows: true, showOrphans: 'no', nodeSize: 'big', extra: 1 }),
      ),
    ).toEqual({ ...DEFAULT_GRAPH_SETTINGS, arrows: true });
  });

  it('clamps numbers to the slider ranges', () => {
    const parsed = parseGraphSettings(JSON.stringify({ repelForce: 10_000, linkDistance: -5 }));
    expect(parsed.repelForce).toBe(GRAPH_SLIDERS.repelForce.max);
    expect(parsed.linkDistance).toBe(GRAPH_SLIDERS.linkDistance.min);
    for (const [key, { min, max }] of Object.entries(GRAPH_SLIDERS)) {
      const value = DEFAULT_GRAPH_SETTINGS[key as keyof typeof GRAPH_SLIDERS];
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
    }
  });

  it('keeps the original forces by default and softens them above 300 nodes', () => {
    expect(graphForces(DEFAULT_GRAPH_SETTINGS, 10)).toMatchObject({
      center: 0.05,
      repel: 90,
      link: 0.4,
      distance: 48,
    });
    const large = graphForces(DEFAULT_GRAPH_SETTINGS, 301);
    expect(large.repel).toBeCloseTo(40);
    expect(large.distance).toBeCloseTo(30);
    expect(large.repelDistance).toBe(260);
  });
});
