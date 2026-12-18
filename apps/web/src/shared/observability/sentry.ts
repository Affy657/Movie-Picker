import type { Breadcrumb, BrowserOptions, ErrorEvent } from '@sentry/react';
import { redactSensitiveUrl } from '@/shared/utils/sensitiveUrl';

type StreamedSpan = Parameters<NonNullable<BrowserOptions['beforeSendSpan']>>[0];

type SentryApi = typeof import('./sentrySdk');

let api: SentryApi | null = null;
let loading: Promise<void> | null = null;

const IN_APP_BROWSER_NOISE = /SCDynimacBridge/i;
const SESSION_INTEGRATION = 'BrowserSession';
const IDLE_INIT_TIMEOUT_MS = 3000;
const START_DELAY_AFTER_LOAD_MS = 10000;
const FIRST_INTERACTION_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;

type PendingCapture = { error: unknown; componentStack?: string };
const MAX_CAPTURES_BEFORE_INIT = 20;
const capturedBeforeInit: Array<PendingCapture> = [];

export function shouldDropSentryEvent(event: {
  exception?: { values?: Array<{ value?: string }> };
}): boolean {
  const values = event.exception?.values ?? [];
  return values.some((item) => IN_APP_BROWSER_NOISE.test(item.value ?? ''));
}

function apiHostOrigin(apiUrl: string | undefined): string | null {
  const raw = (apiUrl ?? '').trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

export function sentryTracePropagationTargets(
  apiUrl = import.meta.env.VITE_API_URL,
  apiThroughSite = import.meta.env.VITE_API_THROUGH_SITE
): Array<string> {
  const origin = apiHostOrigin(apiUrl);
  if (!origin) return [];
  return apiThroughSite === 'true' ? [origin, `${globalThis.location.origin}/api/`] : [origin];
}

function redactStringValues(data: Record<string, unknown> | undefined): void {
  if (!data) return;
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string') data[key] = redactSensitiveUrl(value);
  }
}

function scrubRequest(request: ErrorEvent['request']): void {
  if (!request) return;
  delete request.cookies;
  delete request.headers;
  delete request.data;
  if (request.url) request.url = redactSensitiveUrl(request.url);
  if (typeof request.query_string === 'string') {
    request.query_string = redactSensitiveUrl(`?${request.query_string}`).slice(1);
  }
}

export function prepareEvent(event: ErrorEvent): ErrorEvent | null {
  if (shouldDropSentryEvent(event)) return null;
  delete event.user;
  if (event.transaction) event.transaction = redactSensitiveUrl(event.transaction);
  scrubRequest(event.request);
  return event;
}

export function prepareSpan(span: StreamedSpan): StreamedSpan {
  span.name = redactSensitiveUrl(span.name);
  redactStringValues(span.attributes);
  return span;
}

export function prepareBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.message) breadcrumb.message = redactSensitiveUrl(breadcrumb.message);
  redactStringValues(breadcrumb.data);
  return breadcrumb;
}

function sendToSentry(sentry: SentryApi, { error, componentStack }: PendingCapture): void {
  sentry.captureException(
    error,
    componentStack ? { contexts: { react: { componentStack } } } : undefined
  );
}

async function loadAndInit(dsn: string): Promise<void> {
  const Sentry = await import('./sentrySdk');
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production',
    tracesSampleRate: 0.1,
    tracePropagationTargets: sentryTracePropagationTargets(),
    integrations: (defaults) => [
      ...defaults.filter((integration) => integration.name !== SESSION_INTEGRATION),
      Sentry.browserTracingIntegration(),
    ],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      stackFrameVariables: false,
    },
    ignoreErrors: ['SCDynimacBridge'],
    beforeSend: prepareEvent,
    beforeSendSpan: prepareSpan,
    beforeBreadcrumb: prepareBreadcrumb,
  });
  api = Sentry;
  for (const pending of capturedBeforeInit.splice(0)) sendToSentry(Sentry, pending);
}

export function initSentry(): Promise<void> {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (api || !dsn || !import.meta.env.PROD) return Promise.resolve();
  loading ??= loadAndInit(dsn).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

function whenMainThreadIsIdle(start: () => void): void {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(start, { timeout: IDLE_INIT_TIMEOUT_MS });
    return;
  }
  setTimeout(start, 0);
}

function whenPageIsLoaded(callback: () => void): void {
  if (document.readyState === 'complete') {
    callback();
    return;
  }
  window.addEventListener('load', callback, { once: true });
}

function whenUserInteractsOrAfter(delayMs: number, callback: () => void): void {
  let fired = false;
  const fire = (): void => {
    if (fired) return;
    fired = true;
    clearTimeout(timer);
    for (const type of FIRST_INTERACTION_EVENTS) window.removeEventListener(type, fire);
    callback();
  };
  const timer = setTimeout(fire, delayMs);
  for (const type of FIRST_INTERACTION_EVENTS) {
    window.addEventListener(type, fire, { once: true, passive: true });
  }
}

export function scheduleSentryStart(): void {
  const start = (): void => {
    initSentry().catch(() => undefined);
  };
  whenPageIsLoaded(() =>
    whenUserInteractsOrAfter(START_DELAY_AFTER_LOAD_MS, () => whenMainThreadIsIdle(start))
  );
}

export function captureException(error: unknown, componentStack?: string): void {
  if (api) {
    sendToSentry(api, { error, componentStack });
    return;
  }
  capturedBeforeInit.push({ error, componentStack });
  if (capturedBeforeInit.length > MAX_CAPTURES_BEFORE_INIT) capturedBeforeInit.shift();
}
