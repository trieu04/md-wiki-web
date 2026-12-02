import type { components } from '@md-wiki/contracts';
import { labelMeta, type Label } from '@md-wiki/domain';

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

/* ---------- Wiki page tree (page navigation, D-255; stored folders, D-259) ---------- */

type TreeDto = components['schemas']['TreeDto'];
type TreeFolderDto = components['schemas']['TreeFolderDto'];

export type PageTreeContainer = {
  kind: 'folder';
  id: string;
  /** The folder name as stored. */
  name: string;
  /** Path from the wiki root. */
  path: string;
  /** Pages anywhere below this folder. */
  pageCount: number;
  children: PageTreeNode[];
};
export type PageTreePage = {
  kind: 'page';
  id: string;
  name: string;
  path: string;
  /** The stored file name (`basics.md`). */
  fileName: string;
  href: string;
  label: Label;
  ariaLabel: string;
};
export type PageTreeNode = PageTreeContainer | PageTreePage;

const countPages = (nodes: readonly PageTreeNode[]): number =>
  nodes.reduce((total, node) => total + (node.kind === 'page' ? 1 : node.pageCount), 0);

/**
 * The wiki exactly as stored (D-259): the API's folder tree (`root`, sub-folders then files, by
 * name) → rows. The root's folders and files are the top level; folders keep their stored names.
 */
export function buildPageTree(tree: Pick<TreeDto, 'root'>): PageTreeNode[] {
  const folder = (dto: TreeFolderDto): PageTreeNode[] => [
    ...dto.folders.map((child): PageTreeContainer => ({
      kind: 'folder',
      id: `folder:${child.path}`,
      name: child.name,
      path: child.path,
      pageCount: child.pageCount,
      children: folder(child),
    })),
    ...dto.pages.map((page): PageTreePage => ({
      kind: 'page',
      id: `page:${page.path}`,
      name: page.title,
      path: page.path,
      fileName: page.path.slice(page.path.lastIndexOf('/') + 1),
      href: wikiPageHref(page.path),
      label: page.pageLabel.label,
      ariaLabel: `${page.title}: ${labelMeta[page.pageLabel.label]}`,
    })),
  ];
  return folder(tree.root);
}

/**
 * Keeps pages whose title or path contains `query` (case-insensitive) and their ancestors;
 * a folder whose name or path matches keeps all its pages. Counts become match counts.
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
    if (matches(node.name) || matches(node.path)) {
      out.push(node);
      continue;
    }
    const children = filterPageTree(node.children, query);
    if (children.length) out.push({ ...node, children, pageCount: countPages(children) });
  }
  return out;
}

/** Ids of the folders that contain `path` (to open the tree at the current page). */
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
  /** `aria-level`, 1 for the top level. */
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

/* ---------- Tree ↔ graph selection (D-257) ---------- */

export const pageTreePageId = (path: string) => `page:${path}`;

export function findPageTreeNode(
  nodes: readonly PageTreeNode[],
  id: string,
): PageTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.kind !== 'page') {
      const found = findPageTreeNode(node.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

/** Paths of every page at or below `node` (a page is its own branch). */
export function pageTreePaths(node: PageTreeNode): string[] {
  return node.kind === 'page' ? [node.path] : node.children.flatMap(pageTreePaths);
}

/** Ids of the folders above the node `id` (to reveal a selection). */
export function pageTreeAncestorIds(nodes: readonly PageTreeNode[], id: string): string[] {
  for (const node of nodes) {
    if (node.id === id) return [];
    if (node.kind === 'page') continue;
    if (findPageTreeNode(node.children, id))
      return [node.id, ...pageTreeAncestorIds(node.children, id)];
  }
  return [];
}
