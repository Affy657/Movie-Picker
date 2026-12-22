/// <reference lib="webworker" />
import { matchPrecache, precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { PRERENDERED_ROUTES } from '@/app/prerenderRoutes';
import { ROUTES } from '@/app/routes';
import { readPushedNotification } from '@/shared/pwa/pushPayload';
import { countOneMoreOnAppBadge } from '@/shared/pwa/appBadge';

declare const self: ServiceWorkerGlobalScope;

const RETIRED_CACHES = ['api-cache-v2', 'tmdb-images-v2', 'showcase-cache-v1'];

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([self.clients.claim(), ...RETIRED_CACHES.map((name) => caches.delete(name))])
  );
});

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.origin !== self.location.origin) return;
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

const PUBLIC_SHOWCASE_PATHS = new Set(['/api/v1/movies/showcase', '/api/v1/movies/collections']);

registerRoute(
  ({ url }) => PUBLIC_SHOWCASE_PATHS.has(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'showcase-cache-v2',
    plugins: [
      new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 60 * 60 * 6 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

function corsRequestWithoutCredentials({ request }: { request: Request }): Promise<Request> {
  return Promise.resolve(new Request(request.url, { mode: 'cors', credentials: 'omit' }));
}

function uncachedNetworkFetch({ request }: { request: Request }): Promise<Response> {
  return fetch(request);
}

registerRoute(
  ({ url }) => url.hostname === 'image.tmdb.org',
  new CacheFirst({
    cacheName: 'tmdb-images-v3',
    plugins: [
      { requestWillFetch: corsRequestWithoutCredentials, handlerDidError: uncachedNetworkFetch },
      new ExpirationPlugin({
        maxEntries: 300,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        purgeOnQuotaError: true,
      }),
      new CacheableResponsePlugin({ statuses: [200] }),
    ],
  })
);

const OFFLINE_SHELL_URL = '/index.html';
const DOCUMENT_TIMEOUT_SECONDS = 2;
const HOSTING_ONLY_ROUTES = new Set<string>(PRERENDERED_ROUTES);
const RECAP_DOCUMENT_PREFIX = ROUTES.nightRecap('');

function servedOnlyByHosting(pathname: string): boolean {
  const route = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return HOSTING_ONLY_ROUTES.has(route) || route.startsWith(RECAP_DOCUMENT_PREFIX);
}

registerRoute(
  ({ request, url }) => request.mode === 'navigate' && !servedOnlyByHosting(url.pathname),
  new NetworkOnly({
    networkTimeoutSeconds: DOCUMENT_TIMEOUT_SECONDS,
    plugins: [{ handlerDidError: () => matchPrecache(OFFLINE_SHELL_URL) }],
  })
);

self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = readPushedNotification(event.data.json());
  if (!data) return;

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, {
        body: data.body,
        icon: '/icons/clap-192x192.png',
        badge: '/icons/clap-64x64.png',
        tag: data.tag,
        data: data.url ? { url: data.url } : undefined,
      }),
      countOneMoreOnAppBadge({ navigator: self.navigator, caches: self.caches }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl: string | undefined = (event.notification.data as { url?: string } | undefined)?.url;
  if (!rawUrl) return;

  let safeUrl: string;
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) return;
    safeUrl = parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      const target = new URL(safeUrl, self.location.origin);
      const match = clientList.find((c) => new URL(c.url).pathname === target.pathname);
      if (!match) return self.clients.openWindow(safeUrl);
      return Promise.resolve(match.focus()).then((focused) => {
        const client = focused ?? match;
        const current = new URL(client.url);
        if (current.search === target.search && current.hash === target.hash) return client;
        return client.navigate(safeUrl).catch(() => client);
      });
    })
  );
});
