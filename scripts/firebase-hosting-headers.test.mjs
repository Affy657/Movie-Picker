import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';

const config = JSON.parse(
  readFileSync(join(import.meta.dirname, '../infra/firebase-hosting.json'), 'utf8')
);

function servedHeader(path, name) {
  let value;
  for (const rule of config.headers) {
    if (matchesGlob(path, rule.glob) && name in rule.headers) value = rule.headers[name];
  }
  return value;
}

describe('firebase-hosting.json headers', () => {
  it('lets other sites embed the public images that e-mails and share previews load', () => {
    for (const path of [
      '/icons/clap-192x192.png',
      '/icons/clap-apple-touch-icon.png',
      '/logo.svg',
      '/favicon.svg',
      '/favicon.ico',
      '/og-image.png',
    ]) {
      assert.equal(servedHeader(path, 'Cross-Origin-Resource-Policy'), 'cross-origin', path);
    }
  });

  it('keeps every other file to the same site', () => {
    for (const path of [
      '/index.html',
      '/assets/index-AbC12345.js',
      '/sw.js',
      '/invitations/list.html',
    ]) {
      assert.equal(servedHeader(path, 'Cross-Origin-Resource-Policy'), 'same-site', path);
    }
  });
});

describe('firebase-hosting.json referrer policy', () => {
  it('sends only the origin as Referer, even to the API the site relays, so no invitation or reset token leaves in it', () => {
    for (const path of [
      '/',
      '/l/AbC123/rejoindre',
      '/g/AbC123/rejoindre',
      '/reset',
      '/verify-email',
      '/login',
      '/e/soiree-horreur',
    ]) {
      assert.equal(servedHeader(path, 'Referrer-Policy'), 'strict-origin', path);
    }
  });
});

describe('firebase-hosting.json cache headers', () => {
  it('asks browsers to revalidate every file and page the site serves itself', () => {
    for (const path of [
      '/',
      '/index.html',
      '/my-events',
      '/u/someone/listes/1',
      '/apix',
      '/cdnx',
    ]) {
      assert.equal(servedHeader(path, 'Cache-Control'), 'no-cache, must-revalidate', path);
    }
  });

  it('leaves the caching of the relayed API to the API itself', () => {
    for (const path of [
      '/api/v1/movies/tmdb/27205/details',
      '/api/v1/auth/me',
      '/cdn/v1/posters/tmdb/w185/abc.jpg',
      '/cdn/v1/fr-FR/movies/tmdb/27205/details',
    ]) {
      assert.equal(servedHeader(path, 'Cache-Control'), undefined, path);
    }
  });

  it('lets browsers keep the character portraits for a day', () => {
    assert.equal(
      servedHeader('/avatars/characters/sheriff.svg', 'Cache-Control'),
      'public, max-age=86400, must-revalidate'
    );
  });
});

describe('firebase-hosting.json indexing headers', () => {
  const noindexPaths = [
    '/statut',
    '/login',
    '/register',
    '/forgot-password',
    '/reset',
    '/verify-email',
    '/auth/callback',
    '/new',
    '/my-events',
    '/watchlist',
    '/notifications',
    '/settings',
    '/settings/profil',
    '/listes',
    '/listes/probe-list',
    '/listes/enregistrees/probe-list',
    '/listes/films-vus',
    '/groupes',
    '/groupes/probe-group',
    '/groupes/probe-group/a-voir-ensemble',
    '/films/recherche',
    '/films/similaires/27205',
    '/films/streaming/8',
    '/films/theme/annees-80',
    '/films/collection/328',
  ];

  const indexablePaths = [
    '/',
    '/decouvrir',
    '/nouveautes',
    '/tech',
    '/soutenir',
    '/assistants',
    '/films/tendances',
    '/films/au-cinema',
    '/films/les-plus-proposes',
    '/films/collections',
    '/films/themes',
    '/u/probe-handle',
    '/u/probe-handle/watchlist',
    '/u/probe-handle/listes/probe-list',
    '/film/27205-inception',
  ];

  it('keeps out of the index, from the response itself, every shell page the app marks noindex', () => {
    for (const path of noindexPaths) {
      assert.equal(servedHeader(path, 'X-Robots-Tag'), 'noindex, nofollow', path);
    }
  });

  it('never sends noindex on a page meant for search engines', () => {
    for (const path of indexablePaths) {
      assert.equal(servedHeader(path, 'X-Robots-Tag'), undefined, path);
    }
  });

  it('declares the canonical URL of the indexable pages served by the bare shell', () => {
    assert.equal(servedHeader('/', 'Link'), '<https://www.movie-picker.fr/>; rel="canonical"');
    assert.equal(
      servedHeader('/nouveautes', 'Link'),
      '<https://www.movie-picker.fr/nouveautes>; rel="canonical"'
    );
  });

  it('leaves the canonical of every other page to its own document', () => {
    for (const path of [...noindexPaths, ...indexablePaths].filter(
      (path) => path !== '/' && path !== '/nouveautes'
    )) {
      assert.equal(servedHeader(path, 'Link'), undefined, path);
    }
  });
});
