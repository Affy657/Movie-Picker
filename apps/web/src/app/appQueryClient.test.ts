import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppQueryClient } from '@/app/appQueryClient';
import { queryRetryDelay, shouldRetryQuery } from '@/shared/api/retryPolicy';
import { queryKeys } from '@/shared/hooks/queryKeys';
import {
  ACCOUNT_QUERY_STORE_KEY,
  keepAccountQueriesStored,
} from '@/features/auth/utils/accountQueryStore';

describe('createAppQueryClient', () => {
  afterEach(() => {
    localStorage.removeItem(ACCOUNT_QUERY_STORE_KEY);
  });

  it('retries and spaces the queries with the shared retry policy', () => {
    const queries = createAppQueryClient().getDefaultOptions().queries;

    expect(queries?.retry).toBe(shouldRetryQuery);
    expect(queries?.retryDelay).toBe(queryRetryDelay);
    expect(queries?.refetchOnWindowFocus).toBe(false);
  });

  it('opens with the account data kept by the previous opening of the app', () => {
    const previous = new QueryClient();
    previous.setQueryData(queryKeys.auth.me, { userId: 'u1', isGuest: false });
    const stop = keepAccountQueriesStored(previous);
    previous.setQueryData(queryKeys.groups.mine, [{ id: 'g1' }]);
    globalThis.dispatchEvent(new Event('pagehide'));
    stop();

    const client = createAppQueryClient();

    expect(client.getQueryData(queryKeys.groups.mine)).toEqual([{ id: 'g1' }]);
  });
});
