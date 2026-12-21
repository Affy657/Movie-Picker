import { ApiError, type ApiErrorParams } from '@/shared/api/apiError';
import { noteRateLimit, retryDelayOf } from '@/shared/api/rateLimitCooldown';
import type { ApiRequestPath, ApiRoute, ApiRouteSegments } from '@/shared/api/apiRoutes';
import {
  interpolate,
  loadedLocale,
  preferredLocale,
  t,
  tmdbLanguageOf,
  type TranslationKey,
} from '@/shared/i18n';

function hostLooksLocal(host: string): boolean {
  const h = (host.split(':')[0] ?? host).toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local');
}

function getApiBase(): string {
  const raw = import.meta.env?.VITE_API_URL || 'http://localhost:4000';
  const base = (typeof raw === 'string' ? raw : '').trim();
  if (base && !/^https?:\/\//i.test(base)) {
    const withoutSlash = base.replace(/^\//, '');
    const hostPart = ((withoutSlash.split('/')[0] ?? '').split('@').pop() ?? withoutSlash).trim();
    const scheme = hostLooksLocal(hostPart) ? 'http' : 'https';
    return `${scheme}://${withoutSlash}`;
  }
  return base || 'http://localhost:4000';
}

const API_BASE = getApiBase();

const IS_DEV = import.meta.env?.DEV === true;

export const API_VERSION_PREFIX = '/api/v1';

export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

export const SLOW_REQUEST_TIMEOUT_MS = 120_000;

const SITE_RELAY_TIMEOUT_MS = 60_000;

const PATHS_THAT_NEED_THE_API_HOST_COOKIES = ['/auth/', '/assistant-authorizations/'];

const CDN_PREFIX = '/cdn/v1';

const PUBLIC_CATALOG_READ =
  /^\/(?:movies\/tmdb\/\d+\/(?:details|backdrops|trigger-warnings|streaming-links|letterboxd-rating)|people\/\d+\/credits)(?:\?|$)/;

const REQUEST_TIMEOUT_REASON = 'request_timeout';

export type ApiRequestOptions = RequestInit & { timeoutMs?: number };

const unauthorizedListeners = new Set<(url: string) => void>();

export function onUnauthorizedResponse(listener: (url: string) => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function reportUnauthorizedResponse(url: string): void {
  for (const listener of unauthorizedListeners) listener(url);
}

export function apiBaseUrl(): string {
  return API_BASE.replace(/\/$/, '');
}

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  const base = apiBaseUrl();
  if (p.startsWith('/api/') || p === '/health' || p.startsWith('/health/')) {
    return `${base}${p}`;
  }
  return `${base}${API_VERSION_PREFIX}${p}`;
}

function routesTheApiThroughTheSite(): boolean {
  return import.meta.env?.VITE_API_THROUGH_SITE === 'true' && globalThis.window !== undefined;
}

const POSTERS_PATH = `${API_VERSION_PREFIX}/posters/`;

export function publicImageUrl(path: string): string {
  if (routesTheApiThroughTheSite() && path.startsWith(POSTERS_PATH)) {
    return `${globalThis.location.origin}${CDN_PREFIX}${path.slice(API_VERSION_PREFIX.length)}`;
  }
  return apiUrl(path);
}

function staysOnTheApiHost(path: string, timeoutMs: number): boolean {
  return (
    timeoutMs > SITE_RELAY_TIMEOUT_MS ||
    PATHS_THAT_NEED_THE_API_HOST_COOKIES.some((prefix) => path.startsWith(prefix))
  );
}

type ApiRequestTarget = { url: string; credentials: RequestCredentials };

function isRead(method: string | undefined): boolean {
  return method === undefined || method.toUpperCase() === 'GET';
}

function requestTarget(
  path: string,
  timeoutMs: number,
  method: string | undefined,
  language: string
): ApiRequestTarget {
  const p = path.startsWith('/') ? path : `/${path}`;
  if (!routesTheApiThroughTheSite() || staysOnTheApiHost(p, timeoutMs)) {
    const url = apiUrl(p);
    ensureApiIsNotFrontOrigin(url);
    return { url, credentials: 'include' };
  }
  if (isRead(method) && PUBLIC_CATALOG_READ.test(p)) {
    return {
      url: `${globalThis.location.origin}${CDN_PREFIX}/${encodeURIComponent(language)}${p}`,
      credentials: 'omit',
    };
  }
  return { url: `${globalThis.location.origin}${API_VERSION_PREFIX}${p}`, credentials: 'include' };
}

const COLLAPSIBLE_PATH_SEGMENTS = new Set(['', '.', '..']);

function encodePathSegment(segment: string | number): string {
  const text = String(segment);
  if (COLLAPSIBLE_PATH_SEGMENTS.has(text)) throw new Error('Invalid API path segment');
  return encodeURIComponent(text);
}

export function apiPath(...segments: ApiRouteSegments): ApiRoute {
  return `/${segments.map(encodePathSegment).join('/')}` as ApiRoute;
}

function userFacing(key: TranslationKey): string {
  return t(key, undefined, preferredLocale());
}

function translateApiReason(
  reason: string,
  params: ApiErrorParams | undefined
): string | undefined {
  const messages = loadedLocale(preferredLocale())?.apiErrors;
  if (!messages || !Object.hasOwn(messages, reason)) return undefined;
  const template = messages[reason as keyof typeof messages];
  return params ? interpolate(template, params) : template;
}

function readApiErrorParams(raw: unknown): ApiErrorParams | undefined {
  if (raw == null || typeof raw !== 'object') return undefined;
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' || typeof value === 'number') params[key] = value;
  }
  return params;
}

function misconfigurationMessage(): string {
  return IS_DEV
    ? 'Misconfiguration: the API URL points to this site instead of the API. ' +
        'Check the VITE_API_URL secret (it must be the Cloud Run URL, e.g. https://xxx.run.app), ' +
        'then redeploy the front and hard-reload (Ctrl+Shift+R).'
    : userFacing('errors.api.unavailable');
}

function ensureApiIsNotFrontOrigin(url: string): void {
  if (globalThis.window === undefined) return;
  let apiOrigin: string;
  try {
    apiOrigin = new URL(url).origin;
  } catch {
    return;
  }
  if (apiOrigin === globalThis.location.origin) {
    throw new ApiError(misconfigurationMessage(), { code: 0 });
  }
}

function networkErrorMessage(): string {
  return IS_DEV
    ? 'Unable to reach the API. Check that the API is running (pnpm dev:api-dotnet) and your connection.'
    : userFacing('errors.api.network');
}

function mergeRequestHeaders(init?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (init == null) return out;
  if (init instanceof Headers) {
    init.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(init)) {
    for (const [k, v] of init) out[k] = v;
    return out;
  }
  Object.assign(out, init);
  return out;
}

function htmlResponseMessage(): string {
  return IS_DEV
    ? 'The API returned HTML instead of JSON. Check that VITE_API_URL points to the API URL (e.g. Cloud Run), not to the website.'
    : userFacing('errors.api.server');
}

function looksLikeHtml(isJson: boolean, text: string): boolean {
  return !isJson && text.trimStart().startsWith('<');
}

function buildRequestHeaders(options?: RequestInit): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept-Language': tmdbLanguageOf(preferredLocale()),
    ...mergeRequestHeaders(options?.headers),
  };
  if (options?.body != null && options.body !== '') {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function isAbortError(e: unknown): boolean {
  return (e instanceof DOMException || e instanceof Error) && e.name === 'AbortError';
}

function rethrowFetchError(e: unknown): never {
  if (isAbortError(e)) throw e;
  const msg = e instanceof Error ? e.message : String(e);
  const isNetwork =
    typeof msg === 'string' &&
    (msg.toLowerCase().includes('fetch') ||
      msg.toLowerCase().includes('network') ||
      e instanceof TypeError);
  throw new ApiError(isNetwork ? networkErrorMessage() : msg, { code: 0 });
}

function timeoutError(): ApiError {
  return new ApiError(userFacing('errors.api.timeout'), {
    code: 0,
    reason: REQUEST_TIMEOUT_REASON,
  });
}

type RequestDeadline = {
  signal: AbortSignal;
  expired: () => boolean;
  clear: () => void;
};

function startRequestDeadline(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number
): RequestDeadline {
  const controller = new AbortController();
  let expired = false;
  const followCaller = (): void => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) followCaller();
  else callerSignal?.addEventListener('abort', followCaller, { once: true });
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    expired: () => expired,
    clear: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', followCaller);
    },
  };
}

const PLATFORM_UNAVAILABLE_STATUSES = new Set([502, 503, 504]);

function htmlErrorMessage(status: number): string {
  return PLATFORM_UNAVAILABLE_STATUSES.has(status)
    ? userFacing('errors.api.unavailable')
    : htmlResponseMessage();
}

function rateLimitMessage(status: number, retryAfterMs: number | undefined): string | undefined {
  if (status !== 429 || retryAfterMs === undefined || retryAfterMs < 1000) return undefined;
  const { unit, count } = retryDelayOf(retryAfterMs);
  const key =
    unit === 'seconds' ? 'errors.api.rateLimitedSeconds' : 'errors.api.rateLimitedMinutes';
  return t(key, { count: String(count) }, preferredLocale());
}

function statusMessage(status: number): string {
  if (status === 429) return userFacing('apiErrors.rate_limited');
  if (status === 503) return userFacing('errors.api.unavailable');
  if (status >= 500) return userFacing('errors.api.server');
  return userFacing('errors.generic');
}

function readRetryAfterMs(res: Response): number | undefined {
  const raw = res.headers.get('retry-after')?.trim();
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(raw);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

type ErrorBody = { error?: unknown; reason?: unknown; params?: unknown };

function parseErrorBody(text: string, isJson: boolean): ErrorBody {
  if (!isJson || !text.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object' ? (parsed as ErrorBody) : {};
  } catch {
    return {};
  }
}

function handleErrorResponse(res: Response, text: string, isJson: boolean): never {
  const retryAfterMs = readRetryAfterMs(res);
  if (res.status === 429 && retryAfterMs !== undefined) noteRateLimit(retryAfterMs);
  if (looksLikeHtml(isJson, text)) {
    throw new ApiError(htmlErrorMessage(res.status), { code: res.status, retryAfterMs });
  }
  const parsed = parseErrorBody(text, isJson);
  const reason = typeof parsed.reason === 'string' ? parsed.reason : undefined;
  const params = readApiErrorParams(parsed.params);
  const translated = reason ? translateApiReason(reason, params) : undefined;
  const serverMessage =
    typeof parsed.error === 'string' && parsed.error.trim() ? parsed.error : undefined;
  const message =
    rateLimitMessage(res.status, retryAfterMs) ??
    translated ??
    serverMessage ??
    statusMessage(res.status);
  throw new ApiError(message, { code: res.status, reason, params, retryAfterMs });
}

function parseSuccessBody<T>(res: Response, text: string, isJson: boolean): T {
  if (res.status === 204) return undefined as T;
  if (looksLikeHtml(isJson, text)) {
    throw new ApiError(htmlResponseMessage(), { code: res.status });
  }
  if (!text.trim()) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(userFacing('errors.api.invalidJson'), { code: res.status });
  }
}

async function readResponseText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch (e) {
    if (!res.ok && !isAbortError(e)) return '';
    rethrowFetchError(e);
  }
}

async function sendRequest<T>(
  url: string,
  options: RequestInit,
  credentials: RequestCredentials
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      credentials,
      headers: buildRequestHeaders(options),
    });
  } catch (e) {
    rethrowFetchError(e);
  }
  const contentType = res.headers.get('content-type') ?? '';
  const isJson = /application\/(?:[\w.-]+\+)?json/i.test(contentType);
  const text = await readResponseText(res);

  if (res.status === 401) reportUnauthorizedResponse(url);
  if (!res.ok) handleErrorResponse(res, text, isJson);
  return parseSuccessBody<T>(res, text, isJson);
}

export async function fetchApi<T>(
  path: ApiRequestPath,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, ...init } = options;
  const language =
    buildRequestHeaders(init)['Accept-Language'] ?? tmdbLanguageOf(preferredLocale());
  const { url, credentials } = requestTarget(path, timeoutMs, init.method, language);
  const deadline = startRequestDeadline(init.signal, timeoutMs);
  try {
    return await sendRequest<T>(url, { ...init, signal: deadline.signal }, credentials);
  } catch (e) {
    if (deadline.expired() && isAbortError(e)) throw timeoutError();
    throw e;
  } finally {
    deadline.clear();
  }
}
