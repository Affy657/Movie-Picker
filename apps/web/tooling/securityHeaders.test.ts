import { describe, expect, it } from 'vitest';
import { REPORT_ONLY_HEADER, SECURITY_HEADERS_FILE, securityHeaders } from './securityHeaders';
import { inlineScriptHashes, inlineStyleHashes } from '../src/shared/utils/contentSecurityPolicy';

const SHELL = '<html><head><script>theme()</script><style>#splash{}</style></head></html>';
const PAGE =
  '<html><head><script>theme()</script><style>#splash{}</style><style>.tech{}</style></head></html>';
const DSN = 'https://abc123@o4507.ingest.de.sentry.io/4508';

function directive(policy: string, name: string): string {
  return policy.split('; ').find((part) => part.startsWith(`${name} `)) ?? '';
}

describe('securityHeaders', () => {
  it('names the file the publication reads', () => {
    expect(SECURITY_HEADERS_FILE).toBe('security-headers.json');
  });

  it('allows the inline styles and scripts of every document the build serves', async () => {
    const headers = await securityHeaders({
      documents: [SHELL, PAGE],
      apiUrl: 'https://api.movie-picker.fr',
      sentryDsn: DSN,
      environment: 'production',
      release: 'abc',
    });
    const policy = headers[REPORT_ONLY_HEADER] ?? '';
    const styles = [...(await inlineStyleHashes(PAGE))].sort((a, b) => a.localeCompare(b));
    const scripts = [...(await inlineScriptHashes(SHELL))];

    expect(directive(policy, 'style-src')).toBe(`style-src 'self' ${styles.join(' ')}`);
    expect(directive(policy, 'script-src')).toContain(scripts[0]);
    expect(directive(policy, 'connect-src')).toContain('https://api.movie-picker.fr');
    expect(directive(policy, 'connect-src')).toContain('https://o4507.ingest.de.sentry.io');
  });

  it('declares the reporting endpoint the policy reports to', async () => {
    const headers = await securityHeaders({
      documents: [SHELL],
      apiUrl: '',
      sentryDsn: DSN,
      environment: 'staging',
      release: '',
    });

    expect(headers['Reporting-Endpoints']).toBe(
      'csp="https://o4507.ingest.de.sentry.io/api/4508/security/?sentry_key=abc123&sentry_environment=staging"'
    );
    expect(headers[REPORT_ONLY_HEADER]).toContain('report-to csp');
  });

  it('still measures the policy without Sentry, the browser console showing the reports', async () => {
    const headers = await securityHeaders({
      documents: [SHELL],
      apiUrl: '',
      sentryDsn: '',
      environment: 'production',
      release: '',
    });

    expect(Object.keys(headers)).toEqual([REPORT_ONLY_HEADER]);
    expect(headers[REPORT_ONLY_HEADER]).not.toContain('report-uri');
  });
});
