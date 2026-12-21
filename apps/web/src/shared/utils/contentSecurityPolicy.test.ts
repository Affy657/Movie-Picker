import { describe, it, expect } from 'vitest';
import {
  buildContentSecurityPolicy,
  buildReportOnlyContentSecurityPolicy,
  inlineScriptHashes,
  inlineStyleHashes,
  reportingEndpointsHeader,
  sentrySecurityReportUri,
  toApiOrigin,
  toSentryIngestOrigin,
} from '@/shared/utils/contentSecurityPolicy';

const PROD_API = 'https://api.movie-picker.fr';
const PROD_DSN = 'https://abc123@o4507.ingest.de.sentry.io/4508';

function directive(policy: string, name: string): string {
  const found = policy.split('; ').find((part) => part === name || part.startsWith(`${name} `));
  expect(found, `directive ${name} absente de la politique`).toBeDefined();
  return found!;
}

describe('toApiOrigin', () => {
  it('keeps the origin of a full URL and drops the path', () => {
    expect(toApiOrigin(PROD_API)).toBe(PROD_API);
    expect(toApiOrigin('https://api.movie-picker.fr/api/v1')).toBe(PROD_API);
  });

  it('completes a remote host without scheme with https', () => {
    expect(toApiOrigin('api.movie-picker.fr')).toBe(PROD_API);
  });

  it('completes a local host without scheme with http', () => {
    expect(toApiOrigin('localhost:5010')).toBe('http://localhost:5010');
    expect(toApiOrigin('127.0.0.1:5010')).toBe('http://127.0.0.1:5010');
  });

  it('returns an empty string for a missing or unreadable value', () => {
    expect(toApiOrigin('')).toBe('');
    expect(toApiOrigin('   ')).toBe('');
    expect(toApiOrigin('http://')).toBe('');
  });
});

describe('toSentryIngestOrigin', () => {
  it("extrait l'origine d'ingestion du DSN", () => {
    expect(toSentryIngestOrigin(PROD_DSN)).toBe('https://o4507.ingest.de.sentry.io');
  });

  it('returns an empty string without a DSN', () => {
    expect(toSentryIngestOrigin('')).toBe('');
    expect(toSentryIngestOrigin('pas-une-url')).toBe('');
  });
});

describe('buildContentSecurityPolicy', () => {
  const policy = buildContentSecurityPolicy(toApiOrigin(PROD_API), toSentryIngestOrigin(PROD_DSN));

  it("autorise les images de l'API, de TMDB et des avatars", () => {
    const imgSrc = directive(policy, 'img-src');
    expect(imgSrc).toContain(PROD_API);
    expect(imgSrc).toContain('https://image.tmdb.org');
    expect(imgSrc).toContain('https://api.dicebear.com');
    expect(imgSrc).toContain('https://i.ytimg.com');
    expect(imgSrc).toContain('data:');
    expect(imgSrc).toContain('blob:');
  });

  it("autorise les appels vers l'API, Sentry, PostHog et TMDB", () => {
    const connectSrc = directive(policy, 'connect-src');
    expect(connectSrc).toContain(PROD_API);
    expect(connectSrc).toContain('https://o4507.ingest.de.sentry.io');
    expect(connectSrc).toContain('https://eu.i.posthog.com');
    expect(connectSrc).toContain('https://image.tmdb.org');
  });

  it('lets the story image fetch the preset avatars it draws', () => {
    expect(directive(policy, 'connect-src')).toContain('https://api.dicebear.com');
  });

  it('autorise les modules distants de PostHog comme scripts', () => {
    expect(directive(policy, 'script-src')).toContain('https://eu-assets.i.posthog.com');
  });

  it("n'autorise aucun script en ligne sans empreinte", () => {
    expect(directive(policy, 'script-src')).toBe(
      "script-src 'self' https://eu-assets.i.posthog.com"
    );
  });

  it('autorise les scripts en ligne par leur empreinte, entre self et PostHog', () => {
    const hashed = buildContentSecurityPolicy('', '', ["'sha256-abc='", "'sha256-def='"]);
    expect(directive(hashed, 'script-src')).toBe(
      "script-src 'self' 'sha256-abc=' 'sha256-def=' https://eu-assets.i.posthog.com"
    );
  });

  it('garde les directives de verrouillage', () => {
    expect(directive(policy, 'default-src')).toBe("default-src 'self'");
    expect(directive(policy, 'object-src')).toBe("object-src 'none'");
    expect(directive(policy, 'base-uri')).toBe("base-uri 'self'");
    expect(directive(policy, 'form-action')).toBe("form-action 'self'");
    expect(directive(policy, 'frame-src')).toBe('frame-src https://www.youtube.com');
  });

  it("n'introduit ni source vide ni double espace quand une origine manque", () => {
    const withoutOrigins = buildContentSecurityPolicy('', '');
    expect(withoutOrigins).not.toContain('  ');
    expect(withoutOrigins.endsWith(' ')).toBe(false);
    expect(directive(withoutOrigins, 'img-src')).toBe(
      "img-src 'self' data: blob: https://image.tmdb.org https://api.dicebear.com https://i.ytimg.com"
    );
  });

  it('serves the local origin as is in development', () => {
    const local = buildContentSecurityPolicy(toApiOrigin('http://127.0.0.1:5010'), '');
    expect(directive(local, 'img-src')).toContain('http://127.0.0.1:5010');
    expect(directive(local, 'connect-src')).toContain('http://127.0.0.1:5010');
  });
});

describe('inlineScriptHashes', () => {
  it("calcule l'empreinte SHA-256 en base64 du texte exact de chaque script en ligne", async () => {
    const html = '<html><head><script>alert(1)</script></head></html>';

    expect(await inlineScriptHashes(html)).toEqual([
      "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='",
    ]);
  });

  it('ignore les scripts externes et ceux qui ne sont pas du JavaScript', async () => {
    const html = [
      '<script src="/assets/index-abc.js" type="module"></script>',
      '<script type="application/ld+json">{"@type":"WebSite"}</script>',
      '<script type="module">console.log(1)</script>',
      '<script>console.log(1)</script>',
    ].join('');

    const hashes = await inlineScriptHashes(html);

    expect(hashes).toHaveLength(1);
    expect(hashes[0]).toMatch(/^'sha256-[A-Za-z0-9+/]+=*'$/);
  });

  it("garde les espaces et les retours a la ligne, qui comptent dans l'empreinte", async () => {
    const compact = await inlineScriptHashes('<script>a()</script>');
    const spaced = await inlineScriptHashes('<script>\n  a()\n</script>');

    expect(compact).not.toEqual(spaced);
  });

  it('ne renvoie rien sans script en ligne', async () => {
    expect(await inlineScriptHashes('<html><body><p>x</p></body></html>')).toEqual([]);
  });

  it('closes a script on an end tag that carries whitespace, as a browser does', async () => {
    const tight = await inlineScriptHashes('<script>a()</script>');
    const spaced = await inlineScriptHashes('<script>a()</script >');
    const newline = await inlineScriptHashes('<script>a()</script\n>');

    expect(spaced).toEqual(tight);
    expect(newline).toEqual(tight);
  });

  it('closes a script on an end tag that carries attributes, as a browser does', async () => {
    const tight = await inlineScriptHashes('<script>a()</script>');
    const attributed = await inlineScriptHashes('<script>a()</script\t\n bar>');
    const longerName = await inlineScriptHashes('<script>a()</scripts>b()</script>');

    expect(attributed).toEqual(tight);
    expect(longerName).toEqual(await inlineScriptHashes('<script>a()</scripts>b()</script >'));
    expect(longerName).not.toEqual(tight);
  });
});

describe('inlineStyleHashes', () => {
  it('hashes the exact text of every style element, attributes left aside', async () => {
    const plain = await inlineStyleHashes('<style>a{color:red}</style>');
    const withMedia = await inlineStyleHashes('<style media="print">a{color:red}</style >');

    expect(plain).toEqual(["'sha256-6hWWMOcF+mJesSJGYhmK2lkIIEw9Xc5XKGLPVzh8yxs='"]);
    expect(withMedia).toEqual(plain);
  });

  it('keeps one hash per distinct style element', async () => {
    const html = '<style>a{}</style><style>b{}</style><style>a{}</style>';

    expect(await inlineStyleHashes(html)).toHaveLength(2);
  });

  it('returns nothing for a style attribute or a linked stylesheet', async () => {
    const html = '<link rel="stylesheet" href="/a.css"><p style="color:red">x</p>';

    expect(await inlineStyleHashes(html)).toEqual([]);
  });
});

describe('sentrySecurityReportUri', () => {
  it('points at the security endpoint of the project the DSN names', () => {
    expect(sentrySecurityReportUri(PROD_DSN, 'staging', 'abc123def')).toBe(
      'https://o4507.ingest.de.sentry.io/api/4508/security/?sentry_key=abc123&sentry_environment=staging&sentry_release=abc123def'
    );
  });

  it('leaves the release out when the build has none', () => {
    expect(sentrySecurityReportUri(PROD_DSN, 'production', '')).toBe(
      'https://o4507.ingest.de.sentry.io/api/4508/security/?sentry_key=abc123&sentry_environment=production'
    );
  });

  it.each([
    '',
    'pas-une-url',
    'https://o4507.ingest.de.sentry.io/4508',
    'https://abc@o1.ingest.sentry.io/',
  ])('returns an empty string for a DSN without key or project: %s', (dsn) => {
    expect(sentrySecurityReportUri(dsn, 'production', 'abc')).toBe('');
  });
});

describe('reportingEndpointsHeader', () => {
  it('names the endpoint the report-to directive refers to', () => {
    expect(reportingEndpointsHeader('https://report.example/a?b=1&c=2')).toBe(
      'csp="https://report.example/a?b=1&c=2"'
    );
  });
});

describe('buildReportOnlyContentSecurityPolicy', () => {
  const apiOrigin = toApiOrigin(PROD_API);
  const sentryOrigin = toSentryIngestOrigin(PROD_DSN);
  const reportUri = sentrySecurityReportUri(PROD_DSN, 'production', 'abc');
  const enforced = buildContentSecurityPolicy(apiOrigin, sentryOrigin, ["'sha256-script='"]);
  const reportOnly = buildReportOnlyContentSecurityPolicy({
    apiOrigin,
    sentryOrigin,
    inlineScripts: ["'sha256-script='"],
    inlineStyles: ["'sha256-style1='", "'sha256-style2='"],
    reportUri,
  });

  it('allows the inline style elements by their hash only', () => {
    expect(directive(reportOnly, 'style-src')).toBe(
      "style-src 'self' 'sha256-style1=' 'sha256-style2='"
    );
  });

  it('leaves the style attributes allowed, which cannot run a script', () => {
    expect(directive(reportOnly, 'style-src-attr')).toBe("style-src-attr 'unsafe-inline'");
  });

  it('refuses every frame around the site, as the header already does', () => {
    expect(directive(reportOnly, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('sends the reports to Sentry through both reporting mechanisms', () => {
    expect(directive(reportOnly, 'report-uri')).toBe(`report-uri ${reportUri}`);
    expect(directive(reportOnly, 'report-to')).toBe('report-to csp');
  });

  it('keeps every other directive of the enforced policy as it is', () => {
    const changed = new Set([
      'style-src',
      'style-src-attr',
      'frame-ancestors',
      'report-uri',
      'report-to',
    ]);
    const others = (policy: string) =>
      policy.split('; ').filter((part) => !changed.has(part.split(' ')[0] ?? ''));

    expect(others(reportOnly)).toEqual(others(enforced));
  });

  it('reports nowhere without a reporting endpoint', () => {
    const silent = buildReportOnlyContentSecurityPolicy({
      apiOrigin,
      sentryOrigin,
      inlineScripts: [],
      inlineStyles: [],
      reportUri: '',
    });

    expect(silent).not.toContain('report-uri');
    expect(silent).not.toContain('report-to');
    expect(directive(silent, 'style-src')).toBe("style-src 'self'");
  });
});
