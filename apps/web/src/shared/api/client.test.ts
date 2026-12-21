import { afterEach, describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import {
  apiBaseUrl,
  apiPath,
  apiUrl,
  publicImageUrl,
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchApi,
  onUnauthorizedResponse,
  SLOW_REQUEST_TIMEOUT_MS,
} from '@/shared/api/client';
import { ApiError } from '@/shared/api/apiError';
import {
  rateLimitCooldownUntil,
  resetRateLimitCooldownForTests,
} from '@/shared/api/rateLimitCooldown';
import { loadLocale } from '@/shared/i18n/locales';
import { fr } from '@/shared/i18n/locales/fr';
import { en } from '@/shared/i18n/locales/en';

describe('apiUrl', () => {
  it('prefixes with the base, the /api/v1 version, and forms a valid path', () => {
    expect(apiUrl('/events')).toMatch(/^https?:\/\/.+\/api\/v1\/events$/);
    expect(apiUrl('events')).toMatch(/\/api\/v1\/events$/);
    expect(apiUrl('/health')).toMatch(/\/health$/);
  });

  it('reaches the readiness probe outside the /api/v1 version', () => {
    expect(apiUrl('/health/ready')).toMatch(/^https?:\/\/[^/]+\/health\/ready$/);
  });
});

describe('apiBaseUrl', () => {
  it('is the base every API address starts with, without a trailing slash', () => {
    expect(apiBaseUrl()).toMatch(/^https?:\/\/[^/]+$/);
    expect(apiUrl('/health')).toBe(`${apiBaseUrl()}/health`);
  });
});

describe('apiPath', () => {
  it('joins the segments into an absolute path', () => {
    expect(apiPath('events', 'Ab3dE_9xYz', 'movies', 42)).toBe('/events/Ab3dE_9xYz/movies/42');
  });

  it('encodes every character that would move the path, query or fragment boundary', () => {
    expect(apiPath('events', 'a?b', 'wheel')).toBe('/events/a%3Fb/wheel');
    expect(apiPath('events', 'a#b')).toBe('/events/a%23b');
    expect(apiPath('events', '../users/me')).toBe('/events/..%2Fusers%2Fme');
    expect(apiPath('events', 'a\r\nb')).toBe('/events/a%0D%0Ab');
    expect(apiPath('events', '100%')).toBe('/events/100%25');
  });

  it('refuses a segment the URL parser would drop or collapse into its parent', () => {
    expect(() => apiPath('events', '..', 'movies')).toThrow(new Error('Invalid API path segment'));
    expect(() => apiPath('events', '.')).toThrow(new Error('Invalid API path segment'));
    expect(() => apiPath('events', '', 'movies')).toThrow(new Error('Invalid API path segment'));
  });

  it('keeps a segment that only contains dots among other characters', () => {
    expect(apiPath('events', '...', 'movies', 'a.b')).toBe('/events/.../movies/a.b');
    expect(apiPath('events', '.x', 'movies', 0)).toBe('/events/.x/movies/0');
  });
});

function hangingFetch(abortError: unknown) {
  return (_url: string, init: RequestInit): Promise<Response> =>
    new Promise((_resolve, reject) => {
      if (init.signal?.aborted) {
        reject(abortError);
        return;
      }
      init.signal?.addEventListener('abort', () => reject(abortError));
    });
}

describe('fetchApi deadline', () => {
  const abortErr = new DOMException('The operation was aborted', 'AbortError');

  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn(hangingFetch(abortErr)) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function settledAfter<T>(pending: Promise<T>, ms: number): Promise<unknown> {
    const outcome = pending.then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    );
    await vi.advanceTimersByTimeAsync(ms);
    return outcome;
  }

  it('gives up on a request that hangs, in the words of the interface', async () => {
    const outcome = settledAfter(fetchApi('/events'), DEFAULT_REQUEST_TIMEOUT_MS);

    await expect(outcome).resolves.toEqual({ error: expect.any(ApiError) });
    const { error } = (await outcome) as { error: ApiError };
    expect(error.code).toBe(0);
    expect(error.reason).toBe('request_timeout');
    expect(error.message).toBe(fr.errors.api.timeout);
  });

  it('leaves a request alive until its deadline', async () => {
    const settled = vi.fn();
    fetchApi('/events').then(settled, settled);

    await vi.advanceTimersByTimeAsync(DEFAULT_REQUEST_TIMEOUT_MS - 1);

    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('gives a slow route the longer deadline it asks for', async () => {
    const settled = vi.fn();
    fetchApi('/events', { timeoutMs: SLOW_REQUEST_TIMEOUT_MS }).then(settled, settled);

    await vi.advanceTimersByTimeAsync(DEFAULT_REQUEST_TIMEOUT_MS);

    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SLOW_REQUEST_TIMEOUT_MS - DEFAULT_REQUEST_TIMEOUT_MS);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('stays an abort when the caller gives up first', async () => {
    const controller = new AbortController();
    const pending = fetchApi('/events', { signal: controller.signal });

    controller.abort();

    await expect(pending).rejects.toBe(abortErr);
  });

  it('never sends a write twice, the failure is the end of it', async () => {
    const outcome = settledAfter(
      fetchApi('/events', { method: 'POST', body: '{}' }),
      DEFAULT_REQUEST_TIMEOUT_MS * 3
    );

    await outcome;

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('covers the body too, a response can stall half way', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: () => hangingFetch(abortErr)('', init),
        })
    );

    const outcome = settledAfter(fetchApi('/events'), DEFAULT_REQUEST_TIMEOUT_MS);

    await expect(outcome).resolves.toMatchObject({ error: { reason: 'request_timeout' } });
  });

  it('leaves no timer and no listener behind once the answer is in', async () => {
    const controller = new AbortController();
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve('{}'),
    });

    await fetchApi('/events', { signal: controller.signal });

    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});

describe('fetchApi', () => {
  beforeAll(async () => {
    await loadLocale('fr');
    await loadLocale('en');
  });

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    localStorage.setItem('moviepicker-locale', 'fr');
    resetRateLimitCooldownForTests();
  });

  it('translates a known reason code into the preferred locale, with its params', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({
            error: 'Limit of 3 proposal(s) per participant reached',
            code: 409,
            reason: 'proposal_limit_reached',
            params: { max: 3 },
          })
        ),
    });
    await expect(fetchApi('/events/slug/x')).rejects.toMatchObject({
      code: 409,
      reason: 'proposal_limit_reached',
      params: { max: 3 },
      message: fr.apiErrors.proposal_limit_reached.replace('{{max}}', '3'),
    });
  });

  it('inserts a reason param holding replacement patterns verbatim', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({
            error: 'A template named Tom $& Jerry already exists',
            code: 409,
            reason: 'event_template_name_taken',
            params: { name: 'Tom $& Jerry' },
          })
        ),
    });
    await expect(fetchApi('/users/me/event-templates')).rejects.toMatchObject({
      message: fr.apiErrors.event_template_name_taken.split('{{name}}').join('Tom $& Jerry'),
    });
  });

  it('follows the locale switch and keeps the server text for an unknown reason', async () => {
    localStorage.setItem('moviepicker-locale', 'en');
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({ error: 'Movie night not found', code: 404, reason: 'event_not_found' })
        ),
    });
    await expect(fetchApi('/events/slug/x')).rejects.toMatchObject({
      message: en.apiErrors.event_not_found,
    });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({ error: 'Something specific', code: 400, reason: 'brand_new_code' })
        ),
    });
    await expect(fetchApi('/events/slug/x')).rejects.toMatchObject({
      message: 'Something specific',
      reason: 'brand_new_code',
    });
  });

  it('a 4xx response returns an ApiError with message and code', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(JSON.stringify({ error: 'Soirée introuvable' })),
    });
    try {
      await fetchApi('/events/slug/x');
      expect.fail('fetchApi aurait dû lever');
    } catch (e) {
      expect(ApiError.is(e)).toBe(true);
      if (ApiError.is(e)) {
        expect(e.message).toBe('Soirée introuvable');
        expect(e.code).toBe(404);
      }
    }
  });

  it('a 4xx response carries the business reason when the server gives one', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({ error: 'Limite atteinte.', code: 409, reason: 'vote-limit-reached' })
        ),
    });
    await expect(fetchApi('/events/slug/x')).rejects.toMatchObject({
      code: 409,
      reason: 'vote-limit-reached',
    });
  });

  it('reads a problem+json error and words it by status, never with its English title', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ 'content-type': 'application/problem+json; charset=utf-8' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({ title: 'Service Unavailable', status: 503, traceId: '00-abc-01' })
        ),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      code: 503,
      message: fr.errors.api.unavailable,
    });
  });

  it('translates the business reason carried by a problem+json error', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      headers: new Headers({ 'content-type': 'application/problem+json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({
            title: 'Conflict',
            status: 409,
            reason: 'proposal_limit_reached',
            params: { max: 3 },
          })
        ),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      reason: 'proposal_limit_reached',
      message: fr.apiErrors.proposal_limit_reached.replace('{{max}}', '3'),
    });
  });

  it('words a body over the server limit as too large, not as invalid input', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 413,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({
            error: 'Request body too large. The max request body size is 1048576 bytes.',
            code: 413,
            reason: 'request_too_large',
          })
        ),
    });
    await expect(fetchApi('/letterboxd/confirm', { method: 'POST' })).rejects.toMatchObject({
      code: 413,
      reason: 'request_too_large',
      message: fr.apiErrors.request_too_large,
    });
    expect(fr.apiErrors.request_too_large).not.toBe(fr.apiErrors.validation_failed);
  });

  it('words an error without body by its status rather than an empty status text', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: '',
      headers: new Headers(),
      text: () => Promise.resolve(''),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      code: 502,
      message: fr.errors.api.server,
    });
  });

  it('carries the Retry-After delay given in seconds', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ 'content-type': 'application/json', 'retry-after': '12' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({ error: 'Too many requests', code: 429, reason: 'rate_limited' })
        ),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      code: 429,
      retryAfterMs: 12_000,
      message: 'Trop de requêtes. Réessayez dans 12 s.',
    });
  });

  it('tells the session listeners about every 401, whatever the caller', async () => {
    const listener = vi.fn();
    const unsubscribe = onUnauthorizedResponse(listener);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(JSON.stringify({ reason: 'unauthorized' })),
    });
    try {
      await expect(fetchApi('/events')).rejects.toMatchObject({ code: 401 });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/events$/));
    } finally {
      unsubscribe();
    }
  });

  it('keeps the session listeners out of the other failures', async () => {
    const listener = vi.fn();
    const unsubscribe = onUnauthorizedResponse(listener);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 403,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(JSON.stringify({ reason: 'forbidden' })),
    });
    try {
      await expect(fetchApi('/events')).rejects.toMatchObject({ code: 403 });
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('words a long Retry-After in minutes', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ 'content-type': 'application/json', 'retry-after': '290' }),
      text: () => Promise.resolve(JSON.stringify({ reason: 'rate_limited' })),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      message: 'Trop de requêtes. Réessayez dans 5 min.',
    });
  });

  it('holds the retry buttons back for the delay a 429 asks for', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ 'content-type': 'application/json', 'retry-after': '30' }),
      text: () => Promise.resolve(JSON.stringify({ reason: 'rate_limited' })),
    });
    try {
      await expect(fetchApi('/events')).rejects.toMatchObject({ code: 429 });
      expect(rateLimitCooldownUntil()).toBe(1_030_000);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('words a platform error page as a temporary unavailability', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ 'content-type': 'text/html; charset=UTF-8' }),
      text: () => Promise.resolve('<html><body>Service Unavailable</body></html>'),
    });
    await expect(fetchApi('/events')).rejects.toMatchObject({
      code: 503,
      message: fr.errors.api.unavailable,
    });
  });

  it('carries the Retry-After delay given as an HTTP date', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-23T12:00:00Z'));
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ 'retry-after': 'Wed, 23 Sep 2026 12:00:30 GMT' }),
      text: () => Promise.resolve(''),
    });
    try {
      await expect(fetchApi('/events')).rejects.toMatchObject({ retryAfterMs: 30_000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a 5xx response returns an error', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(JSON.stringify({ error: 'Internal error' })),
    });
    await expect(fetchApi('/events')).rejects.toThrow();
  });

  it('body HTML renvoie une erreur explicite', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'text/html' }),
      text: () => Promise.resolve('<html>Not Found</html>'),
    });
    await expect(fetchApi('/events')).rejects.toThrow(/HTML/);
  });

  it('a network error returns a dedicated message', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new TypeError('fetch failed')
    );
    await expect(fetchApi('/events')).rejects.toThrow(/API|connexion|impossible/i);
  });

  it('words a connection dropped while the body is read as a network error', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.reject(new TypeError('Load failed')),
    });
    const failure = fetchApi('/events');
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ code: 0 });
    await expect(failure).rejects.toThrow(/API|connexion|impossible/i);
  });

  function responseWhoseBodyBreaks(status: number, readFailure: unknown): Response {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(readFailure);
      },
    });
    return new Response(body, {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }

  it.each([
    { status: 401, message: fr.errors.generic },
    { status: 409, message: fr.errors.generic },
    { status: 503, message: fr.errors.api.unavailable },
  ])(
    'keeps the status $status of an error response whose body breaks while it is read',
    async ({ status, message }) => {
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        responseWhoseBodyBreaks(status, new TypeError('Load failed'))
      );
      const failure = fetchApi('/events');
      await expect(failure).rejects.toBeInstanceOf(ApiError);
      await expect(failure).rejects.toMatchObject({ code: status, message });
    }
  );

  it('lets an abort during the read of an error body through as an AbortError', async () => {
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      responseWhoseBodyBreaks(401, abortErr)
    );
    await expect(fetchApi('/events')).rejects.toBe(abortErr);
  });

  it('still words a broken body of a successful response as a network error', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      responseWhoseBodyBreaks(200, new TypeError('Load failed'))
    );
    await expect(fetchApi('/events')).rejects.toMatchObject({ code: 0 });
  });

  it('lets an abort during the body read through as an AbortError', async () => {
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.reject(abortErr),
    });
    await expect(fetchApi('/events')).rejects.toBe(abortErr);
  });

  it('a 200 JSON response with an empty body returns undefined', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(''),
    });
    const data = await fetchApi<unknown>('/events/x');
    expect(data).toBeUndefined();
  });

  it('a 202 Accepted response without body nor Content-Type returns undefined (ASP.NET Accepted() case)', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 202,
      headers: new Headers(),
      text: () => Promise.resolve(''),
    });
    const data = await fetchApi<unknown>('/auth/password-reset/request', {
      method: 'POST',
      body: '{}',
    });
    expect(data).toBeUndefined();
  });

  it('a 200 JSON response returns the raw data (no domain mapping)', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () =>
        Promise.resolve(
          JSON.stringify({
            slug: 'abc',
            creatorParticipant: {
              _id: 'p1',
              eventId: 'e1',
              pseudo: 'Tester',
              createdAt: '',
              updatedAt: '',
            },
          })
        ),
    });
    const data = await fetchApi<{ slug: string }>('/events', { method: 'POST', body: '{}' });
    expect(data).toEqual({
      slug: 'abc',
      creatorParticipant: {
        _id: 'p1',
        eventId: 'e1',
        pseudo: 'Tester',
        createdAt: '',
        updatedAt: '',
      },
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('a malformed body with a JSON Content-Type produces a readable ApiError (not a SyntaxError)', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve('not valid json {{{'),
    });
    try {
      await fetchApi('/events');
      expect.fail('fetchApi aurait dû lever');
    } catch (e) {
      expect(ApiError.is(e)).toBe(true);
      if (ApiError.is(e)) {
        expect(e.code).toBe(502);
        expect(e.message).toBe(fr.errors.api.server);
      }
    }
  });

  it('a 200 response with a malformed JSON body produces an ApiError', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve('not json'),
    });
    try {
      await fetchApi('/events');
      expect.fail('fetchApi aurait dû lever');
    } catch (e) {
      expect(ApiError.is(e)).toBe(true);
      if (ApiError.is(e)) {
        expect(e.message).toContain('JSON');
      }
    }
  });

  it('aborts the native fetch when the caller aborts', async () => {
    const controller = new AbortController();
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(hangingFetch(abortErr));

    const pending = fetchApi('/events', { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toBe(abortErr);
  });

  it('does not even start when the caller aborted already', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(hangingFetch(abortErr));

    await expect(fetchApi('/events', { signal: controller.signal })).rejects.toBe(abortErr);
  });

  it('abort signal propage AbortError sans envelopper dans ApiError', async () => {
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(abortErr);
    try {
      await fetchApi('/events', { signal: new AbortController().signal });
      expect.fail('fetchApi aurait dû lever');
    } catch (e) {
      expect(e).toBe(abortErr);
      expect(ApiError.is(e)).toBe(false);
      expect((e as DOMException).name).toBe('AbortError');
    }
  });

  it('asks the API for the catalog in the interface language', async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const emptyAnswer = () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve('{}'),
    });
    fetchMock.mockResolvedValueOnce(emptyAnswer());
    await fetchApi('/events');
    localStorage.setItem('moviepicker-locale', 'en');
    fetchMock.mockResolvedValueOnce(emptyAnswer());
    await fetchApi('/events');

    expect(fetchMock.mock.calls.map(([, init]) => (init as RequestInit).headers)).toEqual([
      expect.objectContaining({ 'Accept-Language': 'fr-FR' }),
      expect.objectContaining({ 'Accept-Language': 'en-US' }),
    ]);
  });

  it('merges the native Headers with a JSON Content-Type when there is a body', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve('{}'),
    });
    const h = new Headers();
    h.set('X-Custom', '1');
    await fetchApi('/events', { method: 'POST', body: '{}', headers: h });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({
          'x-custom': '1',
          'Content-Type': 'application/json',
        }),
      })
    );
  });
});

describe('fetchApi through the site', () => {
  const okResponse = () => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    text: () => Promise.resolve('{}'),
  });

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => Promise.resolve(okResponse()))
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function requestedUrl(): string {
    return String((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]);
  }

  it('reaches the API under the site address when the build routes it there', async () => {
    vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

    await fetchApi('/events/slug/x');

    expect(requestedUrl()).toBe(`${globalThis.location.origin}/api/v1/events/slug/x`);
  });

  it.each(['/auth/me', '/auth/login', '/auth/me/passkeys', '/assistant-authorizations/r1/approve'])(
    'keeps %s on the API host, where the sign-in cookies live',
    async (path) => {
      vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

      await fetchApi(path as Parameters<typeof fetchApi>[0]);

      expect(requestedUrl()).toBe(apiUrl(path));
    }
  );

  it('keeps a request allowed to outlast the site relay on the API host', async () => {
    vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

    await fetchApi('/letterboxd/export/import', {
      method: 'POST',
      timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
    });

    expect(requestedUrl()).toBe(apiUrl('/letterboxd/export/import'));
  });

  it('reaches the API host when the build does not route the API through the site', async () => {
    await fetchApi('/events/slug/x');

    expect(requestedUrl()).toBe(apiUrl('/events/slug/x'));
  });

  function requestedCredentials(): RequestCredentials | undefined {
    const init = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as
      RequestInit | undefined;
    return init?.credentials;
  }

  it.each([
    '/movies/tmdb/27205/details?mediaType=movie',
    '/movies/tmdb/27205/backdrops',
    '/movies/tmdb/27205/trigger-warnings?mediaType=movie',
    '/movies/tmdb/27205/streaming-links?mediaType=tv',
    '/movies/tmdb/27205/letterboxd-rating',
    '/people/525/credits',
  ])('reads %s through the cookie-free CDN path, in the language of the request', async (path) => {
    vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

    await fetchApi(path as Parameters<typeof fetchApi>[0], {
      headers: { 'Accept-Language': 'en-US' },
    });

    expect(requestedUrl()).toBe(`${globalThis.location.origin}/cdn/v1/en-US${path}`);
    expect(requestedCredentials()).toBe('omit');
  });

  it.each([
    ['/movies/tmdb/27205/details', 'POST'],
    ['/movies/search?q=dune', 'GET'],
    ['/movies/tmdb/27205/details/extra', 'GET'],
  ])('keeps %s (%s) on the API path with the session', async (path, method) => {
    vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

    await fetchApi(path as Parameters<typeof fetchApi>[0], { method });

    expect(requestedUrl()).toBe(`${globalThis.location.origin}/api/v1${path}`);
    expect(requestedCredentials()).toBe('include');
  });

  it('serves the posters by the cookie-free CDN path of the site', () => {
    vi.stubEnv('VITE_API_THROUGH_SITE', 'true');

    expect(publicImageUrl('/api/v1/posters/tmdb/w185/abc.jpg')).toBe(
      `${globalThis.location.origin}/cdn/v1/posters/tmdb/w185/abc.jpg`
    );
    expect(publicImageUrl('/api/v1/avatars/someone')).toBe(apiUrl('/api/v1/avatars/someone'));
  });

  it('serves the posters by the API host when the build does not route the API through the site', () => {
    expect(publicImageUrl('/api/v1/posters/tmdb/w185/abc.jpg')).toBe(
      apiUrl('/api/v1/posters/tmdb/w185/abc.jpg')
    );
  });

  it('reads the catalog from the API host when the build does not route the API through the site', async () => {
    await fetchApi('/movies/tmdb/27205/details');

    expect(requestedUrl()).toBe(apiUrl('/movies/tmdb/27205/details'));
    expect(requestedCredentials()).toBe('include');
  });
});
