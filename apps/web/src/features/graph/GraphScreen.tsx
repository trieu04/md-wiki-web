import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useMemo, useState } from 'react';
import { useApi } from '../../lib/api';
import { Card } from '../../ui/Card';
import { Checkbox } from '../../ui/Checkbox';
import { controlState } from '../../ui/FormField';
import { QueryFailure } from '../../ui/QueryFailure';
import { TopBar, type TopBarProps } from '../../ui/TopBar';
import { GraphCanvas } from './GraphCanvas';
import { filterGraph, graphModel, graphSummary, rankedPages, type TopicColour } from './model';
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

/** Global Graph screen (D-256): every readable page and the links between them. */
export function GraphScreen({
  topBar,
  focus,
}: {
  topBar: TopBarProps;
  focus?: string | undefined;
}) {
  const query = useQuery(graphQueryOptions(useApi()));
  const navigate = useNavigate();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const model = useMemo(() => (query.data ? graphModel(query.data) : null), [query.data]);
  const shown = useMemo(
    () => (model ? filterGraph(model, { query: search, hiddenTopics: hidden }) : null),
    [model, search, hidden],
  );
  const list = useMemo(() => (shown ? rankedPages(shown.nodes, shown.matches) : []), [shown]);
  const focusId = focus && model?.nodes.some(({ id }) => id === focus) ? focus : null;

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
            label={`Graph of ${graphSummary(shown.nodes.length, shown.links.length)}. The list beside it names the pages.`}
            onOpen={(node) => void navigate({ href: node.href })}
          />
          <p className="border-t border-divider px-14px py-8px text-12 text-muted">
            Drag a page to move it, drag the background to pan, scroll or use + and − to zoom, 0 to
            fit. Hover a page to highlight its links; click it to open.
          </p>
        </section>
        <aside
          aria-label="Graph filters"
          className="flex min-w-0 max-w-rail-max flex-auto basis-reading-aside flex-col gap-14px"
        >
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
          <Card title={shown.matches ? 'Matching pages' : 'Most linked pages'} header>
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
              <p className="px-18px py-14px text-13 text-muted">No pages match this search.</p>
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
              {shown
                ? graphSummary(shown.nodes.length, shown.links.length)
                : 'Pages and the links between them'}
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
