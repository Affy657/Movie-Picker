#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(
  web,
  '../api-dotnet/MoviePicker.Api/Infrastructure/Assistants/Mcp/App/movie-picker-app.html'
);
const checkOnly = process.argv.includes('--check');

async function bundleScript() {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    root: web,
    resolve: { alias: { '@': resolve(web, 'src') } },
    build: {
      write: false,
      minify: true,
      target: 'safari15',
      lib: {
        entry: resolve(web, 'src/mcpApp/main.ts'),
        formats: ['iife'],
        name: 'MoviePickerCard',
        fileName: () => 'card.js',
      },
    },
  });
  const results = Array.isArray(output) ? output : [output];
  const chunk = results
    .flatMap((result) => result.output)
    .find((item) => item.type === 'chunk' && item.isEntry);
  if (!chunk) throw new Error('The card bundle has no entry chunk.');
  return chunk.code.replaceAll('</script', '<\\/script').trim();
}

function logoDataUri() {
  const svg = readFileSync(resolve(web, 'public/logo.svg'));
  return `data:image/svg+xml;base64,${svg.toString('base64')}`;
}

const script = await bundleScript();
const html = readFileSync(resolve(web, 'mcp-app/card.html'), 'utf8')
  .replace('__LOGO__', () => logoDataUri())
  .replace('__STYLE__', () => readFileSync(resolve(web, 'mcp-app/card.css'), 'utf8').trim())
  .replace('__SCRIPT__', () => script);

if (checkOnly) {
  const committed = readFileSync(target, 'utf8');
  if (committed !== html) {
    console.error(
      'The Movie Picker card for Claude is out of date: run `pnpm --filter web build:mcp-app` and commit the HTML file.'
    );
    process.exit(1);
  }
  console.log('The Movie Picker card for Claude is up to date.');
} else {
  writeFileSync(target, html);
  console.log(`Wrote ${target} (${html.length} characters).`);
}
