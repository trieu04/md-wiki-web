import { describe, expect, it } from 'vitest';
import {
  MAX_RADIUS,
  MIN_RADIUS,
  TOPIC_COLOURS,
  filterGraph,
  fitView,
  graphHref,
  graphModel,
  graphSummary,
  hubDegree,
  localLinks,
  neighbourhood,
  nodeAt,
  nodeDetails,
  nodeRadius,
  pan,
  rankedPages,
  showLabel,
  toWorld,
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
    expect(graphModel({ nodes: [], edges: [] })).toMatchObject({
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
