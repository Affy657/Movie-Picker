import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import {
  prepareBreadcrumb,
  prepareEvent,
  prepareSpan,
  sentryTracePropagationTargets,
  shouldDropSentryEvent,
} from '@/shared/observability/sentry';

describe('token redaction', () => {
  it('masks the tokens of the request URL of an error event', () => {
    const event = {
      type: undefined,
      request: {
        url: 'https://www.movie-picker.fr/reset?token=abc123',
        query_string: 'token=abc123&lang=fr',
      },
    } as ErrorEvent;

    const prepared = prepareEvent(event);

    expect(prepared?.request?.url).toBe('https://www.movie-picker.fr/reset?token=***');
    expect(prepared?.request?.query_string).toBe('token=***&lang=fr');
  });

  it('masks the list invitation token of the page and of the route an error is reported from', () => {
    const event = {
      type: undefined,
      transaction: '/l/7xK2pQ/rejoindre',
      request: { url: 'https://www.movie-picker.fr/l/7xK2pQ/rejoindre' },
    } as ErrorEvent;

    const prepared = prepareEvent(event);

    expect(prepared?.transaction).toBe('/l/***/rejoindre');
    expect(prepared?.request?.url).toBe('https://www.movie-picker.fr/l/***/rejoindre');
  });

  it('masks the list invitation token of the page load span and of the join request span', () => {
    const pageLoad = {
      name: '/l/7xK2pQ/rejoindre',
      is_segment: true,
      attributes: {
        'sentry.segment.name': '/l/7xK2pQ/rejoindre',
        'url.full': 'https://www.movie-picker.fr/l/7xK2pQ/rejoindre',
      },
    } as unknown as Parameters<typeof prepareSpan>[0];
    const join = {
      name: 'POST https://api.movie-picker.fr/api/v1/lists/join/7xK2pQ',
      is_segment: false,
      attributes: { 'url.full': 'https://api.movie-picker.fr/api/v1/lists/join/7xK2pQ' },
    } as unknown as Parameters<typeof prepareSpan>[0];

    expect(prepareSpan(pageLoad)).toMatchObject({
      name: '/l/***/rejoindre',
      attributes: {
        'sentry.segment.name': '/l/***/rejoindre',
        'url.full': 'https://www.movie-picker.fr/l/***/rejoindre',
      },
    });
    expect(prepareSpan(join)).toMatchObject({
      name: 'POST https://api.movie-picker.fr/api/v1/lists/join/***',
      attributes: { 'url.full': 'https://api.movie-picker.fr/api/v1/lists/join/***' },
    });
  });

  it('masks the list invitation token of the navigation and request breadcrumbs', () => {
    const navigation: Breadcrumb = {
      category: 'navigation',
      data: { from: '/l/7xK2pQ/rejoindre', to: '/login?returnTo=%2Fl%2F7xK2pQ%2Frejoindre' },
    };
    const request: Breadcrumb = {
      category: 'fetch',
      type: 'http',
      message: 'GET https://api.movie-picker.fr/api/v1/lists/join/7xK2pQ',
      data: { method: 'GET', url: 'https://api.movie-picker.fr/api/v1/lists/join/7xK2pQ' },
    };

    expect(prepareBreadcrumb(navigation).data).toEqual({
      from: '/l/***/rejoindre',
      to: '/login?returnTo=***',
    });
    const prepared = prepareBreadcrumb(request);
    expect(prepared.message).toBe('GET https://api.movie-picker.fr/api/v1/lists/join/***');
    expect(prepared.data).toEqual({
      method: 'GET',
      url: 'https://api.movie-picker.fr/api/v1/lists/join/***',
    });
  });

  it('masks the group invitation token of the page, of the join request and of their breadcrumbs', () => {
    const event = {
      type: undefined,
      transaction: '/g/7xK2pQ/rejoindre',
      request: { url: 'https://www.movie-picker.fr/g/7xK2pQ/rejoindre' },
    } as ErrorEvent;
    const join = {
      name: 'POST https://api.movie-picker.fr/api/v1/groups/join/7xK2pQ',
      is_segment: false,
      attributes: { 'url.full': 'https://api.movie-picker.fr/api/v1/groups/join/7xK2pQ' },
    } as unknown as Parameters<typeof prepareSpan>[0];
    const navigation: Breadcrumb = {
      category: 'navigation',
      data: { from: '/g/7xK2pQ/rejoindre', to: '/login?returnTo=%2Fg%2F7xK2pQ%2Frejoindre' },
    };

    const prepared = prepareEvent(event);

    expect(prepared?.transaction).toBe('/g/***/rejoindre');
    expect(prepared?.request?.url).toBe('https://www.movie-picker.fr/g/***/rejoindre');
    expect(prepareSpan(join)).toMatchObject({
      name: 'POST https://api.movie-picker.fr/api/v1/groups/join/***',
      attributes: { 'url.full': 'https://api.movie-picker.fr/api/v1/groups/join/***' },
    });
    expect(prepareBreadcrumb(navigation).data).toEqual({
      from: '/g/***/rejoindre',
      to: '/login?returnTo=***',
    });
  });

  it('masks the tokens of a streamed span name and of its string attributes', () => {
    const span = {
      name: '/reset?token=abc123',
      is_segment: true,
      attributes: {
        'url.full': 'https://api.movie-picker.fr/api/v1/x?revenir=secret',
        'http.request.header.referer': 'https://www.movie-picker.fr/reset?token=abc123',
        'http.method': 'GET',
        'http.response.status_code': 200,
      },
    } as unknown as Parameters<typeof prepareSpan>[0];

    const prepared = prepareSpan(span);

    expect(prepared.name).toBe('/reset?token=***');
    expect(prepared.attributes).toEqual({
      'url.full': 'https://api.movie-picker.fr/api/v1/x?revenir=***',
      'http.request.header.referer': 'https://www.movie-picker.fr/reset?token=***',
      'http.method': 'GET',
      'http.response.status_code': 200,
    });
  });

  it('masks the tokens of navigation and request breadcrumbs', () => {
    const navigation: Breadcrumb = {
      category: 'navigation',
      data: { from: '/reset?token=abc123', to: '/login', status_code: 200 },
    };
    const request: Breadcrumb = {
      category: 'fetch',
      type: 'http',
      data: {
        method: 'GET',
        url: 'https://api.movie-picker.fr/api/v1/events/slug/Ab3dE_9xYz?revenir=secret',
        status_code: 200,
      },
    };

    expect(prepareBreadcrumb(navigation).data).toEqual({
      from: '/reset?token=***',
      to: '/login',
      status_code: 200,
    });
    expect(prepareBreadcrumb(request).data).toEqual({
      method: 'GET',
      url: 'https://api.movie-picker.fr/api/v1/events/slug/Ab3dE_9xYz?revenir=***',
      status_code: 200,
    });
  });
});

describe('shouldDropSentryEvent', () => {
  it('discards the bridge injected by the Snapchat in-app browser', () => {
    expect(
      shouldDropSentryEvent({
        exception: { values: [{ value: "Can't find variable: SCDynimacBridge" }] },
      })
    ).toBe(true);
  });

  it('conserve une erreur applicative', () => {
    expect(
      shouldDropSentryEvent({
        exception: { values: [{ value: 'Cannot read properties of undefined' }] },
      })
    ).toBe(false);
  });

  it('keeps an event without exception', () => {
    expect(shouldDropSentryEvent({})).toBe(false);
  });
});

describe('sentryTracePropagationTargets', () => {
  it("extrait l'origine HTTPS de l'API", () => {
    expect(sentryTracePropagationTargets('https://api.movie-picker.fr')).toEqual([
      'https://api.movie-picker.fr',
    ]);
  });

  it('adds https when the scheme is missing', () => {
    expect(sentryTracePropagationTargets('api.movie-picker.fr/v1')).toEqual([
      'https://api.movie-picker.fr',
    ]);
  });

  it('also traces the API reached under the site address', () => {
    expect(sentryTracePropagationTargets('https://api.movie-picker.fr', 'true')).toEqual([
      'https://api.movie-picker.fr',
      `${globalThis.location.origin}/api/`,
    ]);
  });

  it('ignore une URL vide ou invalide', () => {
    expect(sentryTracePropagationTargets('')).toEqual([]);
    expect(sentryTracePropagationTargets('not a url')).toEqual([]);
  });
});

describe('initSentry', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o1.ingest.de.sentry.io/1');
  });

  afterEach(() => {
    vi.doUnmock('./sentrySdk');
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('replays the errors captured before the SDK loaded', async () => {
    const init = vi.fn();
    const captureException = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException,
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const sentry = await import('./sentry');
    const early = new Error('avant le chargement');

    sentry.captureException(early, 'stack');
    expect(captureException).not.toHaveBeenCalled();
    await sentry.initSentry();

    expect(init).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(early, {
      contexts: { react: { componentStack: 'stack' } },
    });
  });

  it('bounds the queue of errors captured before the SDK', async () => {
    const captureException = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init: vi.fn(),
      captureException,
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const sentry = await import('./sentry');

    for (let index = 0; index < 30; index++) sentry.captureException(new Error(`e${index}`));
    await sentry.initSentry();

    expect(captureException).toHaveBeenCalledTimes(20);
    expect((captureException.mock.calls[0]![0] as Error).message).toBe('e10');
  });

  it('does not leave a rejected promise unhandled when the SDK fails to load', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.doMock('./sentrySdk', () => {
      throw new Error('chunk introuvable');
    });
    const sentry = await import('./sentry');

    sentry.scheduleSentryStart();
    window.dispatchEvent(new Event('pointerdown'));
    await new Promise((resolve) => setTimeout(resolve, 50));

    vi.unstubAllGlobals();
    await expect(sentry.initSentry()).rejects.toThrow();
  });

  it('loads the SDK again on the next call after a failed load', async () => {
    const init = vi.fn();
    let attempts = 0;
    vi.doMock('./sentrySdk', () => {
      attempts++;
      if (attempts === 1) {
        throw new TypeError('Failed to fetch dynamically imported module: /assets/sentry.js');
      }
      return {
        init,
        captureException: vi.fn(),
        browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
      };
    });
    const sentry = await import('./sentry');

    await expect(sentry.initSentry()).rejects.toThrow();
    await sentry.initSentry();

    expect(init).toHaveBeenCalledTimes(1);
  });

  it("instrumente la navigation sans envelopper les routes de l'application", async () => {
    const init = vi.fn();
    const browserTracingIntegration = vi.fn(() => ({ name: 'BrowserTracing' }));
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration,
    }));
    const sentry = await import('./sentry');

    await sentry.initSentry();

    const { integrations } = init.mock.calls[0]![0] as {
      integrations: (defaults: Array<{ name: string }>) => Array<{ name: string }>;
    };
    expect(integrations([{ name: 'Breadcrumbs' }])).toEqual([
      { name: 'Breadcrumbs' },
      { name: 'BrowserTracing' },
    ]);
    expect(browserTracingIntegration).toHaveBeenCalledTimes(1);
  });

  it('sends no session before any consent choice, the session integration is left out', async () => {
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const sentry = await import('./sentry');

    await sentry.initSentry();

    const { integrations } = init.mock.calls[0]![0] as {
      integrations: (defaults: Array<{ name: string }>) => Array<{ name: string }>;
    };
    const kept = integrations([
      { name: 'GlobalHandlers' },
      { name: 'BrowserSession' },
      { name: 'Dedupe' },
    ]).map((integration) => integration.name);
    expect(kept).toEqual(['GlobalHandlers', 'Dedupe', 'BrowserTracing']);
  });

  it('scrubs the streamed spans, since the SDK no longer sends transaction events', async () => {
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const sentry = await import('./sentry');

    await sentry.initSentry();

    const options = init.mock.calls[0]![0] as Record<string, unknown>;
    expect(options.beforeSendSpan).toBe(sentry.prepareSpan);
    expect(options).not.toHaveProperty('traceLifecycle');
    expect(options).not.toHaveProperty('beforeSendTransaction');
  });

  it('turns off every personal data collection the SDK enables by default', async () => {
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const sentry = await import('./sentry');

    await sentry.initSentry();

    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          stackFrameVariables: false,
        }),
      })
    );
  });

  it('ne charge le SDK qu’une fois le fil principal libre', async () => {
    vi.useFakeTimers();
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const idle = vi.fn((callback: () => void) => {
      setTimeout(callback, 0);
      return 1;
    });
    vi.stubGlobal('requestIdleCallback', idle);
    const sentry = await import('./sentry');

    sentry.scheduleSentryStart();

    expect(idle).not.toHaveBeenCalled();
    expect(init).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10000);
    expect(idle).toHaveBeenCalledWith(expect.any(Function), { timeout: 3000 });
    await vi.runAllTimersAsync();
    expect(init).toHaveBeenCalledTimes(1);
  });

  it('attend la fin du chargement de la page puis dix secondes avant de guetter le temps libre', async () => {
    vi.useFakeTimers();
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const idle = vi.fn((callback: () => void) => {
      setTimeout(callback, 0);
      return 1;
    });
    vi.stubGlobal('requestIdleCallback', idle);
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    const sentry = await import('./sentry');

    sentry.scheduleSentryStart();

    expect(idle).not.toHaveBeenCalled();
    readyState.mockReturnValue('complete');
    window.dispatchEvent(new Event('load'));
    expect(idle).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9999);
    expect(idle).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(idle).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(init).toHaveBeenCalledTimes(1);
    readyState.mockRestore();
  });

  it('starts the SDK at the first interaction, without waiting for the delay', async () => {
    vi.useFakeTimers();
    const init = vi.fn();
    vi.doMock('./sentrySdk', () => ({
      init,
      captureException: vi.fn(),
      browserTracingIntegration: () => ({ name: 'BrowserTracing' }),
    }));
    const idle = vi.fn((callback: () => void) => {
      setTimeout(callback, 0);
      return 1;
    });
    vi.stubGlobal('requestIdleCallback', idle);
    const sentry = await import('./sentry');

    sentry.scheduleSentryStart();
    expect(idle).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pointerdown'));

    expect(idle).toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(init).toHaveBeenCalledTimes(1);
    const armed = idle.mock.calls.length;
    window.dispatchEvent(new Event('keydown'));
    expect(idle.mock.calls).toHaveLength(armed);
  });
});
