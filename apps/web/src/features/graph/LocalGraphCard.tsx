import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useApi } from '../../lib/api';
import { Card } from '../../ui/Card';
import { PillToggle } from '../../ui/PillToggle';
import { QueryFailure } from '../../ui/QueryFailure';
import { GraphCanvas } from './GraphCanvas';
import { filterGraph, graphHref, graphModel, graphSummary, localLinks } from './model';
import { graphQueryOptions } from './queries';

const linkClass = 'text-13 text-accent underline hover:text-accent-hover';

/** F-03 rail: the page and its neighbours at depth 1 or 2 (D-256). */
export function LocalGraphCard({ path }: { path: string }) {
  const [depth, setDepth] = useState<1 | 2>(1);
  // Keep the drawing while the other depth loads.
  const query = useQuery({
    ...graphQueryOptions(useApi(), { path, depth }),
    placeholderData: keepPreviousData,
  });
  const navigate = useNavigate();
  // The rail keeps to real pages: no ghost nodes for unresolved links (D-258).
  const model = useMemo(
    () =>
      query.data
        ? filterGraph(graphModel(query.data), { query: '', hiddenTopics: new Set() })
        : null,
    [query.data],
  );
  const links = useMemo(
    () => (query.data ? localLinks(query.data, path) : null),
    [query.data, path],
  );
  const toggles = (
    <div role="group" aria-label="Link depth" className="flex gap-4px">
      {([1, 2] as const).map((value) => (
        <PillToggle
          key={value}
          pressed={depth === value}
          aria-label={`${String(value)} ${value === 1 ? 'step' : 'steps'}`}
          onClick={() => {
            setDepth(value);
          }}
        >
          {value}
        </PillToggle>
      ))}
    </div>
  );
  if (query.isPending) return <Card title="Linked pages" state={{ type: 'loading' }} />;
  if (query.isError && !query.data)
    return (
      <section aria-label="Linked pages" className="flex flex-col gap-10px">
        <QueryFailure
          error={query.error}
          retry={() => void query.refetch()}
          busy={query.isFetching}
        />
      </section>
    );
  if (!model || !links) return null;
  return (
    <section
      aria-label="Linked pages"
      className="flex flex-col gap-10px rounded-12 border border-edge bg-surface px-18px py-16px"
    >
      <div className="flex flex-wrap items-center justify-between gap-8px">
        <h2 className="text-15 font-bold">Linked pages</h2>
        {!links.lone && toggles}
      </div>
      {links.lone ? (
        <p className="text-13 text-muted">No links to or from this page yet.</p>
      ) : (
        <>
          <GraphCanvas
            className="aspect-square w-full rounded-8 border border-divider"
            nodes={model.nodes}
            links={model.links}
            focusId={path}
            pinFocus
            label={`Pages within ${String(depth)} ${depth === 1 ? 'link' : 'links'} of this page: ${graphSummary(model.nodes.length, model.links.length)}.`}
            onOpen={(node, { newTab }) => {
              if (newTab) window.open(node.href, '_blank', 'noopener');
              else void navigate({ href: node.href });
            }}
          />
          <p className="text-12 text-muted">{links.summary}</p>
          {[
            { title: 'Links to', items: links.outgoing },
            { title: 'Linked from', items: links.incoming },
          ].map(({ title, items }) =>
            items.length ? (
              <div key={title} className="flex flex-col gap-4px">
                <h3 className="text-12 font-semibold text-muted">{title}</h3>
                <ul className="flex flex-col gap-2px">
                  {items.map((item) => (
                    <li key={item.path}>
                      <Link to={item.href} className={linkClass}>
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </>
      )}
      <Link to={graphHref(path)} className={`${linkClass} self-start font-medium`}>
        Open in the full graph
      </Link>
    </section>
  );
}
