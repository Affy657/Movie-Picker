import { beforeEach, describe, it, expect, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import {
  letterboxdImport,
  createLetterboxdImportsHandler,
  createLetterboxdSkippedSyncHandler,
  createLetterboxdSyncHandlers,
  letterboxdListReport,
  TEST_API_V1,
} from '@/mocks/handlers';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { queryKeys } from '@/shared/hooks/queryKeys';
import {
  forgetStoredAccountQueries,
  keepAccountQueriesStored,
  restoreAccountQueries,
} from '@/features/auth/utils/accountQueryStore';
import { useLetterboxdAutoSync } from './useLetterboxdAutoSync';
import { server } from '@/mocks/server';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/hooks/useAnalytics', () => ({ useAnalytics: () => ({ track }) }));
vi.mock('@/features/letterboxd/utils/importPolling', () => ({ LETTERBOXD_IMPORT_POLL_MS: 20 }));

beforeEach(() => track.mockClear());

function meBody(letterboxdUsername: string | null, userId = 'u-acc') {
  return buildUserProfile({
    userId,
    displayName: 'Pat',
    emailMasked: 'p***@test.local',
    uiTheme: 'light',
    accentColor: 'default',
    ratingScale: 'five',
    avatarId: 'alpha',
    handle: 'pat',
    bio: null,
    isProfilePublic: true,
    letterboxdUsername,
    letterboxdLastSyncAt: null,
    letterboxdLastSyncError: null,
  });
}

function meHandler(letterboxdUsername: string | null) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(meBody(letterboxdUsername))
  );
}

function Probe() {
  useLetterboxdAutoSync();
  return null;
}

function renderProbe(client = createTestQueryClient()) {
  return render(
    <AppTestProviders client={client}>
      <Probe />
    </AppTestProviders>
  );
}

async function invalidatedAfter(outcome: Parameters<typeof createLetterboxdSyncHandlers>[0]) {
  server.use(meHandler('affy657'), ...createLetterboxdSyncHandlers(outcome));
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  renderProbe(client);
  await waitFor(() => expect(track).toHaveBeenCalled());
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey);
}

describe('useLetterboxdAutoSync', () => {
  it('starts the automatic sync when a username is saved, and measures it once it is over', async () => {
    const starts: boolean[] = [];
    server.use(
      meHandler('affy657'),
      ...createLetterboxdSyncHandlers({ lists: [letterboxdListReport('watchlist')] }, (automatic) =>
        starts.push(automatic)
      )
    );

    renderProbe();

    await waitFor(() =>
      expect(track).toHaveBeenCalledWith('letterboxd_synced', {
        mode: 'auto',
        changed: false,
        pendingChoices: 0,
      })
    );
    expect(starts).toEqual([true]);
  });

  it('refreshes Films vus, the lists and the film pages when Letterboxd changed the films vus', async () => {
    const invalidated = await invalidatedAfter({
      lists: [letterboxdListReport('watched', { added: 2 })],
    });

    expect(invalidated).toContainEqual(queryKeys.watched.all);
    expect(invalidated).toContainEqual(queryKeys.lists.all);
    expect(invalidated).toContainEqual(queryKeys.watchlist.list);
    expect(invalidated).toContainEqual(queryKeys.auth.me);
    expect(invalidated).not.toContainEqual(queryKeys.notifications.inbox);
  });

  it('leaves Films vus alone when Letterboxd changed none of them', async () => {
    const invalidated = await invalidatedAfter({
      lists: [letterboxdListReport('watchlist', { added: 1 })],
    });

    expect(invalidated).toContainEqual(queryKeys.watchlist.list);
    expect(invalidated).not.toContainEqual(queryKeys.watched.all);
  });

  it('refreshes the notifications when films are to be confirmed', async () => {
    const invalidated = await invalidatedAfter({
      lists: [
        letterboxdListReport('watched', {
          pendingChoices: [
            {
              rowIndex: 1,
              title: 'Alien',
              year: '1979',
              letterboxdSlug: null,
              target: 'watched',
              rating: null,
              watchedOn: null,
              candidates: [],
            },
          ],
        }),
      ],
    });

    expect(invalidated).toContainEqual(queryKeys.notifications.inbox);
  });

  it('refreshes the lists once an import of the export file is over, without counting a sync', async () => {
    server.use(meHandler(null));
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    renderProbe(client);
    await waitFor(() => expect(client.getQueryData(queryKeys.auth.me)).toBeTruthy());

    const finished = letterboxdImport({
      kind: 'export',
      lists: [letterboxdListReport('watched', { added: 60 })],
    });
    server.use(createLetterboxdImportsHandler(() => ({ export: finished })));
    act(() =>
      client.setQueryData(queryKeys.letterboxd.imports, {
        sync: null,
        export: { ...finished, status: 'running' },
      })
    );

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.watched.all })
    );
    expect(track).not.toHaveBeenCalled();
  });

  it('refreshes the lists when the import ended while the app was closed', async () => {
    const started = letterboxdImport({
      status: 'running',
      lists: [letterboxdListReport('watched')],
    });
    const closed = createTestQueryClient();
    const stop = keepAccountQueriesStored(closed);
    closed.setQueryData(queryKeys.auth.me, meBody('affy657'));
    closed.setQueryData(queryKeys.watched.all, []);
    closed.setQueryData(queryKeys.letterboxd.imports, { sync: started, export: null });
    globalThis.dispatchEvent(new Event('pagehide'));
    stop();
    server.use(
      meHandler('affy657'),
      createLetterboxdSkippedSyncHandler(),
      createLetterboxdImportsHandler(() => ({
        sync: {
          ...started,
          status: 'succeeded',
          lists: [letterboxdListReport('watched', { added: 10 })],
        },
      }))
    );

    const reopened = restoreAccountQueries(createTestQueryClient());
    forgetStoredAccountQueries();
    renderProbe(reopened);

    await waitFor(() =>
      expect(reopened.getQueryState(queryKeys.watched.all)?.isInvalidated).toBe(true)
    );
  });

  it('syncs the next account signed in without a reload, not only the first one', async () => {
    let starts = 0;
    let serverMe = meBody('affy657');
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(serverMe)),
      createLetterboxdSkippedSyncHandler(() => starts++)
    );
    const client = createTestQueryClient();

    renderProbe(client);
    await waitFor(() => expect(starts).toBe(1));
    await waitFor(() => expect(client.isFetching()).toBe(0));

    act(() => client.setQueryData(queryKeys.auth.me, null));
    serverMe = meBody('other-cinephile', 'u-other');
    act(() => client.setQueryData(queryKeys.auth.me, serverMe));

    await waitFor(() => expect(starts).toBe(2));
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(starts).toBe(2);
  });

  it('leaves a username connected during the session to the sync its window asks for', async () => {
    let starts = 0;
    server.use(
      meHandler(null),
      createLetterboxdSkippedSyncHandler(() => starts++)
    );
    const client = createTestQueryClient();

    renderProbe(client);
    await waitFor(() => expect(client.getQueryData(queryKeys.auth.me)).toBeTruthy());

    act(() => client.setQueryData(queryKeys.auth.me, meBody('affy657')));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(starts).toBe(0);
  });
});
