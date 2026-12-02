import { buildLinkGraph, graphNeighbourhood } from '@md-wiki/domain';
import type { GraphDto } from '../../features/graph/model';
import { visualTree } from './home-search';
import { visualPage, visualPageTopic } from './reading';

/** Deterministic link graph over the visual pages (D-256): chains per topic plus a few hubs. */
const topics = [
  visualPageTopic,
  ...visualTree.topics.filter(({ id }) => id !== visualPageTopic.id),
];
const names = new Map(topics.map(({ id, name }) => [id, name]));
const pages = topics.flatMap(({ id, pages }) =>
  pages.map(({ path, title }) => ({ path, title, topic: id })),
);
const links = new Map<string, string[]>();
const add = (source: string | undefined, target: string | undefined) => {
  if (!source || !target) return;
  links.set(source, [...(links.get(source) ?? []), target]);
};
for (const [index, topic] of topics.entries()) {
  topic.pages.forEach((page, i) => {
    add(page.path, topic.pages[i + 1]?.path);
    if (i % 3 === 2) add(page.path, topic.pages[0]?.path);
  });
  add(topic.pages[0]?.path, topics[index + 1]?.pages[0]?.path);
}
for (const { path } of visualPageTopic.pages)
  if (path !== visualPage.path) add(visualPage.path, path);
add(visualPage.path, 'missing/page.md');
const full = buildLinkGraph(pages, links);

export function visualGraph(params: URLSearchParams): GraphDto {
  const path = params.get('path');
  const graph = path
    ? (graphNeighbourhood(full, path, Number(params.get('depth') ?? 1)) ?? full)
    : full;
  return {
    nodes: graph.nodes.map(({ topic, ...node }) => ({
      ...node,
      topic: { id: topic, name: names.get(topic) ?? topic },
    })),
    edges: graph.edges.map(({ source, target }) => ({ source, target })),
    unresolved: graph.unresolvedLinks.map(({ source, target }) => ({ source, target })),
  };
}
