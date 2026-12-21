/**
 * The headers a web build asks its own publication to add, read from `security-headers.json`,
 * which `apps/web/scripts/security-headers.mjs` writes last in the build: the report-only content
 * security policy carries the hashes of the very documents published, so it cannot live in the
 * static config of `infra/firebase-hosting.json`. The build runs the code of the lockfile without
 * any identity, and the publication holds the identity of the stage: the file may set the two
 * headers it exists for, nothing else, and no value may break out of its header line.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BUILD_HEADERS_FILE = 'security-headers.json';
const ALLOWED = new Set(['Content-Security-Policy-Report-Only', 'Reporting-Endpoints']);

export function readBuildHeaders(dist) {
  const path = join(dist, BUILD_HEADERS_FILE);
  if (!existsSync(path)) return {};
  let headers;
  try {
    headers = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${BUILD_HEADERS_FILE} is not valid JSON: ${error.message}`);
  }
  if (headers === null || typeof headers !== 'object' || Array.isArray(headers)) {
    throw new Error(`${BUILD_HEADERS_FILE} must hold an object of header names and values.`);
  }
  for (const [name, value] of Object.entries(headers)) {
    if (!ALLOWED.has(name)) {
      throw new Error(`${BUILD_HEADERS_FILE} sets ${name}, which a build may not set.`);
    }
    if (typeof value !== 'string') {
      throw new Error(`${BUILD_HEADERS_FILE}: the value of ${name} must be a string.`);
    }
    if (/[\r\n]/.test(value)) {
      throw new Error(`${BUILD_HEADERS_FILE}: the value of ${name} holds a line break.`);
    }
  }
  return headers;
}
