import {
  buildReportOnlyContentSecurityPolicy,
  inlineScriptHashes,
  inlineStyleHashes,
  reportingEndpointsHeader,
  toApiOrigin,
  toSentryIngestOrigin,
} from '../src/shared/utils/contentSecurityPolicy.ts';

export const SECURITY_HEADERS_FILE = 'security-headers.json';
export const REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

export interface SecurityHeadersSources {
  documents: ReadonlyArray<string>;
  apiUrl: string;
  sentryDsn: string;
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
}: SecurityHeadersSources): Promise<Record<string, string>> {
  const policy = buildReportOnlyContentSecurityPolicy({
    apiOrigin: toApiOrigin(apiUrl),
    sentryOrigin: toSentryIngestOrigin(sentryDsn),
    inlineScripts: await unionOf(documents, inlineScriptHashes),
    inlineStyles: await unionOf(documents, inlineStyleHashes),
  });
  return { [REPORT_ONLY_HEADER]: policy, 'Reporting-Endpoints': reportingEndpointsHeader() };
}
