import { queryOptions } from '@tanstack/react-query';
import { apiData, type ApiClient } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

/** `GET /wiki/graph` (D-256): the whole wiki, or a page's neighbourhood at depth 1–2. */
export function graphQueryOptions(api: ApiClient, local?: { path: string; depth: 1 | 2 }) {
  return queryOptions({
    queryKey: queryKeys.graph(local ?? {}),
    queryFn: async ({ signal }) =>
      apiData(
        await api.GET('/api/v1/wiki/graph', {
          params: { query: local ? { path: local.path, depth: local.depth } : {} },
          signal,
        }),
      ),
  });
}
