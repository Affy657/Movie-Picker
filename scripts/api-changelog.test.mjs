import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  API_CHANGELOG,
  apiShape,
  changelogEntries,
  releaseCommitsFrom,
  releasedVersions,
  releaseTags,
} from './api-changelog.mjs';

function contract({ paths, schemas }) {
  const pathEntries = Object.entries(paths)
    .map(
      ([path, methods]) =>
        `  "${path}": {\n${methods.map((method) => `    ${method}: { responses: { 200: { content: never } } };`).join('\n')}\n  };`
    )
    .join('\n');
  const schemaEntries = Object.entries(schemas)
    .map(
      ([name, fields]) =>
        `    ${name}: {\n${fields.map((field) => `      ${field}: string;`).join('\n')}\n    };`
    )
    .join('\n');
  return `export interface paths {\n${pathEntries}\n}\nexport interface components {\n  schemas: {\n${schemaEntries}\n  };\n}\n`;
}

const before = contract({
  paths: { '/api/v1/events': ['get'], '/api/v1/old': ['get'], '/api/v1/scheduler/run': ['post'] },
  schemas: { EventResponse: ['id', 'title', 'legacy'], GoneResponse: ['id'] },
});

const after = contract({
  paths: {
    '/api/v1/events': ['get', 'post'],
    '/api/v1/lists': ['get'],
    '/api/v1/scheduler/sweep': ['post'],
    '/api/v1/kofi/webhook': ['post'],
    '/api/v1/admin/usage': ['get'],
  },
  schemas: { EventResponse: ['id', 'title', 'theme'], ListResponse: ['id'] },
});

describe('apiShape', () => {
  it('lists the public routes and the fields of every schema', () => {
    const shape = apiShape(after);

    assert.deepEqual(shape.routes, [
      'GET /api/v1/events',
      'GET /api/v1/lists',
      'POST /api/v1/events',
    ]);
    assert.deepEqual(shape.schemas, {
      EventResponse: ['id', 'theme', 'title'],
      ListResponse: ['id'],
    });
  });
});

describe('changelogEntries', () => {
  it('reports added and removed routes, and the fields that moved in schemas both versions share', () => {
    const [entry] = changelogEntries([
      { version: '1.1.0', date: '2026-12-01', contract: before },
      { version: '1.2.0', date: '2026-12-02', contract: after },
    ]);

    assert.deepEqual(entry, {
      version: '1.2.0',
      date: '2026-12-02',
      addedRoutes: ['GET /api/v1/lists', 'POST /api/v1/events'],
      removedRoutes: ['GET /api/v1/old'],
      addedFields: [{ schema: 'EventResponse', fields: ['theme'] }],
      removedFields: [{ schema: 'EventResponse', fields: ['legacy'] }],
    });
  });

  it('dates a change to the version that brought it, even past a release cut from an older branch', () => {
    const entries = changelogEntries([
      { version: '1.1.0', date: '2026-12-01', contract: before },
      { version: '1.2.0', date: '2026-12-02', contract: after },
      { version: '1.2.1', date: '2026-12-03', contract: before },
      { version: '1.3.0', date: '2026-12-04', contract: after },
    ]);

    assert.deepEqual(
      entries.map((entry) => entry.version),
      ['1.2.0']
    );
  });

  it('keeps the versions that changed the API, newest first, with their date', () => {
    const entries = changelogEntries([
      { version: '1.1.0', date: '2026-12-01', contract: before },
      { version: '1.2.0', date: '2026-12-02', contract: before },
      { version: '1.3.0', date: '2026-12-03', contract: after },
    ]);

    assert.deepEqual(
      entries.map((entry) => [entry.version, entry.date, entry.addedRoutes.length]),
      [['1.3.0', '2026-12-03', 2]]
    );
  });

  it('starts from the first version that has a contract', () => {
    const entries = changelogEntries([
      { version: '1.0.0', date: '2026-11-30', contract: null },
      { version: '1.1.0', date: '2026-12-01', contract: before },
      { version: '1.3.0', date: '2026-12-03', contract: after },
    ]);

    assert.deepEqual(
      entries.map((entry) => entry.version),
      ['1.3.0']
    );
  });
});

describe('releaseCommitsFrom', () => {
  it('finds the release commit of each version, the newest when a version was released twice', () => {
    const output = [
      'c3\t2026-12-14\tchore(release): 1.72.0',
      'c2\t2026-12-13\tchore(release): 1.71.0',
      'c1\t2026-12-12\tchore(release): 1.71.0',
      'c0\t2026-12-11\tchore(release): bump the next version',
    ].join('\n');

    assert.deepEqual(
      [...releaseCommitsFrom(output)],
      [
        ['1.72.0', { commit: 'c3', date: '2026-12-14' }],
        ['1.71.0', { commit: 'c2', date: '2026-12-13' }],
      ]
    );
  });
});

describe('releaseTags', () => {
  it('orders the published versions by version number', () => {
    const output = [
      'a\trefs/tags/v1.10.0',
      'b\trefs/tags/v1.9.2',
      'c\trefs/tags/v1.9.10',
      'd\trefs/tags/vnext',
    ].join('\n');

    assert.deepEqual(releaseTags(output), ['v1.9.2', 'v1.9.10', 'v1.10.0']);
  });
});

describe('releasedVersions', () => {
  it('counts the versions already on master that production has not served yet', () => {
    const commits = new Map([
      ['1.10.0', { commit: 'c2', date: '2026-12-02' }],
      ['1.9.2', { commit: 'c1', date: '2026-12-01' }],
    ]);

    assert.deepEqual(releasedVersions(['v1.9.1', 'v1.9.2'], commits), ['1.9.1', '1.9.2', '1.10.0']);
  });
});

describe('API_CHANGELOG', () => {
  it('is generated next to the API reference page', () => {
    assert.equal(API_CHANGELOG, 'apps/web/src/app/pages/apiDocs/generated/apiChangelog.json');
  });
});
