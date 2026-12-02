import type { components } from '@md-wiki/contracts';
import {
  findPageTreeNode,
  pageTreePaths,
  wikiPageHref,
  type PageTreeNode,
} from '../navigation/model';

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
  /** A link target that is not a page (D-258): drawn hollow, cannot be opened. */
  ghost: boolean;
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

/** Title of an unresolved target: its file name without `.md`. */
export function ghostTitle(path: string) {
  return (path.split('/').pop() ?? path).replace(/\.md$/i, '');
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
      ghost: false,
    };
  });
  // Unresolved targets (D-258) become ghost nodes linked from each page that names them.
  const ghostSources = new Map<string, Set<string>>();
  for (const { source, target } of dto.unresolved) {
    if (!known.has(source) || known.has(target)) continue;
    const sources = ghostSources.get(target) ?? new Set<string>();
    sources.add(source);
    ghostSources.set(target, sources);
  }
  const ghostLinks: GraphLinkView[] = [];
  const ghosts = [...ghostSources]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([target, sources]) => {
      for (const source of sources) {
        ghostLinks.push({ source, target, mutual: false });
        adjacent(source, target);
        adjacent(target, source);
      }
      return {
        id: target,
        title: ghostTitle(target),
        href: wikiPageHref(target),
        topicId: '',
        topicName: '',
        colour: '--color-muted' as const,
        degree: sources.size,
        linksIn: sources.size,
        linksOut: 0,
        unresolved: 0,
        radius: nodeRadius(sources.size),
        ghost: true,
      };
    });
  return {
    nodes: [...nodes, ...ghosts],
    links: [...pairs.values(), ...ghostLinks],
    topics,
    adjacency,
  };
}

/** The node and its direct neighbours (hover highlight). */
export function neighbourhood(model: Pick<GraphModel, 'adjacency'>, id: string | null) {
  if (!id) return null;
  return new Set([id, ...(model.adjacency.get(id) ?? [])]);
}

export type GraphFilter = {
  query: string;
  hiddenTopics: ReadonlySet<string>;
  /** Pages without any drawn link (default shown). */
  showOrphans?: boolean;
  /** Ghost nodes for unresolved link targets (default hidden, D-258). */
  showUnresolved?: boolean;
  /** Pages of the topic or folder selected in the tree (D-257); `null` = no branch. */
  scope?: ReadonlySet<string> | null;
};

/**
 * Topic toggles remove pages (and their links) from the drawing; ghosts go with the toggle or
 * when no drawn page links to them; orphans (no drawn link left) go when hidden. The search and
 * the selected tree branch keep every page but mark matches (title or path, case-insensitive,
 * inside the branch when there is one) so the rest can be dimmed.
 */
export function filterGraph(
  model: GraphModel,
  { query, hiddenTopics, scope = null, showOrphans = true, showUnresolved = false }: GraphFilter,
) {
  let nodes = model.nodes.filter(({ topicId, ghost }) =>
    ghost ? showUnresolved : !hiddenTopics.has(topicId),
  );
  let shown = new Set(nodes.map(({ id }) => id));
  let links = model.links.filter(({ source, target }) => shown.has(source) && shown.has(target));
  const linked = new Set(links.flatMap(({ source, target }) => [source, target]));
  const keep = nodes.filter(({ id, ghost }) => linked.has(id) || (!ghost && showOrphans));
  if (keep.length !== nodes.length) {
    nodes = keep;
    shown = new Set(nodes.map(({ id }) => id));
    links = links.filter(({ source, target }) => shown.has(source) && shown.has(target));
  }
  const needle = query.trim().toLocaleLowerCase('en');
  const matches =
    needle || scope
      ? new Set(
          nodes
            .filter(
              ({ title, id }) =>
                (!scope || scope.has(id)) &&
                (!needle ||
                  title.toLocaleLowerCase('en').includes(needle) ||
                  id.toLocaleLowerCase('en').includes(needle)),
            )
            .map(({ id }) => id),
        )
      : null;
  return { nodes, links, matches };
}

/** Pages for the list beside the graph: matches (or all), most linked first, then by title. */
export function rankedPages(nodes: readonly GraphNodeView[], matches: ReadonlySet<string> | null) {
  return nodes
    .filter(({ id, ghost }) => !ghost && (!matches || matches.has(id)))
    .sort(
      (a, b) =>
        b.degree - a.degree || a.title.localeCompare(b.title, 'en') || (a.id < b.id ? -1 : 1),
    );
}

/** What the tree selected (D-257): one page, or the pages of a topic or folder. */
export type GraphSelection =
  { kind: 'page'; path: string } | { kind: 'branch'; paths: readonly string[] } | null;

/**
 * The tree row `id` as a graph selection. A page id works before the tree has loaded (so
 * `/graph?focus=<path>` frames the page at once); a folder needs the tree.
 */
export function treeSelection(
  topics: readonly PageTreeNode[],
  id: string | null,
): { selection: GraphSelection; node: PageTreeNode | undefined } {
  if (!id) return { selection: null, node: undefined };
  const node = findPageTreeNode(topics, id);
  if (id.startsWith('page:')) return { selection: { kind: 'page', path: id.slice(5) }, node };
  return { selection: node ? { kind: 'branch', paths: pageTreePaths(node) } : null, node };
}

/**
 * How a tree selection shows in the graph: a page is ringed (`focusId`) and the camera frames it
 * with its direct neighbours; a branch marks its pages (`scope`) and the camera frames them.
 * Pages that are not drawn (hidden topic, unknown path) are left out of the frame; an empty
 * frame means "fit everything".
 */
export function graphSelection(
  model: Pick<GraphModel, 'adjacency'>,
  shown: readonly Pick<GraphNodeView, 'id'>[],
  selection: GraphSelection,
): {
  focusId: string | null;
  scope: ReadonlySet<string> | null;
  frame: ReadonlySet<string> | null;
} {
  if (!selection) return { focusId: null, scope: null, frame: null };
  const drawn = new Set(shown.map(({ id }) => id));
  const visible = (ids: Iterable<string>) => {
    const set = new Set([...ids].filter((id) => drawn.has(id)));
    return set.size ? set : null;
  };
  if (selection.kind === 'page')
    return {
      focusId: selection.path,
      scope: null,
      frame: drawn.has(selection.path) ? visible(neighbourhood(model, selection.path) ?? []) : null,
    };
  const scope = new Set(selection.paths);
  return { focusId: null, scope, frame: visible(scope) };
}

export function graphSummary(nodes: number, links: number, unresolved = 0) {
  const parts = [
    `${String(nodes)} ${nodes === 1 ? 'page' : 'pages'}`,
    `${String(links)} ${links === 1 ? 'link' : 'links'}`,
    ...(unresolved ? [`${String(unresolved)} not created`] : []),
  ];
  return parts.join(' · ');
}

/** Summary counts of what is drawn: pages, page-to-page links and ghost targets. */
export function drawnSummary(nodes: readonly GraphNodeView[], links: readonly GraphLinkView[]) {
  const ghosts = new Set(nodes.filter(({ ghost }) => ghost).map(({ id }) => id));
  return graphSummary(
    nodes.length - ghosts.size,
    links.filter(({ target }) => !ghosts.has(target)).length,
    ghosts.size,
  );
}

export function nodeDetails(node: GraphNodeView) {
  if (node.ghost)
    return `Not created yet · linked from ${String(node.linksIn)} ${node.linksIn === 1 ? 'page' : 'pages'}`;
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

/**
 * Label opacity (0–1): emphasised pages always; everyone fades in between 70 % and 100 % of the
 * `threshold` zoom; hubs do the same at half the threshold.
 */
export function labelOpacity(
  node: Pick<GraphNodeView, 'degree'>,
  k: number,
  emphasised: boolean,
  hubDegree: number,
  threshold = DEFAULT_GRAPH_SETTINGS.labelZoom,
) {
  if (emphasised) return 1;
  const hub = hubDegree > 0 && node.degree >= hubDegree;
  const at = hub ? threshold / 2 : threshold;
  return clamp((k - 0.7 * at) / (0.3 * at), 0, 1);
}

/** Labels: always for emphasised pages, for everyone once zoomed in, else for the hubs. */
export function showLabel(
  node: Pick<GraphNodeView, 'degree'>,
  k: number,
  emphasised: boolean,
  hubDegree: number,
  threshold = DEFAULT_GRAPH_SETTINGS.labelZoom,
) {
  return labelOpacity(node, k, emphasised, hubDegree, threshold) >= 1;
}

/** Moves `current` toward `target` by `rate` (0–1); snaps when close enough. */
export function approach(current: number, target: number, rate = 0.25) {
  const next = current + (target - current) * rate;
  return Math.abs(target - next) < 0.01 ? target : next;
}

/** Arrow head for a link: tip on the target's rim, `size` long; `null` when the nodes overlap. */
export function arrowHead(
  from: Point,
  to: Point & { radius: number },
  size: number,
): { tip: Point; left: Point; right: Point } | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length <= to.radius + size) return null;
  const ux = dx / length;
  const uy = dy / length;
  const tip = { x: to.x - ux * to.radius, y: to.y - uy * to.radius };
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  const half = size * 0.5;
  return {
    tip,
    left: { x: base.x - uy * half, y: base.y + ux * half },
    right: { x: base.x + uy * half, y: base.y - ux * half },
  };
}

/* ---------- Settings (Obsidian-style filters, display and forces; kept in localStorage) ---------- */

export type GraphSettings = {
  showOrphans: boolean;
  showUnresolved: boolean;
  arrows: boolean;
  /** Zoom at which every label is fully shown. */
  labelZoom: number;
  /** Node radius multiplier. */
  nodeSize: number;
  /** Link width in screen pixels. */
  linkWidth: number;
  centerForce: number;
  repelForce: number;
  linkForce: number;
  linkDistance: number;
};

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  showOrphans: true,
  showUnresolved: false,
  arrows: false,
  labelZoom: 1.2,
  nodeSize: 1,
  linkWidth: 1,
  centerForce: 0.05,
  repelForce: 90,
  linkForce: 0.4,
  linkDistance: 48,
};

type NumericSetting = {
  [K in keyof GraphSettings]: GraphSettings[K] extends number ? K : never;
}[keyof GraphSettings];

/** Slider ranges; values read back from storage are clamped to them. */
export const GRAPH_SLIDERS: Record<
  NumericSetting,
  { label: string; min: number; max: number; step: number }
> = {
  labelZoom: { label: 'Label fade zoom', min: 0.3, max: 3, step: 0.1 },
  nodeSize: { label: 'Node size', min: 0.5, max: 2.5, step: 0.1 },
  linkWidth: { label: 'Link thickness', min: 0.5, max: 4, step: 0.1 },
  centerForce: { label: 'Center force', min: 0, max: 0.3, step: 0.01 },
  repelForce: { label: 'Repel force', min: 0, max: 400, step: 10 },
  linkForce: { label: 'Link force', min: 0, max: 1, step: 0.05 },
  linkDistance: { label: 'Link distance', min: 10, max: 250, step: 5 },
};

export const GRAPH_SETTINGS_KEY = 'md-wiki.graph.settings';

/** Settings from stored JSON: unknown or invalid fields fall back to the defaults. */
export function parseGraphSettings(raw: string | null): GraphSettings {
  let value: unknown = null;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch {
    value = null;
  }
  const stored = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const settings = { ...DEFAULT_GRAPH_SETTINGS };
  for (const key of ['showOrphans', 'showUnresolved', 'arrows'] as const) {
    const flag = stored[key];
    if (typeof flag === 'boolean') settings[key] = flag;
  }
  for (const key of Object.keys(GRAPH_SLIDERS) as NumericSetting[]) {
    const number = stored[key];
    const { min, max } = GRAPH_SLIDERS[key];
    if (typeof number === 'number' && Number.isFinite(number))
      settings[key] = clamp(number, min, max);
  }
  return settings;
}

/**
 * Forces for a graph of `count` nodes: the settings as given, softened above 300 nodes so large
 * wikis stay readable and settle fast (same ratios as the original fixed values).
 */
export function graphForces(settings: GraphSettings, count: number) {
  const large = count > 300;
  return {
    center: settings.centerForce,
    repel: settings.repelForce * (large ? 40 / 90 : 1),
    repelDistance: large ? 260 : 400,
    link: settings.linkForce,
    distance: settings.linkDistance * (large ? 30 / 48 : 1),
    decay: large ? 0.035 : 0.0228,
  };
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
