import type { Definition, Nodes, Root } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { validateWikiPath } from './paths.js';

/**
 * Page-to-page links (wiki graph). Two link forms reach another wiki page:
 *
 * - Markdown links / reference links whose URL is relative to the linking page
 *   (`other.md`, `../topic/page.md#anchor`) or an app route (`/wiki/topic/page.md`).
 * - Wikilinks `[[topic/page]]`, `[[topic/page.md#anchor|alias]]` — wiki-root paths, `.md` optional,
 *   resolved exactly like the web renderer's `remark-wiki-link` hrefs (system-logic §10).
 *
 * External URLs, in-page anchors, images and anything inside code are not page links.
 */

const parser = unified().use(remarkParse).use(remarkGfm).freeze();
const scheme = /^[a-z][a-z0-9+.-]*:/i;
const wikiLinkPattern = /\[\[([^[\]\n]+?)\]\]/g;

function hasControl(value: string) {
  return Array.from(value).some((char) => char.charCodeAt(0) < 32);
}

/** Directory segments of a wiki path (`a/b/c.md` → `['a', 'b']`). */
function directory(path: string) {
  return path.split('/').slice(0, -1);
}

function normalize(segments: readonly string[]): string | null {
  const out: string[] = [];
  for (const segment of segments) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (!out.length) return null;
      out.pop();
      continue;
    }
    out.push(segment);
  }
  return out.length ? out.join('/') : null;
}

/**
 * Resolves a Markdown link URL found in `fromPath` to a wiki page path, or `null` when the URL
 * does not point at a wiki page (external, in-page anchor, not `.md`, escapes the wiki root).
 * The result is not checked against existing pages; the graph builder does that.
 */
export function resolveLinkHref(href: string, fromPath: string): string | null {
  const raw = href.trim();
  if (!raw || raw.startsWith('#') || raw.startsWith('//') || scheme.test(raw)) return null;
  const end = raw.search(/[?#]/);
  const bare = end < 0 ? raw : raw.slice(0, end);
  let decoded: string;
  try {
    decoded = decodeURIComponent(bare);
  } catch {
    return null;
  }
  if (!decoded || decoded.includes('\\') || hasControl(decoded)) return null;
  let segments: string[];
  if (decoded.startsWith('/')) {
    // Only the app's page route is a wiki link; other absolute routes are app screens.
    if (!decoded.startsWith('/wiki/')) return null;
    segments = decoded.slice('/wiki/'.length).split('/');
  } else {
    segments = [...directory(fromPath), ...decoded.split('/')];
  }
  const path = normalize(segments);
  const file = path?.split('/').pop() ?? '';
  return file.endsWith('.md') && file.length > 3 ? path : null;
}

/** Resolves a wikilink target (`topic/page#anchor`) like the web renderer's `wikiLinkHref`. */
export function resolveWikiLinkTarget(target: string): string | null {
  if (hasControl(target)) return null;
  const [rawPath, , ...extra] = target.trim().split('#');
  if (!rawPath || extra.length) return null;
  const path = rawPath.endsWith('.md') ? rawPath : `${rawPath}.md`;
  return validateWikiPath(path).ok ? path : null;
}

function wikiLinks(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(wikiLinkPattern)) {
    const target = (match[1] ?? '').split('|')[0] ?? '';
    const path = resolveWikiLinkTarget(target);
    if (path) out.push(path);
  }
  return out;
}

function walk(node: Nodes, visit: (node: Nodes) => void) {
  visit(node);
  if ('children' in node) for (const child of node.children) walk(child, visit);
}

/**
 * Distinct wiki page paths that `markdown` (status block already stripped) links to, in
 * first-occurrence order. Self-links are kept here; `buildLinkGraph` drops them.
 */
export function extractPageLinks(markdown: string, fromPath: string): string[] {
  const tree: Root = parser.parse(markdown);
  const definitions = new Map<string, Definition>();
  walk(tree, (node) => {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
  });
  const found = new Set<string>();
  const add = (path: string | null) => {
    if (path) found.add(path);
  };
  walk(tree, (node) => {
    if (node.type === 'link') add(resolveLinkHref(node.url, fromPath));
    else if (node.type === 'linkReference') {
      const definition = definitions.get(node.identifier);
      if (definition) add(resolveLinkHref(definition.url, fromPath));
    } else if (node.type === 'text') wikiLinks(node.value).forEach(add);
  });
  return [...found];
}

export interface GraphPageInput {
  readonly path: string;
  readonly title: string;
  readonly topic: string;
}

export interface LinkGraphNode extends GraphPageInput {
  /** Distinct visible pages this page links to (self excluded). */
  readonly linksOut: number;
  /** Distinct visible pages linking to this page (self excluded). */
  readonly linksIn: number;
  /** Distinct link targets that are not a visible page (broken, deleted or hidden). */
  readonly unresolved: number;
}

export interface LinkGraphEdge {
  readonly source: string;
  readonly target: string;
}

export interface LinkGraph {
  readonly nodes: readonly LinkGraphNode[];
  readonly edges: readonly LinkGraphEdge[];
  /**
   * Links whose target is not a visible page (D-258): one per distinct (source, target). The
   * target is the resolved wiki path as written in the source page, which the caller can read.
   */
  readonly unresolvedLinks: readonly LinkGraphEdge[];
}

const byKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Builds the directed page graph. `pages` is the set of pages the caller may see; links to any
 * other path (missing, deleted or not indexed) never become edges: they count as `unresolved` on
 * the linking page and are listed in `unresolvedLinks` (the path as written in that page, D-258).
 * Duplicate links collapse to one edge, self-links are dropped, cycles are kept as they are.
 */
export function buildLinkGraph(
  pages: readonly GraphPageInput[],
  links: ReadonlyMap<string, readonly string[]>,
): LinkGraph {
  const visible = new Map<string, GraphPageInput>();
  for (const page of pages) if (!visible.has(page.path)) visible.set(page.path, page);
  const edges: LinkGraphEdge[] = [];
  const broken: LinkGraphEdge[] = [];
  const outgoing = new Map<string, number>();
  const incoming = new Map<string, number>();
  const unresolved = new Map<string, number>();
  for (const source of visible.keys()) {
    const targets = new Set(links.get(source) ?? []);
    for (const target of targets) {
      if (target === source) continue;
      if (!visible.has(target)) {
        unresolved.set(source, (unresolved.get(source) ?? 0) + 1);
        broken.push({ source, target });
        continue;
      }
      edges.push({ source, target });
      outgoing.set(source, (outgoing.get(source) ?? 0) + 1);
      incoming.set(target, (incoming.get(target) ?? 0) + 1);
    }
  }
  const bySourceTarget = (a: LinkGraphEdge, b: LinkGraphEdge) =>
    byKey(a.source, b.source) || byKey(a.target, b.target);
  edges.sort(bySourceTarget);
  broken.sort(bySourceTarget);
  const nodes = [...visible.values()]
    .sort((a, b) => byKey(a.path, b.path))
    .map(({ path, title, topic }) => ({
      path,
      title,
      topic,
      linksOut: outgoing.get(path) ?? 0,
      linksIn: incoming.get(path) ?? 0,
      unresolved: unresolved.get(path) ?? 0,
    }));
  return { nodes, edges, unresolvedLinks: broken };
}

/**
 * The pages within `depth` link hops of `center` (links followed in both directions), the edges
 * among them and the unresolved links of those pages. Node counts stay those of the whole graph.
 * `null` when `center` is not a node.
 */
export function graphNeighbourhood(
  graph: LinkGraph,
  center: string,
  depth: number,
): LinkGraph | null {
  if (!graph.nodes.some(({ path }) => path === center)) return null;
  const adjacent = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    const set = adjacent.get(a) ?? new Set<string>();
    set.add(b);
    adjacent.set(a, set);
  };
  for (const { source, target } of graph.edges) {
    link(source, target);
    link(target, source);
  }
  const reached = new Set([center]);
  let frontier = [center];
  for (let hop = 0; hop < Math.max(0, Math.floor(depth)) && frontier.length; hop++) {
    const next: string[] = [];
    for (const path of frontier) {
      for (const other of adjacent.get(path) ?? []) {
        if (reached.has(other)) continue;
        reached.add(other);
        next.push(other);
      }
    }
    frontier = next;
  }
  return {
    nodes: graph.nodes.filter(({ path }) => reached.has(path)),
    edges: graph.edges.filter(({ source, target }) => reached.has(source) && reached.has(target)),
    unresolvedLinks: graph.unresolvedLinks.filter(({ source }) => reached.has(source)),
  };
}
