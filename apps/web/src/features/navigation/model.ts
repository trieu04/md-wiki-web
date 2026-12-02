import type { components } from '@md-wiki/contracts';
import { labelMeta, topicName, type Label } from '@md-wiki/domain';

export function wikiPageHref(path: string, anchor?: string): string {
  const pathname = path.split('/').map(encodeURIComponent).join('/');
  return `/wiki/${pathname}${anchor ? `#${encodeURIComponent(anchor)}` : ''}`;
}

export function userInitials(name?: string): string {
  const words = name?.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
  return words
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase())
    .join('');
}

/** TopBar › *Browse*: the first page of the first topic in the wiki tree (API order). */
export function browseHref(tree?: { topics: readonly { pages: readonly { path: string }[] }[] }) {
  const path = tree?.topics.find((topic) => topic.pages.length > 0)?.pages[0]?.path;
  return path ? wikiPageHref(path) : undefined;
}

/* ---------- Wiki page tree (page navigation, D-255) ---------- */

type TreeDto = components['schemas']['TreeDto'];

export type PageTreeContainer = {
  kind: 'topic' | 'folder';
  id: string;
  name: string;
  /** Pages anywhere below this topic or folder. */
  pageCount: number;
  children: PageTreeNode[];
};
export type PageTreePage = {
  kind: 'page';
  id: string;
  name: string;
  path: string;
  href: string;
  label: Label;
  ariaLabel: string;
};
export type PageTreeNode = PageTreeContainer | PageTreePage;

const humanize = (segment: string) => topicName(segment, new Map());
const countPages = (nodes: readonly PageTreeNode[]): number =>
  nodes.reduce((total, node) => total + (node.kind === 'page' ? 1 : node.pageCount), 0);

/**
 * Topics (API order) → sub-folders (by name, before pages) → pages (API order: title, path).
 * A page's folders are the path segments between its topic and its file name.
 */
export function buildPageTree(tree: TreeDto): PageTreeContainer[] {
  return tree.topics.map((topic) => {
    const root: PageTreeContainer = {
      kind: 'topic',
      id: `topic:${topic.id}`,
      name: topic.name,
      pageCount: 0,
      children: [],
    };
    for (const page of topic.pages) {
      const segments = page.path.split('/');
      const folders = segments.length > 1 ? segments.slice(1, -1) : [];
      let parent = root;
      let key = topic.id;
      for (const segment of folders) {
        key = `${key}/${segment}`;
        const id = `folder:${key}`;
        let folder = parent.children.find(
          (child): child is PageTreeContainer => child.kind === 'folder' && child.id === id,
        );
        if (!folder) {
          folder = { kind: 'folder', id, name: humanize(segment), pageCount: 0, children: [] };
          parent.children.push(folder);
        }
        parent = folder;
      }
      parent.children.push({
        kind: 'page',
        id: `page:${page.path}`,
        name: page.title,
        path: page.path,
        href: wikiPageHref(page.path),
        label: page.pageLabel.label,
        ariaLabel: `${page.title}: ${labelMeta[page.pageLabel.label]}`,
      });
    }
    return finish(root);
  });
}

function finish<T extends PageTreeContainer>(container: T): T {
  const children = container.children.map((child) =>
    child.kind === 'page' ? child : finish(child),
  );
  const folders = children
    .filter((child) => child.kind === 'folder')
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || (a.id < b.id ? -1 : 1));
  const ordered = [...folders, ...children.filter((child) => child.kind === 'page')];
  return { ...container, children: ordered, pageCount: countPages(ordered) };
}

/**
 * Keeps pages whose title or path contains `query` (case-insensitive) and their ancestors;
 * a topic or folder whose name matches keeps all its pages. Counts become match counts.
 */
export function filterPageTree<T extends PageTreeNode>(nodes: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase('en');
  if (!needle) return [...nodes];
  const matches = (text: string) => text.toLocaleLowerCase('en').includes(needle);
  const out: T[] = [];
  for (const node of nodes) {
    if (node.kind === 'page') {
      if (matches(node.name) || matches(node.path)) out.push(node);
      continue;
    }
    if (matches(node.name)) {
      out.push(node);
      continue;
    }
    const children = filterPageTree(node.children, query);
    if (children.length) out.push({ ...node, children, pageCount: countPages(children) });
  }
  return out;
}

/** Ids of the topic and folders that contain `path` (to open the tree at the current page). */
export function pageTreeAncestors(nodes: readonly PageTreeNode[], path: string): string[] {
  for (const node of nodes) {
    if (node.kind === 'page') {
      if (node.path === path) return [];
      continue;
    }
    const below = pageTreeAncestors(node.children, path);
    if (below.length || node.children.some((child) => child.kind === 'page' && child.path === path))
      return [node.id, ...below];
  }
  return [];
}

export function pageTreeContainerIds(nodes: readonly PageTreeNode[]): string[] {
  return nodes.flatMap((node) =>
    node.kind === 'page' ? [] : [node.id, ...pageTreeContainerIds(node.children)],
  );
}

export type PageTreeRow = {
  node: PageTreeNode;
  /** `aria-level`, 1 for topics. */
  level: number;
  setSize: number;
  posInSet: number;
  parentId: string | null;
  /** Containers only. */
  expanded?: boolean;
  current: boolean;
};

/** The rows a reader sees: depth-first, children only under expanded containers. */
export function pageTreeRows(
  nodes: readonly PageTreeNode[],
  expanded: ReadonlySet<string>,
  currentPath: string,
  level = 1,
  parentId: string | null = null,
): PageTreeRow[] {
  return nodes.flatMap((node, index) => {
    const open = node.kind !== 'page' && expanded.has(node.id);
    const row: PageTreeRow = {
      node,
      level,
      setSize: nodes.length,
      posInSet: index + 1,
      parentId,
      current: node.kind === 'page' && node.path === currentPath,
      ...(node.kind !== 'page' && { expanded: open }),
    };
    return node.kind !== 'page' && open
      ? [row, ...pageTreeRows(node.children, expanded, currentPath, level + 1, node.id)]
      : [row];
  });
}

export type PageTreeAction =
  | { type: 'focus'; id: string }
  | { type: 'expand'; id: string }
  | { type: 'collapse'; id: string }
  | { type: 'open'; id: string };

/** WAI-ARIA tree keyboard model: arrows, Home/End, Enter/Space. `null` = not handled. */
export function pageTreeKey(
  rows: readonly PageTreeRow[],
  focusedId: string,
  key: string,
): PageTreeAction | null {
  const index = rows.findIndex((row) => row.node.id === focusedId);
  const row = rows[index];
  if (!row) return rows[0] ? { type: 'focus', id: rows[0].node.id } : null;
  const at = (i: number) => rows[i]?.node.id;
  const focus = (id: string | null | undefined): PageTreeAction | null =>
    id ? { type: 'focus', id } : null;
  switch (key) {
    case 'ArrowDown':
      return focus(at(index + 1));
    case 'ArrowUp':
      return focus(at(index - 1));
    case 'Home':
      return focus(at(0));
    case 'End':
      return focus(at(rows.length - 1));
    case 'ArrowRight':
      if (row.node.kind === 'page') return null;
      if (!row.expanded) return { type: 'expand', id: row.node.id };
      return rows[index + 1]?.parentId === row.node.id ? focus(at(index + 1)) : null;
    case 'ArrowLeft':
      if (row.node.kind !== 'page' && row.expanded) return { type: 'collapse', id: row.node.id };
      return focus(row.parentId);
    case 'Enter':
    case ' ':
      if (row.node.kind === 'page')
        return key === 'Enter' ? { type: 'open', id: row.node.id } : null;
      return { type: row.expanded ? 'collapse' : 'expand', id: row.node.id };
    default:
      return null;
  }
}
