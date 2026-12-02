import { Link } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { controlState } from '../../ui/FormField';
import { TrustIcon } from '../../ui/TrustIcon';
import {
  filterPageTree,
  pageTreeAncestorIds,
  pageTreeAncestors,
  pageTreeContainerIds,
  pageTreeKey,
  pageTreeRows,
  type PageTreeNode,
  type PageTreeRow,
} from './model';

const rowBase =
  'flex min-w-0 items-stretch rounded-6 pr-8px text-primary no-underline hover:bg-nav-current hover:text-primary active:bg-nav-current';

/** One vertical guide per ancestor level, so siblings line up under their parent. */
function Guides({ level }: { level: number }) {
  return (
    <>
      {Array.from({ length: level - 1 }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="relative w-14px shrink-0 before:absolute before:inset-y-0 before:left-7px before:border-l before:border-edge"
        />
      ))}
    </>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`size-icon-sm shrink-0 text-muted ${open ? 'rotate-90' : ''}`}
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="var(--stroke-trust)"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

/**
 * The whole wiki as a keyboard-navigable tree (WAI-ARIA tree view, roving focus): its stored
 * folders expand and collapse, the current page is highlighted and its branch starts open,
 * the filter box narrows to matching pages and opens every branch that has a match.
 *
 * With `onSelect` (Graph screen, D-257) rows select instead of navigating: a click, Enter or
 * Space selects the row (`aria-selected`) and toggles a topic or folder; a selection made
 * elsewhere (`selectedId`, e.g. a click in the graph) opens its branch and scrolls it into view.
 */
export function PageTree({
  nodes,
  currentPath = '',
  selectedId = null,
  onSelect,
}: {
  nodes: readonly PageTreeNode[];
  currentPath?: string;
  selectedId?: string | null;
  onSelect?: (node: PageTreeNode) => void;
}) {
  const filterId = useId();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(
    () =>
      new Set([
        ...pageTreeAncestors(nodes, currentPath),
        ...(selectedId ? pageTreeAncestorIds(nodes, selectedId) : []),
      ]),
  );
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLElement>());
  const filtering = query.trim() !== '';
  const shown = useMemo(() => filterPageTree(nodes, query), [nodes, query]);
  const rows = useMemo(
    () =>
      pageTreeRows(shown, filtering ? new Set(pageTreeContainerIds(shown)) : expanded, currentPath),
    [shown, filtering, expanded, currentPath],
  );
  const count = (list: readonly PageTreeNode[]) =>
    list.reduce((sum, node) => sum + (node.kind === 'page' ? 1 : node.pageCount), 0);
  const total = count(nodes);
  const matches = count(shown);
  // Roving tab stop: the focused row, else the current page, else the first row.
  const tabStop =
    rows.find((row) => row.node.id === focusedId)?.node.id ??
    rows.find((row) => row.current || row.node.id === selectedId)?.node.id ??
    rows[0]?.node.id;

  // Reveal a selection made outside the tree (its branch opens; the row scrolls into view).
  useEffect(() => {
    if (!selectedId) return;
    const above = pageTreeAncestorIds(nodes, selectedId);
    setExpanded((current) =>
      above.every((id) => current.has(id)) ? current : new Set([...current, ...above]),
    );
  }, [nodes, selectedId]);
  // Scroll once per new selection, after its branch has rendered.
  const reveal = useRef(selectedId);
  useEffect(() => {
    reveal.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    const element = reveal.current ? refs.current.get(reveal.current) : undefined;
    if (!element) return;
    reveal.current = null;
    element.scrollIntoView({ block: 'nearest' });
  }, [rows, selectedId]);

  const toggle = (id: string, open: boolean) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const focus = (id: string) => {
    setFocusedId(id);
    refs.current.get(id)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!tabStop) return;
    const row = rows.find(({ node }) => node.id === (focusedId ?? tabStop));
    if (onSelect && row && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onSelect(row.node);
      if (row.node.kind !== 'page' && !filtering) toggle(row.node.id, !row.expanded);
      return;
    }
    const action = pageTreeKey(rows, focusedId ?? tabStop, event.key);
    if (!action) return;
    if (action.type === 'open') return; // the focused link follows itself
    event.preventDefault();
    if (action.type === 'focus') focus(action.id);
    else if (!filtering) toggle(action.id, action.type === 'expand');
  };

  const renderRow = (row: PageTreeRow) => {
    const { node, level, setSize, posInSet } = row;
    const common = {
      ref: (element: HTMLElement | null) => {
        if (element) refs.current.set(node.id, element);
        else refs.current.delete(node.id);
      },
      role: 'treeitem',
      'aria-level': level,
      'aria-setsize': setSize,
      'aria-posinset': posInSet,
      tabIndex: node.id === tabStop ? 0 : -1,
      onFocus: () => {
        setFocusedId(node.id);
      },
    } as const;
    const selected = node.id === selectedId;
    if (node.kind === 'page' && onSelect)
      return (
        <div
          key={node.id}
          {...common}
          aria-label={node.ariaLabel}
          title={node.path}
          aria-selected={selected}
          onClick={() => {
            setFocusedId(node.id);
            onSelect(node);
          }}
          className={`${rowBase} cursor-pointer border-l-2 border-transparent font-nav select-none aria-selected:border-accent aria-selected:bg-muted-toc aria-selected:font-semibold`}
        >
          <Guides level={level} />
          <span className="flex min-w-0 items-center gap-8px py-5px pl-6px">
            <TrustIcon label={node.label} size={12} />
            <span className="min-w-0">{node.name}</span>
          </span>
        </div>
      );
    if (node.kind === 'page')
      return (
        <Link
          key={node.id}
          {...common}
          to={node.href}
          title={node.path}
          aria-label={node.ariaLabel}
          aria-current={row.current ? 'page' : undefined}
          aria-selected={row.current || undefined}
          className={`${rowBase} border-l-2 border-transparent font-nav aria-[current]:border-accent aria-[current]:bg-muted-toc aria-[current]:font-semibold`}
        >
          <Guides level={level} />
          <span className="flex min-w-0 items-center gap-8px py-5px pl-6px">
            <TrustIcon label={node.label} size={12} />
            <span className="min-w-0">{node.name}</span>
          </span>
        </Link>
      );
    const open = !!row.expanded;
    return (
      <div
        key={node.id}
        {...common}
        aria-expanded={open}
        aria-selected={onSelect ? selected : undefined}
        aria-label={`${node.name}, ${String(node.pageCount)} ${node.pageCount === 1 ? 'page' : 'pages'}`}
        onClick={() => {
          setFocusedId(node.id);
          onSelect?.(node);
          if (!filtering) toggle(node.id, !open);
        }}
        title={`${node.path}/`}
        className={`${rowBase} cursor-pointer border-l-2 border-transparent select-none aria-selected:border-accent aria-selected:bg-muted-toc ${level === 1 ? 'font-semibold' : 'font-nav'}`}
      >
        <Guides level={level} />
        <span className="flex min-w-0 grow items-center gap-6px py-5px pl-4px">
          <Chevron open={open} />
          <span className="min-w-0 grow">{node.name}</span>
          <span className="text-12 font-normal text-muted">{node.pageCount}</span>
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-8px">
      <h2 className="flex items-baseline justify-between px-8px pb-2px text-11 font-semibold tracking-overline text-muted uppercase">
        Wiki pages <span className="font-normal">{total}</span>
      </h2>
      <label htmlFor={filterId} className="sr-only">
        Filter pages
      </label>
      <input
        id={filterId}
        type="search"
        placeholder="Filter pages"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            setQuery('');
          } else if (event.key === 'ArrowDown' && rows[0]) {
            event.preventDefault();
            focus(rows[0].node.id);
          }
        }}
        className={`${controlState} rounded-7 border border-control bg-surface px-10px py-7px`}
      />
      {filtering && (
        <p role="status" className="px-8px text-12 text-muted">
          {matches
            ? `${String(matches)} ${matches === 1 ? 'page matches' : 'pages match'}`
            : `No pages match “${query.trim()}”.`}
        </p>
      )}
      {rows.length > 0 && (
        <div
          role="tree"
          aria-label="Wiki pages"
          aria-multiselectable={onSelect ? false : undefined}
          onKeyDown={onKeyDown}
          className="flex flex-col gap-2px"
        >
          {rows.map(renderRow)}
        </div>
      )}
    </div>
  );
}
