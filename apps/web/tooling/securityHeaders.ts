import {
  buildReportOnlyContentSecurityPolicy,
  inlineScriptHashes,
  inlineStyleHashes,
  reportingEndpointsHeader,
  sentrySecurityReportUri,
  toApiOrigin,
  toSentryIngestOrigin,
} from '../src/shared/utils/contentSecurityPolicy.ts';

export const SECURITY_HEADERS_FILE = 'security-headers.json';
export const REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

export interface SecurityHeadersSources {
  documents: ReadonlyArray<string>;
  apiUrl: string;
  sentryDsn: string;
  environment: string;
  release: string;
}

async function unionOf(
  documents: ReadonlyArray<string>,
  hashesOf: (html: string) => Promise<ReadonlyArray<string>>
): Promise<string[]> {
  const perDocument = await Promise.all(documents.map(hashesOf));
  return [...new Set(perDocument.flat())].sort((left, right) => left.localeCompare(right));
}

export async function securityHeaders({
  documents,
  apiUrl,
  sentryDsn,
  environment,
  release,
}: SecurityHeadersSources): Promise<Record<string, string>> {
  const reportUri = sentrySecurityReportUri(sentryDsn, environment, release);
  const policy = buildReportOnlyContentSecurityPolicy({
    apiOrigin: toApiOrigin(apiUrl),
    sentryOrigin: toSentryIngestOrigin(sentryDsn),
    inlineScripts: await unionOf(documents, inlineScriptHashes),
    inlineStyles: await unionOf(documents, inlineStyleHashes),
    reportUri,
  });
  const headers: Record<string, string> = { [REPORT_ONLY_HEADER]: policy };
  if (reportUri) headers['Reporting-Endpoints'] = reportingEndpointsHeader(reportUri);
  return headers;
}
