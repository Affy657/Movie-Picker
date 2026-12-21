export function hostLooksLocal(host: string): boolean {
  const h = (host.split(':')[0] ?? host).toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local');
}

export function toApiOrigin(raw: string): string {
  const base = (raw ?? '').trim();
  if (!base) return '';
  let withScheme = base;
  if (!/^https?:\/\//i.test(base)) {
    const withoutSlash = base.replace(/^\//, '');
    const hostPart = ((withoutSlash.split('/')[0] ?? '').split('@').pop() ?? withoutSlash).trim();
    withScheme = `${hostLooksLocal(hostPart) ? 'http' : 'https'}://${withoutSlash}`;
  }
  try {
    return new URL(withScheme).origin;
  } catch {
    return '';
  }
}

export function toSentryIngestOrigin(dsn: string): string {
  const raw = (dsn ?? '').trim();
  if (!raw) return '';
  try {
    return new URL(raw).origin;
  } catch {
    return '';
  }
}

const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;
const SCRIPT_TYPE = /\btype\s*=\s*["']?([^"'\s>]+)/i;
const EXECUTABLE_SCRIPT_TYPES = new Set(['module', 'text/javascript', 'application/javascript']);

function isExecutableInlineScript(attributes: string): boolean {
  if (/\bsrc\s*=/i.test(attributes)) return false;
  const type = SCRIPT_TYPE.exec(attributes)?.[1]?.toLowerCase();
  return type === undefined || EXECUTABLE_SCRIPT_TYPES.has(type);
}

async function sha256Source(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return `'sha256-${btoa(String.fromCodePoint(...new Uint8Array(digest)))}'`;
}

export async function inlineScriptHashes(html: string): Promise<ReadonlyArray<string>> {
  const scripts = Array.from(html.matchAll(INLINE_SCRIPT))
    .filter((match) => isExecutableInlineScript(match[1] ?? ''))
    .map((match) => match[2] ?? '');
  const hashes = await Promise.all(scripts.map(sha256Source));
  return [...new Set(hashes)];
}

const INLINE_STYLE = /<style\b[^>]*>([\s\S]*?)<\/style\b[^>]*>/gi;

export async function inlineStyleHashes(html: string): Promise<ReadonlyArray<string>> {
  const styles = Array.from(html.matchAll(INLINE_STYLE)).map((match) => match[1] ?? '');
  const hashes = await Promise.all(styles.map(sha256Source));
  return [...new Set(hashes)];
}

export const REPORTING_ENDPOINT = 'csp';

export function sentrySecurityReportUri(dsn: string, environment: string, release: string): string {
  let url: URL;
  try {
    url = new URL((dsn ?? '').trim());
  } catch {
    return '';
  }
  const projectId = /\/(\d+)\/?$/.exec(url.pathname)?.[1];
  if (!url.username || !projectId) return '';
  const query = new URLSearchParams({ sentry_key: url.username, sentry_environment: environment });
  if (release) query.set('sentry_release', release);
  return `${url.origin}/api/${projectId}/security/?${query.toString()}`;
}

export function reportingEndpointsHeader(reportUri: string): string {
  return `${REPORTING_ENDPOINT}="${reportUri}"`;
}

type Directive = readonly [name: string, sources: ReadonlyArray<string>];

function enforcedDirectives(
  apiOrigin: string,
  sentryOrigin: string,
  inlineScripts: ReadonlyArray<string>
): Directive[] {
  return [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", ...inlineScripts, 'https://eu-assets.i.posthog.com']],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    [
      'img-src',
      [
        "'self'",
        'data:',
        'blob:',
        'https://image.tmdb.org',
        'https://api.dicebear.com',
        'https://i.ytimg.com',
        apiOrigin,
      ],
    ],
    ['font-src', ["'self'", 'data:']],
    [
      'connect-src',
      [
        "'self'",
        apiOrigin,
        sentryOrigin,
        'https://eu.i.posthog.com',
        'https://eu-assets.i.posthog.com',
        'https://image.tmdb.org',
        'https://api.dicebear.com',
      ],
    ],
    ['frame-src', ['https://www.youtube.com']],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
  ];
}

function serialize(directives: ReadonlyArray<Directive>): string {
  return directives
    .map(([name, sources]) => [name, ...sources.filter(Boolean)].join(' '))
    .join('; ');
}

export function buildContentSecurityPolicy(
  apiOrigin: string,
  sentryOrigin: string,
  inlineScripts: ReadonlyArray<string> = []
): string {
  return serialize(enforcedDirectives(apiOrigin, sentryOrigin, inlineScripts));
}

export interface ReportOnlyPolicySources {
  apiOrigin: string;
  sentryOrigin: string;
  inlineScripts: ReadonlyArray<string>;
  inlineStyles: ReadonlyArray<string>;
  reportUri: string;
}

export function buildReportOnlyContentSecurityPolicy({
  apiOrigin,
  sentryOrigin,
  inlineScripts,
  inlineStyles,
  reportUri,
}: ReportOnlyPolicySources): string {
  const directives: Directive[] = enforcedDirectives(apiOrigin, sentryOrigin, inlineScripts).map(
    ([name, sources]) =>
      name === 'style-src' ? [name, ["'self'", ...inlineStyles]] : [name, sources]
  );
  directives.push(['style-src-attr', ["'unsafe-inline'"]], ['frame-ancestors', ["'none'"]]);
  if (reportUri) {
    directives.push(['report-uri', [reportUri]], ['report-to', [REPORTING_ENDPOINT]]);
  }
  return serialize(directives);
}
