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
