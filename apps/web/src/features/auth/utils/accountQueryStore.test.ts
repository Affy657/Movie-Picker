import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '@/shared/appVersion';
import { queryKeys } from '@/shared/hooks/queryKeys';
import {
  ACCOUNT_QUERY_STORE_KEY,
  forgetStoredAccountQueries,
  keepAccountQueriesStored,
  restoreAccountQueries,
} from './accountQueryStore';

const member = { userId: 'u1', displayName: 'Alice', isGuest: false };
const watchlist = [{ tmdbId: 603, title: 'Matrix' }];

function signedInClient(): QueryClient {
  const client = new QueryClient();
  client.setQueryData(queryKeys.auth.me, member);
  client.setQueryData(queryKeys.watchlist.list, watchlist);
  return client;
}

function storedCopy(): { version: string; savedAt: number; state: { queries: unknown[] } } {
  return JSON.parse(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY) ?? 'null');
}

function storeNow(client: QueryClient, maxChars?: number): void {
  const stop = keepAccountQueriesStored(client, maxChars);
  client.setQueryData(queryKeys.notifications.unreadCount, { count: 2 });
  vi.advanceTimersByTime(1000);
  stop();
}

describe('account query store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    localStorage.removeItem(ACCOUNT_QUERY_STORE_KEY);
  });

  it('hands the data of a signed-in member over to the next opening of the app', () => {
    storeNow(signedInClient());

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(reopened.getQueryData(queryKeys.auth.me)).toEqual(member);
    expect(reopened.getQueryData(queryKeys.watchlist.list)).toEqual(watchlist);
    expect(reopened.getQueryData(queryKeys.notifications.unreadCount)).toEqual({ count: 2 });
  });

  it('shows the kept data as stale, so the screen asks the server again', () => {
    storeNow(signedInClient());
    vi.setSystemTime(new Date('2026-12-18T18:00:00Z'));

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    const state = reopened.getQueryState(queryKeys.watchlist.list);
    expect(state?.dataUpdatedAt).toBe(new Date('2026-12-18T10:00:00Z').getTime());
  });

  it('keeps only the data of the account, never a film page or a search', () => {
    const client = signedInClient();
    client.setQueryData(queryKeys.movies.details(603), { title: 'Matrix' });
    client.setQueryData(queryKeys.movies.search('matrix', 'fr', undefined, false), []);
    storeNow(client);

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(reopened.getQueryData(queryKeys.movies.details(603))).toBeUndefined();
    expect(
      reopened.getQueryData(queryKeys.movies.search('matrix', 'fr', undefined, false))
    ).toBeUndefined();
  });

  it('keeps every list that belongs to the account', () => {
    const client = signedInClient();
    const accountKeys = [
      queryKeys.myEvents.active,
      queryKeys.watchlist.availability,
      queryKeys.me.followingWatchedMovies(20),
      queryKeys.watched.latest(1),
      queryKeys.groups.mine,
      queryKeys.lists.mine,
      queryKeys.lists.savedMine,
      queryKeys.letterboxd.imports,
    ];
    for (const key of accountKeys) client.setQueryData(key, { kept: key.join('/') });
    storeNow(client);

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    for (const key of accountKeys) {
      expect(reopened.getQueryData(key)).toEqual({ kept: key.join('/') });
    }
  });

  it('keeps nothing for a visitor', () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.auth.me, null);
    client.setQueryData(queryKeys.watchlist.list, watchlist);
    storeNow(client);

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it('keeps nothing for a guest of a night', () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.auth.me, { ...member, isGuest: true });
    storeNow(client);

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it('drops the kept copy as soon as the account is gone from the screen', () => {
    const client = signedInClient();
    const stop = keepAccountQueriesStored(client);
    client.setQueryData(queryKeys.notifications.unreadCount, { count: 2 });
    vi.advanceTimersByTime(1000);
    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).not.toBeNull();

    client.setQueryData(queryKeys.auth.me, null);
    vi.advanceTimersByTime(1000);
    stop();

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it('writes once for a burst of answers', () => {
    const client = signedInClient();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const stop = keepAccountQueriesStored(client);

    client.setQueryData(queryKeys.groups.mine, []);
    client.setQueryData(queryKeys.lists.mine, []);
    client.setQueryData(queryKeys.myEvents.active, []);
    vi.advanceTimersByTime(1000);
    stop();

    expect(setItem.mock.calls.filter(([key]) => key === ACCOUNT_QUERY_STORE_KEY)).toHaveLength(1);
    setItem.mockRestore();
  });

  it('does not write for an answer that is not about the account', () => {
    const client = signedInClient();
    const stop = keepAccountQueriesStored(client);

    client.setQueryData(queryKeys.movies.details(603), { title: 'Matrix' });
    vi.advanceTimersByTime(1000);
    stop();

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it('writes what is pending when the page goes away', () => {
    const client = signedInClient();
    const stop = keepAccountQueriesStored(client);

    client.setQueryData(queryKeys.groups.mine, []);
    globalThis.dispatchEvent(new Event('pagehide'));
    stop();

    expect(storedCopy().version).toBe(APP_VERSION);
  });

  it('keeps working where the page has no window events, as in the prerender', () => {
    vi.stubGlobal('addEventListener', undefined);
    vi.stubGlobal('removeEventListener', undefined);
    const client = signedInClient();

    const stop = keepAccountQueriesStored(client);
    client.setQueryData(queryKeys.groups.mine, []);
    vi.advanceTimersByTime(1000);
    stop();

    expect(storedCopy().version).toBe(APP_VERSION);
  });

  it('leaves out the largest answers when the copy would not fit', () => {
    const client = signedInClient();
    client.setQueryData(
      queryKeys.watchlist.availability,
      Array.from({ length: 200 }, (_, index) => ({ tmdbId: index, offers: 'x'.repeat(50) }))
    );
    storeNow(client, 4000);

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)?.length).toBeLessThanOrEqual(4000);
    expect(reopened.getQueryData(queryKeys.watchlist.availability)).toBeUndefined();
    expect(reopened.getQueryData(queryKeys.watchlist.list)).toEqual(watchlist);
  });

  it('ignores a copy written by another version of the app', () => {
    storeNow(signedInClient());
    localStorage.setItem(
      ACCOUNT_QUERY_STORE_KEY,
      JSON.stringify({ ...storedCopy(), version: '0.0.1' })
    );

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(reopened.getQueryData(queryKeys.watchlist.list)).toBeUndefined();
    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it('ignores a copy older than a week', () => {
    storeNow(signedInClient());
    vi.setSystemTime(new Date('2026-12-25T11:00:00Z'));

    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(reopened.getQueryData(queryKeys.watchlist.list)).toBeUndefined();
    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });

  it.each(['{not json', '"text"', '{"version":"x"}', JSON.stringify({ state: null })])(
    'drops a copy it cannot read: %s',
    (content) => {
      localStorage.setItem(ACCOUNT_QUERY_STORE_KEY, content);

      const reopened = new QueryClient();
      restoreAccountQueries(reopened);

      expect(reopened.getQueryCache().getAll()).toHaveLength(0);
      expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
    }
  );

  it('opens empty when nothing was kept', () => {
    const reopened = new QueryClient();
    restoreAccountQueries(reopened);

    expect(reopened.getQueryCache().getAll()).toHaveLength(0);
  });

  it('forgets the kept copy on demand', () => {
    storeNow(signedInClient());

    forgetStoredAccountQueries();

    expect(localStorage.getItem(ACCOUNT_QUERY_STORE_KEY)).toBeNull();
  });
});
