type BadgingNavigator = {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export type AppBadgeHost = {
  readonly navigator: BadgingNavigator;
  readonly caches?: CacheStorage;
};

const BADGE_CACHE = 'mp-app-badge';
const BADGE_COUNT_KEY = '/app-badge-count';

async function readShownCount(host: AppBadgeHost): Promise<number> {
  if (!host.caches) return 0;
  try {
    const cache = await host.caches.open(BADGE_CACHE);
    const stored = await cache.match(BADGE_COUNT_KEY);
    const count = Number(await stored?.text());
    return Number.isInteger(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

async function rememberShownCount(host: AppBadgeHost, count: number): Promise<void> {
  if (!host.caches) return;
  try {
    const cache = await host.caches.open(BADGE_CACHE);
    await cache.put(BADGE_COUNT_KEY, new Response(String(count)));
  } catch {
    return;
  }
}

async function paintBadge(host: AppBadgeHost, count: number): Promise<void> {
  const { setAppBadge, clearAppBadge } = host.navigator;
  if (!setAppBadge || !clearAppBadge) return;
  try {
    await (count > 0
      ? setAppBadge.call(host.navigator, count)
      : clearAppBadge.call(host.navigator));
  } catch {
    return;
  }
}

export async function showOnAppBadge(host: AppBadgeHost, count: number): Promise<void> {
  await rememberShownCount(host, count);
  await paintBadge(host, count);
}

export async function countOneMoreOnAppBadge(host: AppBadgeHost): Promise<void> {
  await showOnAppBadge(host, (await readShownCount(host)) + 1);
}

function browserAppBadgeHost(): AppBadgeHost {
  return {
    navigator: navigator as BadgingNavigator,
    caches: typeof caches === 'undefined' ? undefined : caches,
  };
}

export function syncAppBadge(count: number): Promise<void> {
  return showOnAppBadge(browserAppBadgeHost(), count);
}
