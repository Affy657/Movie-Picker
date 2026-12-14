import { describe, expect, it, vi } from 'vitest';
import { countOneMoreOnAppBadge, showOnAppBadge, type AppBadgeHost } from './appBadge';

function memoryCaches(): CacheStorage {
  const stored = new Map<string, string>();
  const cache = {
    match: vi.fn(async (key: string) => {
      const body = stored.get(key);
      return body === undefined ? undefined : new Response(body);
    }),
    put: vi.fn(async (key: string, response: Response) => {
      stored.set(key, await response.text());
    }),
  };
  return { open: vi.fn(async () => cache) } as unknown as CacheStorage;
}

function hostWithoutBadging(): AppBadgeHost {
  return { navigator: {}, caches: memoryCaches() };
}

function hostWithBadging(caches: CacheStorage = memoryCaches()) {
  const setAppBadge = vi.fn(async () => undefined);
  const clearAppBadge = vi.fn(async () => undefined);
  const host: AppBadgeHost = { navigator: { setAppBadge, clearAppBadge }, caches };
  return { host, setAppBadge, clearAppBadge };
}

describe('showOnAppBadge', () => {
  it('shows the unread count on the icon of the installed app', async () => {
    const { host, setAppBadge } = hostWithBadging();

    await showOnAppBadge(host, 3);

    expect(setAppBadge).toHaveBeenCalledWith(3);
  });

  it('clears the icon once nothing is left unread', async () => {
    const { host, clearAppBadge, setAppBadge } = hostWithBadging();

    await showOnAppBadge(host, 0);

    expect(clearAppBadge).toHaveBeenCalledOnce();
    expect(setAppBadge).not.toHaveBeenCalled();
  });

  it('does nothing in a browser without badging', async () => {
    await expect(showOnAppBadge(hostWithoutBadging(), 2)).resolves.toBeUndefined();
  });

  it('stays quiet when the system refuses the badge', async () => {
    const { host, setAppBadge } = hostWithBadging();
    setAppBadge.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));

    await expect(showOnAppBadge(host, 2)).resolves.toBeUndefined();
  });
});

describe('countOneMoreOnAppBadge', () => {
  it('adds a notification that arrives with the app closed to the last count the app showed', async () => {
    const caches = memoryCaches();
    const { host, setAppBadge } = hostWithBadging(caches);
    await showOnAppBadge(host, 2);

    await countOneMoreOnAppBadge(host);
    await countOneMoreOnAppBadge(host);

    expect(setAppBadge).toHaveBeenLastCalledWith(4);
  });

  it('starts from one when the app never showed a count on this device', async () => {
    const { host, setAppBadge } = hostWithBadging();

    await countOneMoreOnAppBadge(host);

    expect(setAppBadge).toHaveBeenCalledWith(1);
  });

  it('keeps counting without a cache, from one', async () => {
    const { host, setAppBadge } = hostWithBadging();
    const broken = {
      ...host,
      caches: { open: vi.fn(async () => Promise.reject(new Error('quota'))) },
    };

    await countOneMoreOnAppBadge(broken as unknown as AppBadgeHost);

    expect(setAppBadge).toHaveBeenCalledWith(1);
  });
});
