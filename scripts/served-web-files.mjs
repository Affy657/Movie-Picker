import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUILD_HEADERS_FILE } from './build-headers.mjs';

const EXCLUDED = new Set(['route-assets.json', BUILD_HEADERS_FILE, 'prerendered/manifest.json']);

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function hostingPath(dist, file) {
  const rel = relative(dist, file).split(sep).join(posix.sep);
  if (rel.endsWith('.map') || EXCLUDED.has(rel) || rel.startsWith('prerendered/')) return null;
  return `/${rel}`;
}

function prerenderedFiles(dist) {
  const manifestPath = join(dist, 'prerendered', 'manifest.json');
  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : undefined;
  if (!Array.isArray(manifest) || manifest.length === 0) {
    throw new Error(
      'The prerender manifest is missing or empty: the build produced no prerendered route.'
    );
  }
  return manifest.map(({ route, file }) => ({
    path: posix.join(route, 'index.html'),
    file: join(dist, 'prerendered', file),
  }));
}

export function servedWebFiles(dist, { withPrerender = true } = {}) {
  const files = walk(dist).flatMap((file) => {
    const path = hostingPath(dist, file);
    return path ? [{ path, file }] : [];
  });
  return withPrerender ? [...files, ...prerenderedFiles(dist)] : files;
}

function byPath(left, right) {
  if (left.path === right.path) return 0;
  return left.path < right.path ? -1 : 1;
}

export function checksumLines(files) {
  return files.toSorted(byPath).map(({ path, file }) => {
    const digest = createHash('sha256').update(readFileSync(file)).digest('hex');
    return `${digest}  ${path.slice(1)}`;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2];
  if (!dist) {
    console.error('Usage: node scripts/served-web-files.mjs <dist>');
    process.exitCode = 1;
  } else {
    try {
      for (const line of checksumLines(servedWebFiles(resolve(dist)))) console.log(line);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }
}
