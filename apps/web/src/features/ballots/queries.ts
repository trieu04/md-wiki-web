import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiData, useApi, type ApiClient } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';
import { invalidateCredibility } from '../trust/queries';
import type { BallotInput } from './model';

export function ballotsQueryOptions(api: ApiClient, path: string, anchor: string) {
  return queryOptions({
    queryKey: queryKeys.ballots(path, anchor),
    queryFn: async ({ signal }) =>
      apiData(
        await api.GET('/api/v1/sections/{path}/{anchor}/ballots', {
          params: { path: { path, anchor } },
          signal,
        }),
      ),
  });
}

export function useBallotMutations(path: string) {
  const api = useApi();
  const client = useQueryClient();
  const settle = () => invalidateCredibility(client, path);
  return {
    vote: useMutation({
      mutationFn: async (body: BallotInput) => apiData(await api.POST('/api/v1/ballots', { body })),
      onSettled: settle,
    }),
    withdraw: useMutation({
      mutationFn: async (id: string) =>
        apiData(
          await api.POST('/api/v1/attestations/{id}/withdraw', {
            params: { path: { id } },
            body: { reason: 'Withdrew my vote' },
          }),
        ),
      onSettled: settle,
    }),
  };
}
