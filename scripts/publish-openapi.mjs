#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
export const EXPORTED_CONTRACT = 'artifacts/openapi-v1.json';
export const PUBLISHED_CONTRACT = 'apps/web/public/openapi-v1.json';

export function publishedContract(exported) {
  return `${JSON.stringify(JSON.parse(exported))}\n`;
}

export function publishedContractDrift(exported, published) {
  return published !== publishedContract(exported);
}

function main() {
  const exported = readFileSync(join(root, EXPORTED_CONTRACT), 'utf8');
  writeFileSync(join(root, PUBLISHED_CONTRACT), publishedContract(exported));
  console.log('OpenAPI contract published to', PUBLISHED_CONTRACT);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
