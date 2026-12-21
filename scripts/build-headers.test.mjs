import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readBuildHeaders } from './build-headers.mjs';

let dist;

function writeHeaders(content) {
  writeFileSync(
    join(dist, 'security-headers.json'),
    typeof content === 'string' ? content : JSON.stringify(content)
  );
}

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'build-headers-'));
});

afterEach(() => rmSync(dist, { recursive: true, force: true }));

describe('readBuildHeaders', () => {
  it('returns the report-only policy and its reporting endpoint the build computed', () => {
    const headers = {
      'Content-Security-Policy-Report-Only': "default-src 'self'; report-to csp",
      'Reporting-Endpoints': 'csp="https://o1.ingest.de.sentry.io/api/42/security/?sentry_key=k"',
    };
    writeHeaders(headers);

    assert.deepEqual(readBuildHeaders(dist), headers);
  });

  it('adds nothing for a folder the web build did not produce', () => {
    assert.deepEqual(readBuildHeaders(dist), {});
  });

  it('refuses a header the build has no business setting', () => {
    writeHeaders({ 'Access-Control-Allow-Origin': '*' });

    assert.throws(() => readBuildHeaders(dist), /Access-Control-Allow-Origin/);
  });

  it('refuses a value that would split the header in two', () => {
    writeHeaders({
      'Content-Security-Policy-Report-Only': "default-src 'self'\r\nSet-Cookie: x=1",
    });

    assert.throws(() => readBuildHeaders(dist), /line break/);
  });

  it('refuses a file that is not an object of strings', () => {
    writeHeaders(['Content-Security-Policy-Report-Only']);
    assert.throws(() => readBuildHeaders(dist), /object/);

    writeHeaders({ 'Content-Security-Policy-Report-Only': 42 });
    assert.throws(() => readBuildHeaders(dist), /string/);

    writeHeaders('{ not json');
    assert.throws(() => readBuildHeaders(dist), /security-headers\.json/);
  });
});
