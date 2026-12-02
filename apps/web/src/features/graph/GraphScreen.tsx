import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useMemo, useState } from 'react';
import { apiData, useApi } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Checkbox } from '../../ui/Checkbox';
import { controlState } from '../../ui/FormField';
import { QueryFailure } from '../../ui/QueryFailure';
import { TopBar, type TopBarProps } from '../../ui/TopBar';
import { buildPageTree, pageTreePageId, type PageTreeNode } from '../navigation/model';
import { PageTree } from '../navigation/PageTree';
import { GraphCanvas } from './GraphCanvas';
import { GraphSettingsCard, useGraphSettings } from './GraphSettingsCard';
import {
  drawnSummary,
  filterGraph,
  graphModel,
  graphSelection,
  nodeDetails,
  rankedPages,
  treeSelection,
  type GraphModel,
  type TopicColour,
} from './model';
import { graphQueryOptions } from './queries';

const LIST_LIMIT = 30;

export function TopicSwatch({ colour }: { colour: TopicColour }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-icon-sm shrink-0 rounded-chip"
      style={{ backgroundColor: `var(${colour})` }}
    />
  );
}

/** The wiki tree beside the graph (D-257): selecting a row frames it in the graph. */
function GraphTree({
  topics,
  selectedId,
  onSelect,
}: {
  topics: readonly PageTreeNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <nav
      aria-label="Wiki pages"
      className="flex max-h-workspace-nav-height min-w-0 max-w-page-nav grow basis-workspace-nav flex-col overflow-y-auto text-13 wrap-anywhere"
    >
      <PageTree
        nodes={topics}
        selectedId={selectedId}
        onSelect={(node) => {
          onSelect(node.id);
        }}
      />
    </nav>
  );
}

/** What is selected, with *Open page* for a page and *Clear selection* (D-257). */
function SelectionCard({
  model,
  id,
  name,
  pageCount,
  onClear,
}: {
  model: GraphModel;
  id: string;
  name: string | undefined;
  pageCount: number;
  onClear: () => void;
}) {
  const page = id.startsWith('page:') ? model.nodes.find((node) => `page:${node.id}` === id) : null;
  const clear = (
    <Button variant="link" onClick={onClear}>
      Clear selection
    </Button>
  );
  return (
    <Card title="Selected" header actions={clear}>
      <div className="flex flex-col gap-6px px-18px py-14px text-13">
        {page ? (
          <>
            <span className="flex items-center gap-8px font-semibold">
              <TopicSwatch colour={page.colour} />
              {page.title}
            </span>
            <span className="text-12 text-muted">{nodeDetails(page)}</span>
            <Link to={page.href} className="self-start font-medium">
              Open page
            </Link>
          </>
        ) : (
          <>
            <span className="font-semibold">{name ?? 'This page'}</span>
            <span className="text-12 text-muted">
              {id.startsWith('page:')
                ? 'Not in the graph.'
                : `${String(pageCount)} ${pageCount === 1 ? 'page' : 'pages'} marked in the graph`}
            </span>
          </>
        )}
      </div>
    </Card>
  );
}

/** Global Graph screen (D-256): every readable page and the links between them. */
export function GraphScreen({
  topBar,
  focus,
}: {
  topBar: TopBarProps;
  focus?: string | undefined;
}) {
  const api = useApi();
  const query = useQuery(graphQueryOptions(api));
  const tree = useQuery({
    queryKey: queryKeys.tree,
    queryFn: async ({ signal }) => apiData(await api.GET('/api/v1/wiki/tree', { signal })),
  });
  const navigate = useNavigate();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [settings, setSettings] = useGraphSettings();
  // The tree row selected in the tree or by a click in the graph; `?focus=` starts on a page.
  const [selectedId, setSelectedId] = useState<string | null>(focus ? pageTreePageId(focus) : null);
  const topics = useMemo(() => (tree.data ? buildPageTree(tree.data) : []), [tree.data]);
  const { selection, node: selectedNode } = useMemo(
    () => treeSelection(topics, selectedId),
    [topics, selectedId],
  );
  const model = useMemo(() => (query.data ? graphModel(query.data) : null), [query.data]);
  const selected = useMemo(
    () =>
      model
        ? graphSelection(
            model,
            model.nodes.filter(({ topicId }) => !hidden.has(topicId)),
            selection,
          )
        : null,
    [model, hidden, selection],
  );
  const shown = useMemo(
    () =>
      model
        ? filterGraph(model, {
            query: search,
            hiddenTopics: hidden,
            scope: selected?.scope ?? null,
            showOrphans: settings.showOrphans,
            showUnresolved: settings.showUnresolved,
          })
        : null,
    [model, search, hidden, selected, settings.showOrphans, settings.showUnresolved],
  );
  const list = useMemo(() => (shown ? rankedPages(shown.nodes, shown.matches) : []), [shown]);
  const focusId =
    selected?.focusId && model?.nodes.some(({ id }) => id === selected.focusId)
      ? selected.focusId
      : null;
  const listTitle = search.trim()
    ? 'Matching pages'
    : selected?.scope
      ? `Pages in ${selectedNode?.name ?? 'the selection'}`
      : 'Most linked pages';

  let treeColumn;
  if (tree.isPending) treeColumn = <Card title="Wiki pages" state={{ type: 'loading' }} />;
  else if (tree.isError)
    treeColumn = (
      <QueryFailure error={tree.error} retry={() => void tree.refetch()} busy={tree.isFetching} />
    );
  else if (topics.length)
    treeColumn = <GraphTree topics={topics} selectedId={selectedId} onSelect={setSelectedId} />;

  let body;
  if (query.isPending) body = <Card title="Graph" state={{ type: 'loading' }} />;
  else if (query.isError)
    body = (
      <QueryFailure
        error={query.error}
        retry={() => void query.refetch()}
        busy={query.isFetching}
      />
    );
  else if (!model || !shown || !model.nodes.length)
    body = <Card title="Graph" header state={{ type: 'empty', message: 'No pages yet.' }} />;
  else
    body = (
      <div className="flex flex-wrap items-start gap-24px">
        {treeColumn}
        <section
          aria-label="Page graph"
          className="flex min-w-0 flex-reading-content flex-col overflow-hidden rounded-12 border border-edge bg-surface"
        >
          <GraphCanvas
            className="aspect-4/3 w-full"
            nodes={shown.nodes}
            links={shown.links}
            matches={shown.matches}
            focusId={focusId}
            frame={selected?.frame ?? null}
            settings={settings}
            label={`Graph of ${drawnSummary(shown.nodes, shown.links)}. The list beside it names the pages.`}
            onOpen={(node, { newTab }) => {
              if (newTab) window.open(node.href, '_blank', 'noopener');
              else void navigate({ href: node.href });
            }}
            onSelect={(node) => {
              if (!node.ghost) setSelectedId(pageTreePageId(node.id));
            }}
          />
          <p className="border-t border-divider px-14px py-8px text-12 text-muted">
            Drag a page to move it, drag the background to pan, scroll or use + and − to zoom, 0 to
            fit. Hover a page to highlight its links; click it to select it in the tree,
            double-click to open it, Cmd/Ctrl-click or middle-click to open it in a new tab. Pick a
            topic or folder in the tree to mark its pages. Dashed circles are pages not created yet.
          </p>
        </section>
        <aside
          aria-label="Graph filters"
          className="flex min-w-0 max-w-rail-max flex-auto basis-reading-aside flex-col gap-14px"
        >
          {selectedId && (
            <SelectionCard
              model={model}
              id={selectedId}
              name={selectedNode?.name}
              pageCount={selected?.scope?.size ?? 0}
              onClear={() => {
                setSelectedId(null);
              }}
            />
          )}
          <Card title="Topics" header>
            <ul className="flex flex-col px-14px py-6px">
              {model.topics.map((topic) => {
                const on = !hidden.has(topic.id);
                return (
                  <li key={topic.id}>
                    <Checkbox
                      label={topic.name}
                      icon={<TopicSwatch colour={topic.colour} />}
                      count={topic.count}
                      checked={on}
                      onChange={() => {
                        setHidden((current) => {
                          const next = new Set(current);
                          if (on) next.add(topic.id);
                          else next.delete(topic.id);
                          return next;
                        });
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </Card>
          <GraphSettingsCard settings={settings} onChange={setSettings} />
          <Card title={listTitle} header>
            {list.length ? (
              <ol className="flex flex-col px-10px py-8px">
                {list.slice(0, LIST_LIMIT).map((node) => (
                  <li key={node.id}>
                    <Link
                      to={node.href}
                      className="flex items-center gap-8px rounded-6 px-8px py-6px text-13 text-primary no-underline hover:bg-nav-current hover:text-primary"
                    >
                      <TopicSwatch colour={node.colour} />
                      <span className="min-w-0 grow">{node.title}</span>
                      <span className="text-12 text-muted">
                        {node.degree} {node.degree === 1 ? 'link' : 'links'}
                      </span>
                    </Link>
                  </li>
                ))}
                {list.length > LIST_LIMIT && (
                  <li className="px-8px py-6px text-12 text-muted">
                    {list.length - LIST_LIMIT} more — narrow the search to see them.
                  </li>
                )}
              </ol>
            ) : (
              <p className="px-18px py-14px text-13 text-muted">
                {search.trim()
                  ? 'No pages match this search.'
                  : 'None of these pages are in the graph.'}
              </p>
            )}
          </Card>
        </aside>
      </div>
    );

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopBar {...topBar} />
      <main className="mx-auto flex w-full max-w-workspace flex-col gap-18px px-24px pt-24px pb-48px">
        <header className="flex flex-wrap items-end justify-between gap-12px">
          <div className="flex flex-col gap-4px">
            <h1 className="font-content text-30 leading-brand font-bold">Graph</h1>
            <p className="text-13 text-muted">
              {shown ? drawnSummary(shown.nodes, shown.links) : 'Pages and the links between them'}
            </p>
          </div>
          <div className="flex max-w-filter-max min-w-0 flex-filter">
            <label htmlFor={searchId} className="sr-only">
              Search the graph
            </label>
            <input
              id={searchId}
              type="search"
              placeholder="Search pages in the graph"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              className={`${controlState} w-full rounded-8 border border-control bg-surface px-12px py-8px`}
            />
          </div>
        </header>
        {body}
      </main>
    </div>
  );
}
