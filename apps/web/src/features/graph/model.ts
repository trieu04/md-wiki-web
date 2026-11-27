import type { components } from '@md-wiki/contracts';
import { wikiPageHref } from '../navigation/model';

export type GraphDto = components['schemas']['GraphDto'];

/**
 * Topic colours (D-256): existing palette tokens only, read from CSS custom properties when the
 * canvas draws. Assigned in topic-name order and repeated after six; the legend always names the
 * topic next to its swatch, so colour is never the only cue.
 */
export const TOPIC_COLOURS = [
  '--color-accent',
  '--color-ai',
  '--color-trust-checked',
  '--color-trust-reviewed-bar',
  '--color-trust-recheck',
  '--color-muted',
] as const;
export type TopicColour = (typeof TOPIC_COLOURS)[number];

export type GraphNodeView = {
  id: string;
  title: string;
  href: string;
  topicId: string;
  topicName: string;
  colour: TopicColour;
  /** Pages linked in either direction. */
  degree: number;
  linksIn: number;
  linksOut: number;
  unresolved: number;
  radius: number;
};
/** One drawn line per page pair; `mutual` when both pages link to each other. */
export type GraphLinkView = { source: string; target: string; mutual: boolean };
export type GraphTopicView = {
  id: string;
  name: string;
  colour: TopicColour;
  count: number;
};
export type GraphModel = {
  nodes: GraphNodeView[];
  links: GraphLinkView[];
  topics: GraphTopicView[];
  adjacency: ReadonlyMap<string, ReadonlySet<string>>;
};

export const MIN_RADIUS = 4;
export const MAX_RADIUS = 16;

/** Node size grows with the square root of the link count, capped. */
export function nodeRadius(degree: number) {
  return Math.min(MAX_RADIUS, MIN_RADIUS + 2 * Math.sqrt(Math.max(0, degree)));
}

export function graphModel(dto: GraphDto): GraphModel {
  const topicNames = new Map<string, string>();
  const topicCounts = new Map<string, number>();
  for (const { topic } of dto.nodes) {
    topicNames.set(topic.id, topic.name);
    topicCounts.set(topic.id, (topicCounts.get(topic.id) ?? 0) + 1);
  }
  const topics = [...topicNames]
    .sort(([a, an], [b, bn]) => an.localeCompare(bn, 'en') || (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, name], index) => ({
      id,
      name,
      colour: TOPIC_COLOURS[index % TOPIC_COLOURS.length] ?? TOPIC_COLOURS[0],
      count: topicCounts.get(id) ?? 0,
    }));
  const colours = new Map(topics.map(({ id, colour }) => [id, colour]));
  const known = new Set(dto.nodes.map(({ path }) => path));
  const pairs = new Map<string, GraphLinkView>();
  const adjacency = new Map<string, Set<string>>();
  const adjacent = (a: string, b: string) => {
    const set = adjacency.get(a) ?? new Set<string>();
    set.add(b);
    adjacency.set(a, set);
  };
  for (const { source, target } of dto.edges) {
    if (source === target || !known.has(source) || !known.has(target)) continue;
    const key = source < target ? `${source}\0${target}` : `${target}\0${source}`;
    const existing = pairs.get(key);
    if (existing) {
      if (existing.source !== source) existing.mutual = true;
      continue;
    }
    pairs.set(key, { source, target, mutual: false });
    adjacent(source, target);
    adjacent(target, source);
  }
  const nodes = dto.nodes.map((node) => {
    const degree = adjacency.get(node.path)?.size ?? 0;
    return {
      id: node.path,
      title: node.title,
      href: wikiPageHref(node.path),
      topicId: node.topic.id,
      topicName: node.topic.name,
      colour: colours.get(node.topic.id) ?? TOPIC_COLOURS[0],
      degree,
      linksIn: node.linksIn,
      linksOut: node.linksOut,
      unresolved: node.unresolved,
      radius: nodeRadius(degree),
    };
  });
  return { nodes, links: [...pairs.values()], topics, adjacency };
}

/** The node and its direct neighbours (hover highlight). */
export function neighbourhood(model: Pick<GraphModel, 'adjacency'>, id: string | null) {
  if (!id) return null;
  return new Set([id, ...(model.adjacency.get(id) ?? [])]);
}

export type GraphFilter = { query: string; hiddenTopics: ReadonlySet<string> };

/**
 * Topic toggles remove pages (and their links) from the drawing; the search keeps every page
 * but marks matches (title or path, case-insensitive) so the rest can be dimmed.
 */
export function filterGraph(model: GraphModel, { query, hiddenTopics }: GraphFilter) {
  const nodes = model.nodes.filter(({ topicId }) => !hiddenTopics.has(topicId));
  const shown = new Set(nodes.map(({ id }) => id));
  const links = model.links.filter(({ source, target }) => shown.has(source) && shown.has(target));
  const needle = query.trim().toLocaleLowerCase('en');
  const matches = needle
    ? new Set(
        nodes
          .filter(
            ({ title, id }) =>
              title.toLocaleLowerCase('en').includes(needle) ||
              id.toLocaleLowerCase('en').includes(needle),
          )
          .map(({ id }) => id),
      )
    : null;
  return { nodes, links, matches };
}

/** Pages for the list beside the graph: matches (or all), most linked first, then by title. */
export function rankedPages(nodes: readonly GraphNodeView[], matches: ReadonlySet<string> | null) {
  return nodes
    .filter(({ id }) => !matches || matches.has(id))
    .sort(
      (a, b) =>
        b.degree - a.degree || a.title.localeCompare(b.title, 'en') || (a.id < b.id ? -1 : 1),
    );
}

export function graphSummary(nodes: number, links: number) {
  return `${String(nodes)} ${nodes === 1 ? 'page' : 'pages'} · ${String(links)} ${links === 1 ? 'link' : 'links'}`;
}

export function nodeDetails(node: GraphNodeView) {
  const parts = [
    `${String(node.linksOut)} outgoing`,
    `${String(node.linksIn)} incoming`,
    ...(node.unresolved ? [`${String(node.unresolved)} broken`] : []),
  ];
  return `${node.topicName} · ${parts.join(' · ')}`;
}

export function graphHref(focus?: string) {
  return focus ? `/graph?${new URLSearchParams({ focus }).toString()}` : '/graph';
}

/* ---------- Camera (pan / zoom) ---------- */

export type Point = { x: number; y: number };
/** Screen = world × k + (x, y). */
export type View = { x: number; y: number; k: number };
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function toWorld(view: View, point: Point): Point {
  return { x: (point.x - view.x) / view.k, y: (point.y - view.y) / view.k };
}

/** Zooms by `factor` keeping the world point under `point` (screen) fixed. */
export function zoomAt(view: View, point: Point, factor: number): View {
  const k = clamp(view.k * factor, MIN_ZOOM, MAX_ZOOM);
  const world = toWorld(view, point);
  return { k, x: point.x - world.x * k, y: point.y - world.y * k };
}

export function pan(view: View, dx: number, dy: number): View {
  return { ...view, x: view.x + dx, y: view.y + dy };
}

/** A view that fits every point (with its radius) into `width` × `height` with `padding`. */
export function fitView(
  points: readonly (Point & { radius?: number })[],
  width: number,
  height: number,
  padding = 24,
): View {
  if (!points.length || width <= 0 || height <= 0) return { x: width / 2, y: height / 2, k: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { x, y, radius = 0 } of points) {
    minX = Math.min(minX, x - radius);
    minY = Math.min(minY, y - radius);
    maxX = Math.max(maxX, x + radius);
    maxY = Math.max(maxY, y + radius);
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const k = clamp(
    Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY, 2),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { k, x: width / 2 - cx * k, y: height / 2 - cy * k };
}

/** The topmost node (last drawn) under a world point, with a few screen pixels of slack. */
export function nodeAt<T extends Point & { radius: number }>(
  nodes: readonly T[],
  world: Point,
  k: number,
  slack = 3,
): T | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (!node) continue;
    const reach = node.radius + slack / k;
    const dx = node.x - world.x;
    const dy = node.y - world.y;
    if (dx * dx + dy * dy <= reach * reach) return node;
  }
  return null;
}

/** Labels: always for emphasised pages, for everyone once zoomed in, else for the hubs. */
export function showLabel(
  node: Pick<GraphNodeView, 'degree'>,
  k: number,
  emphasised: boolean,
  hubDegree: number,
) {
  return emphasised || k >= 1.2 || (k >= 0.6 && hubDegree > 0 && node.degree >= hubDegree);
}

/** Degree from which a node counts as a hub (top ~5 %, at least 3 links). */
export function hubDegree(nodes: readonly Pick<GraphNodeView, 'degree'>[]) {
  if (!nodes.length) return 0;
  const sorted = nodes.map(({ degree }) => degree).sort((a, b) => b - a);
  const cut = sorted[Math.max(0, Math.ceil(sorted.length * 0.05) - 1)] ?? 0;
  return Math.max(3, cut);
}

/** The page's direct links for the Page rail list: outgoing and incoming, by title. */
export function localLinks(dto: GraphDto, center: string) {
  const byPath = new Map(dto.nodes.map((node) => [node.path, node]));
  const pick = (paths: Iterable<string>) =>
    [...new Set(paths)]
      .flatMap((path) => {
        const node = byPath.get(path);
        return node && path !== center
          ? [{ path, title: node.title, href: wikiPageHref(path) }]
          : [];
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'en') || (a.path < b.path ? -1 : 1));
  const outgoing = pick(
    dto.edges.filter(({ source }) => source === center).map(({ target }) => target),
  );
  const incoming = pick(
    dto.edges.filter(({ target }) => target === center).map(({ source }) => source),
  );
  const parts = [
    `links to ${String(outgoing.length)} ${outgoing.length === 1 ? 'page' : 'pages'}`,
    `linked from ${String(incoming.length)}`,
  ];
  return {
    outgoing,
    incoming,
    summary: parts.join(' · '),
    lone: !outgoing.length && !incoming.length,
  };
}
