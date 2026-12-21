#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
export const EXPORTED_CONTRACT = 'artifacts/openapi-v1.json';
export const PUBLISHED_CONTRACT = 'apps/web/public/openapi-v1.json';

const CONSOLE_PATH = /^\/api\/v1\/admin(\/|$)/;
const SCHEMA_REF = '#/components/schemas/';

function referencedSchemas(node, found = new Set()) {
  if (Array.isArray(node)) {
    for (const item of node) referencedSchemas(item, found);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string' && value.startsWith(SCHEMA_REF)) {
        found.add(value.slice(SCHEMA_REF.length));
      } else {
        referencedSchemas(value, found);
      }
    }
  }
  return found;
}

function reachableSchemas(contract) {
  const { schemas = {}, ...otherComponents } = contract.components ?? {};
  const pending = [...referencedSchemas([contract.paths, otherComponents])];
  const reached = new Set();
  while (pending.length > 0) {
    const name = pending.pop();
    if (reached.has(name)) continue;
    reached.add(name);
    pending.push(...referencedSchemas(schemas[name]));
  }
  return reached;
}

export function withoutConsole(contract) {
  const paths = Object.fromEntries(
    Object.entries(contract.paths ?? {}).filter(([path]) => !CONSOLE_PATH.test(path))
  );
  const publicContract = { ...contract, paths };
  const schemas = contract.components?.schemas;
  if (!schemas) return publicContract;
  const reachedBefore = reachableSchemas(contract);
  const reachedAfter = reachableSchemas(publicContract);
  const consoleOnly = new Set([...reachedBefore].filter((name) => !reachedAfter.has(name)));
  return {
    ...publicContract,
    components: {
      ...contract.components,
      schemas: Object.fromEntries(
        Object.entries(schemas).filter(([name]) => !consoleOnly.has(name))
      ),
    },
  };
}

export function publishedContract(exported) {
  return `${JSON.stringify(withoutConsole(JSON.parse(exported)))}\n`;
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
