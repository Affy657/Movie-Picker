import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { checksumLines, servedWebFiles } from './served-web-files.mjs';

let dist;

function write(path, content) {
  const file = join(dist, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

before(() => {
  dist = mkdtempSync(join(tmpdir(), 'served-web-files-'));
  write('index.html', '<html>shell</html>');
  write('assets/index-abc.js', 'console.log(1)');
  write('assets/index-abc.js.map', '{}');
  write('route-assets.json', '{}');
  write('security-headers.json', '{}');
  write('prerendered/manifest.json', JSON.stringify([{ route: '/tech', file: 'tech.html' }]));
  write('prerendered/tech.html', '<html>tech</html>');
});

after(() => rmSync(dist, { recursive: true, force: true }));

describe('servedWebFiles', () => {
  it('lists every file Hosting serves, at the path it serves it', () => {
    const paths = servedWebFiles(dist).map((file) => file.path);
    assert.deepEqual(paths.sort(), ['/assets/index-abc.js', '/index.html', '/tech/index.html']);
  });

  it('serves a prerendered route from its file of the prerender folder', () => {
    const tech = servedWebFiles(dist).find((file) => file.path === '/tech/index.html');
    assert.equal(tech.file, join(dist, 'prerendered', 'tech.html'));
  });

  it('leaves the prerendered routes out of a folder published without them', () => {
    const paths = servedWebFiles(dist, { withPrerender: false }).map((file) => file.path);
    assert.deepEqual(paths.sort(), ['/assets/index-abc.js', '/index.html']);
  });

  it('refuses a build without its prerender manifest', () => {
    const empty = mkdtempSync(join(tmpdir(), 'served-web-files-empty-'));
    writeFileSync(join(empty, 'index.html'), '<html></html>');
    try {
      assert.throws(() => servedWebFiles(empty), /prerender manifest/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe('checksumLines', () => {
  it('writes one sha256sum line per served file, named by its path without the leading slash', () => {
    assert.deepEqual(checksumLines(servedWebFiles(dist)), [
      `${sha256('console.log(1)')}  assets/index-abc.js`,
      `${sha256('<html>shell</html>')}  index.html`,
      `${sha256('<html>tech</html>')}  tech/index.html`,
    ]);
  });
});
