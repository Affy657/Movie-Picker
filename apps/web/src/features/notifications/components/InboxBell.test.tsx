import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import InboxBell from '@/features/notifications/components/InboxBell';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  removeVibrate,
  restoreElementAnimate,
  stubElementAnimate,
  stubVibrate,
} from '@/test-utils/motion';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { ROUTES } from '@/app/routes';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { server } from '@/mocks/server';

const UNREAD_COUNT_URL = `${TEST_API_V1}/notifications/inbox/unread-count`;

function renderBell(client = createTestQueryClient()) {
  return render(
    <AppTestProviders client={client}>
      <MemoryRouter>
        <InboxBell />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('InboxBell (MSW)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('affiche un lien vers la page notifications sans badge quand inbox vide', async () => {
    server.use(
      authMeGuestHandler,
      http.get(UNREAD_COUNT_URL, () =>
        apiJson<'NotificationUnreadCountResponse'>({ unreadCount: 0 })
      )
    );

    renderBell();

    const link = await screen.findByRole('link', { name: /notifications/i });
    expect(link).toHaveAttribute('href', ROUTES.notifications);
    expect(screen.queryByText(/\d+/)).not.toBeInTheDocument();
  });

  it('affiche un badge avec le nombre de non lus', async () => {
    server.use(
      authMeGuestHandler,
      http.get(UNREAD_COUNT_URL, () =>
        apiJson<'NotificationUnreadCountResponse'>({ unreadCount: 4 })
      )
    );

    renderBell();

    expect(await screen.findByText('4')).toBeInTheDocument();
  });

  it('puts the unread count on the icon of the installed app, and clears it at zero', async () => {
    const setAppBadge = vi.fn(async () => undefined);
    const clearAppBadge = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, setAppBadge, clearAppBadge });
    let unreadCount = 3;
    server.use(
      authMeGuestHandler,
      http.get(UNREAD_COUNT_URL, () => apiJson<'NotificationUnreadCountResponse'>({ unreadCount }))
    );

    const { unmount } = renderBell();
    await vi.waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(3));
    unmount();

    unreadCount = 0;
    renderBell();
    await vi.waitFor(() => expect(clearAppBadge).toHaveBeenCalledOnce());
  });

  it('shows 9+ when the unread count exceeds 9', async () => {
    server.use(
      authMeGuestHandler,
      http.get(UNREAD_COUNT_URL, () =>
        apiJson<'NotificationUnreadCountResponse'>({ unreadCount: 12 })
      )
    );

    renderBell();

    expect(await screen.findByText('9+')).toBeInTheDocument();
  });

  it('reads the counter route and leaves the list to the notifications page', async () => {
    let listRequests = 0;
    server.use(
      authMeGuestHandler,
      http.get(UNREAD_COUNT_URL, () =>
        apiJson<'NotificationUnreadCountResponse'>({ unreadCount: 2 })
      ),
      http.get(`${TEST_API_V1}/notifications/inbox`, () => {
        listRequests += 1;
        return apiJson<'NotificationInboxResponse'>({ items: [], unreadCount: 2, hasMore: false });
      })
    );

    renderBell();

    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(listRequests).toBe(0);
  });

  it('keeps its query under the inbox key, so reading a notification refreshes the badge', () => {
    const { inbox, unreadCount } = queryKeys.notifications;

    expect(unreadCount.slice(0, inbox.length)).toEqual([...inbox]);
  });

  describe('when a notification arrives', () => {
    afterEach(() => {
      restoreElementAnimate();
      removeVibrate();
    });

    function unreadCountAnswers(count: number) {
      server.use(
        authMeGuestHandler,
        http.get(UNREAD_COUNT_URL, () =>
          apiJson<'NotificationUnreadCountResponse'>({ unreadCount: count })
        )
      );
    }

    it('stays still when the page opens on unread notifications', async () => {
      const animate = stubElementAnimate();
      stubMatchMedia(false);
      unreadCountAnswers(2);

      renderBell();

      expect(await screen.findByText('2')).toBeInTheDocument();
      expect(animate).not.toHaveBeenCalled();
    });

    it('swings the bell and pops the badge in, without vibrating the phone', async () => {
      const animate = stubElementAnimate();
      stubMatchMedia(false);
      const vibrate = stubVibrate();
      unreadCountAnswers(0);
      const client = createTestQueryClient();
      renderBell(client);
      const link = await screen.findByRole('link', { name: /notifications/i });
      await waitFor(() =>
        expect(client.getQueryData(queryKeys.notifications.unreadCount)).toEqual({ unreadCount: 0 })
      );
      expect(animate).not.toHaveBeenCalled();

      act(() => {
        client.setQueryData(queryKeys.notifications.unreadCount, { unreadCount: 1 });
      });
      await screen.findByText('1');

      const animated = animate.mock.contexts as Element[];
      expect(animated).toContain(link.querySelector('svg'));
      expect(animated).toContain(screen.getByText('1').parentElement);
      expect(vibrate).not.toHaveBeenCalled();
    });

    it('stays still when the count goes down', async () => {
      const animate = stubElementAnimate();
      stubMatchMedia(false);
      unreadCountAnswers(3);
      const client = createTestQueryClient();
      renderBell(client);
      await screen.findByText('3');
      expect(animate).not.toHaveBeenCalled();

      act(() => {
        client.setQueryData(queryKeys.notifications.unreadCount, { unreadCount: 1 });
      });
      await screen.findByText('1');

      expect(animate).not.toHaveBeenCalled();
    });
  });
});
