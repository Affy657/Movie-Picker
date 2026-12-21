import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cloudRunModule = readFileSync(
  join(root, 'infra/terraform/modules/cloud-run-api/main.tf'),
  'utf8'
);

function secretUrlMarkers() {
  const list = /secret_url_markers\s*=\s*\[([\s\S]*?)\]/.exec(cloudRunModule);
  assert.ok(list, 'the cloud-run-api module declares local.secret_url_markers');
  return [...list[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
}

function secretUrlsFilteredFields() {
  const exclusion =
    /resource "google_logging_project_exclusion" "secret_urls" \{([\s\S]*?)\n\}/.exec(
      cloudRunModule
    );
  assert.ok(exclusion, 'the cloud-run-api module declares the secret_urls exclusion');
  const fields = /for field in \[([^\]]*)\]/.exec(exclusion[1]);
  assert.ok(fields, 'the secret_urls filter tests every marker against a list of fields');
  assert.match(exclusion[1], /local\.secret_url_markers/);
  return [...fields[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

function excluded(url) {
  const lowered = url.toLowerCase();
  return secretUrlMarkers().some((marker) => lowered.includes(marker.toLowerCase()));
}

describe('Cloud Run request log exclusion of secret URLs', () => {
  it('reads the request URL and the Referer, which carries the address of the page that sent the request', () => {
    assert.deepEqual(secretUrlsFilteredFields().sort(), ['referer', 'requestUrl']);
  });

  it('drops the API requests whose URL carries a secret', () => {
    for (const url of [
      'https://www.movie-picker.fr/api/v1/lists/join/AbC123',
      'https://api.movie-picker.fr/api/v1/groups/join/AbC123',
      'https://api.movie-picker.fr/api/v1/auth/google/start?returnTo=%2Fl%2FAbC123%2Frejoindre',
      'https://api.movie-picker.fr/api/v1/auth/github/start?returnTo=%2Fg%2FAbC123%2Frejoindre',
      'https://www.movie-picker.fr/e/soiree-horreur?revenir=AbC123',
      'https://www.movie-picker.fr/e/soiree-horreur?host=AbC123',
      'https://api.movie-picker.fr/api/v1/auth/google/start?returnTo=%2Fe%2Fsoiree%3Frevenir%3DAbC123',
    ]) {
      assert.ok(excluded(url), url);
    }
  });

  it('drops the requests sent from a page whose address carries a secret', () => {
    for (const referer of [
      'https://www.movie-picker.fr/l/AbC123/rejoindre',
      'https://www.movie-picker.fr/g/AbC123/rejoindre',
      'https://www.movie-picker.fr/reset?token=AbC123',
      'https://www.movie-picker.fr/verify-email?token=AbC123',
      'https://www.movie-picker.fr/login?returnTo=%2Fl%2FAbC123%2Frejoindre',
      'https://www.movie-picker.fr/register?returnTo=%2Fg%2FAbC123%2Frejoindre',
      'https://www.movie-picker.fr/e/soiree-horreur?revenir=AbC123',
      'https://www.movie-picker.fr/login?returnTo=%2Fe%2Fsoiree%3Frevenir%3DAbC123',
    ]) {
      assert.ok(excluded(referer), referer);
    }
  });

  it('keeps the requests of every other page, so the latency and error logs still see them', () => {
    for (const url of [
      'https://www.movie-picker.fr/',
      'https://www.movie-picker.fr/e/soiree-horreur',
      'https://www.movie-picker.fr/listes/abc',
      'https://www.movie-picker.fr/groupes/abc',
      'https://www.movie-picker.fr/film/27205',
      'https://www.movie-picker.fr/login?returnTo=%2Fe%2Fsoiree-horreur',
      'https://www.movie-picker.fr/api/v1/lists/abc',
      'https://www.movie-picker.fr/api/v1/groups/abc/members',
      'https://www.movie-picker.fr/cdn/v1/fr-FR/movies/tmdb/27205/details',
    ]) {
      assert.ok(!excluded(url), url);
    }
  });
});
