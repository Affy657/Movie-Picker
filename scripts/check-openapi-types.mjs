#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EXPORTED_CONTRACT, PUBLISHED_CONTRACT, publishedContractDrift } from './publish-openapi.mjs';

const root = resolve(import.meta.dirname, '..');
const generated = join(root, 'apps/web/src/shared/api/generated/openapiSchema.ts');
const before = readFileSync(generated, 'utf8');

execFileSync('npx', ['openapi-typescript', 'artifacts/openapi-v1.json', '-o', generated], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (readFileSync(generated, 'utf8') !== before) {
  console.error(
    '\nThe types generated from the OpenAPI contract are out of date.\n' +
      'Run `pnpm run openapi:sync`, review the diff and commit it.\n'
  );
  process.exit(1);
}

const published = join(root, PUBLISHED_CONTRACT);
if (
  publishedContractDrift(
    readFileSync(join(root, EXPORTED_CONTRACT), 'utf8'),
    existsSync(published) ? readFileSync(published, 'utf8') : undefined
  )
) {
  console.error(
    `\nThe contract published by the web app (${PUBLISHED_CONTRACT}) is out of date.\n` +
      'Run `pnpm run openapi:sync`, review the diff and commit it.\n'
  );
  process.exit(1);
}

console.log('OpenAPI types and published contract match the exported contract.');
