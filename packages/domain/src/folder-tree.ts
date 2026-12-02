/**
 * The wiki as it is stored: a folder tree of Markdown files (D-259). Pure rule shared by the API
 * (`GET /wiki/tree` → `root`) and its tests; the web only renders the result.
 */
export type FolderNode<P extends { path: string }> = {
  /** The folder's own name as stored (no title-casing); `''` for the wiki root. */
  name: string;
  /** Path from the wiki root without a trailing slash; `''` for the root. */
  path: string;
  /** Pages anywhere below this folder. */
  pageCount: number;
  folders: FolderNode<P>[];
  pages: P[];
};

const byName = (a: string, b: string) =>
  a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/**
 * Builds the folder tree from page paths (`a/b/c.md` → folder `a` → folder `a/b` → page).
 * Files at the root stay at the root. Folders come before pages; both are ordered by name
 * (numeric-aware, then by code point so `A` and `a` are distinct and stable). A path seen
 * twice is kept once (the first). Empty folders cannot occur: folders exist only via pages.
 */
export function buildFolderTree<P extends { path: string }>(pages: readonly P[]): FolderNode<P> {
  const root: FolderNode<P> = { name: '', path: '', pageCount: 0, folders: [], pages: [] };
  const index = new Map<string, FolderNode<P>>([['', root]]);
  const seen = new Set<string>();
  for (const page of pages) {
    if (seen.has(page.path)) continue;
    seen.add(page.path);
    const segments = page.path.split('/');
    let parent = root;
    for (const segment of segments.slice(0, -1)) {
      const path = parent.path ? `${parent.path}/${segment}` : segment;
      let folder = index.get(path);
      if (!folder) {
        folder = { name: segment, path, pageCount: 0, folders: [], pages: [] };
        index.set(path, folder);
        parent.folders.push(folder);
      }
      parent = folder;
    }
    parent.pages.push(page);
  }
  return finish(root);
}

function finish<P extends { path: string }>(folder: FolderNode<P>): FolderNode<P> {
  const folders = folder.folders.map(finish).sort((a, b) => byName(a.name, b.name));
  const pages = [...folder.pages].sort(
    (a, b) => byName(fileName(a.path), fileName(b.path)) || byName(a.path, b.path),
  );
  const pageCount = pages.length + folders.reduce((sum, child) => sum + child.pageCount, 0);
  return { ...folder, folders, pages, pageCount };
}
