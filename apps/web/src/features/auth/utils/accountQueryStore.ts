import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { APP_VERSION } from '@/shared/appVersion';
import { queryKeys } from '@/shared/hooks/queryKeys';
import {
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from '@/shared/utils/safeStorage';

export const ACCOUNT_QUERY_STORE_KEY = 'mp.account-queries';

const KEPT_FOR_MS = 7 * 24 * 60 * 60 * 1000;
const WRITE_DELAY_MS = 1000;
const MAX_STORED_CHARS = 1_500_000;

const ACCOUNT_QUERY_PREFIXES: readonly QueryKey[] = [
  queryKeys.auth.me,
  queryKeys.notifications.unreadCount,
  queryKeys.myEvents.list,
  queryKeys.watchlist.list,
  queryKeys.watchlist.availability,
  queryKeys.me.followingWatchedMoviesAll,
  queryKeys.me.proposedMoviesAll,
  queryKeys.watched.all,
  queryKeys.groups.mine,
  queryKeys.lists.mine,
  queryKeys.lists.savedMine,
  queryKeys.letterboxd.imports,
];

const REFRESHED_ACTIONS = new Set(['success', 'setState']);

type StoredAccountQueries = {
  version: string;
  savedAt: number;
  state: DehydratedState;
};

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return (
    prefix.length <= queryKey.length &&
    prefix.every((part, index) => JSON.stringify(part) === JSON.stringify(queryKey[index]))
  );
}

function isAccountQuery(queryKey: QueryKey): boolean {
  return ACCOUNT_QUERY_PREFIXES.some((prefix) => startsWith(queryKey, prefix));
}

function hasSignedInMember(client: QueryClient): boolean {
  const me = client.getQueryData<{ isGuest?: boolean } | null>(queryKeys.auth.me);
  return me !== null && me !== undefined && me.isGuest !== true;
}

function isStoredAccountQueries(value: unknown): value is StoredAccountQueries {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<StoredAccountQueries>;
  return (
    typeof candidate.version === 'string' &&
    typeof candidate.savedAt === 'number' &&
    typeof candidate.state === 'object' &&
    candidate.state !== null &&
    Array.isArray(candidate.state.queries)
  );
}

function readStoredAccountQueries(): StoredAccountQueries | null {
  const text = safeLocalStorageGet(ACCOUNT_QUERY_STORE_KEY);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return isStoredAccountQueries(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function serializeWithin(stored: StoredAccountQueries, maxChars: number): string | null {
  const queries = stored.state.queries
    .map((query) => ({ query, size: JSON.stringify(query).length }))
    .sort((a, b) => a.size - b.size)
    .map(({ query }) => query);
  for (;;) {
    const text = JSON.stringify({ ...stored, state: { ...stored.state, queries } });
    if (text.length <= maxChars) return text;
    if (queries.length === 0) return null;
    queries.pop();
  }
}

function storeAccountQueries(client: QueryClient, maxChars: number): void {
  if (!hasSignedInMember(client)) {
    forgetStoredAccountQueries();
    return;
  }
  const state = dehydrate(client, {
    shouldDehydrateQuery: (query) =>
      query.state.status === 'success' && isAccountQuery(query.queryKey),
    shouldDehydrateMutation: () => false,
  });
  const text = serializeWithin({ version: APP_VERSION, savedAt: Date.now(), state }, maxChars);
  if (text === null) forgetStoredAccountQueries();
  else safeLocalStorageSet(ACCOUNT_QUERY_STORE_KEY, text);
}

export function forgetStoredAccountQueries(): void {
  safeLocalStorageRemove(ACCOUNT_QUERY_STORE_KEY);
}

export function restoreAccountQueries(client: QueryClient): QueryClient {
  if (safeLocalStorageGet(ACCOUNT_QUERY_STORE_KEY) === null) return client;
  const stored = readStoredAccountQueries();
  const usable =
    stored !== null && stored.version === APP_VERSION && Date.now() - stored.savedAt <= KEPT_FOR_MS;
  if (usable) hydrate(client, stored.state);
  else forgetStoredAccountQueries();
  return client;
}

export function keepAccountQueriesStored(
  client: QueryClient,
  maxChars = MAX_STORED_CHARS
): () => void {
  let pendingWrite: ReturnType<typeof setTimeout> | undefined;
  const write = (): void => {
    pendingWrite = undefined;
    storeAccountQueries(client, maxChars);
  };
  const writeSoon = (): void => {
    pendingWrite ??= setTimeout(write, WRITE_DELAY_MS);
  };
  const writePending = (): void => {
    if (pendingWrite === undefined) return;
    clearTimeout(pendingWrite);
    write();
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (!isAccountQuery(event.query.queryKey)) return;
    if (event.type === 'removed') writeSoon();
    if (event.type === 'updated' && REFRESHED_ACTIONS.has(event.action.type)) writeSoon();
  });
  const listensToPage = typeof globalThis.addEventListener === 'function';
  if (listensToPage) globalThis.addEventListener('pagehide', writePending);
  return () => {
    unsubscribe();
    clearTimeout(pendingWrite);
    if (listensToPage) globalThis.removeEventListener('pagehide', writePending);
  };
}
