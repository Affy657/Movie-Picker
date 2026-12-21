/**
 * Last step of the web build, after the prerender: writes `dist/security-headers.json`, the
 * headers `scripts/publish-front-firebase.mjs` adds to every answer of the Hosting version it
 * publishes. Today that is the `Content-Security-Policy-Report-Only` policy and its
 * `Reporting-Endpoints`: the policy the `<meta>` of `vite.config.ts` enforces, with the inline
 * `<style>` elements allowed by their hash instead of `'unsafe-inline'`, its violations reported
 * to `POST /api/v1/csp-reports`, which masks the secrets a reported address may carry (invitation
 * tokens, `returnTo`) before forwarding to Sentry. A report-only policy cannot live in
 * a `<meta>`, hence a header, and a header is the same for every page, hence the hashes of every
 * document the build serves: the shell, `404.html`, the invitation documents and each prerendered
 * route, whose route styles are inlined by the prerender. The file is computed from the very
 * documents that are published, so a hash can never describe another build.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { SECURITY_HEADERS_FILE, securityHeaders } from '../tooling/securityHeaders.ts';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(webRoot, 'dist');

function htmlDocuments(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlDocuments(path);
    return entry.name.endsWith('.html') ? [readFileSync(path, 'utf8')] : [];
  });
}

const fileEnv = loadEnv('production', webRoot);
const fromEnv = (name) => process.env[name] || fileEnv[name] || '';
const documents = htmlDocuments(dist);
const headers = await securityHeaders({
  documents,
  apiUrl: fromEnv('VITE_API_URL'),
  sentryDsn: fromEnv('VITE_SENTRY_DSN'),
});
writeFileSync(join(dist, SECURITY_HEADERS_FILE), `${JSON.stringify(headers, null, 2)}\n`);
console.log(
  `[security-headers] ${documents.length} documents, report-only policy ${headers['Content-Security-Policy-Report-Only'].length} bytes, reported to ${headers['Reporting-Endpoints']}.`
);
