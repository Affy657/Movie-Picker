import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PUBLISHED_CONTRACT, publishedContract, publishedContractDrift } from './publish-openapi.mjs';

const exported = `{
  "openapi": "3.0.4",
  "paths": {
    "/health": { "get": { "summary": "Liveness probe" } }
  }
}
`;

describe('publishedContract', () => {
  it('serves the exported contract on one line, without changing a value', () => {
    const published = publishedContract(exported);

    assert.equal(published, '{"openapi":"3.0.4","paths":{"/health":{"get":{"summary":"Liveness probe"}}}}\n');
    assert.deepEqual(JSON.parse(published), JSON.parse(exported));
  });

  it('is served by the web app as a static file', () => {
    assert.equal(PUBLISHED_CONTRACT, 'apps/web/public/openapi-v1.json');
  });
});

describe('publishedContractDrift', () => {
  it('accepts a published copy that matches the exported contract', () => {
    assert.equal(publishedContractDrift(exported, publishedContract(exported)), false);
  });

  it('flags a published copy that lags behind the exported contract', () => {
    const older = publishedContract(exported.replace('Liveness probe', 'Health'));

    assert.equal(publishedContractDrift(exported, older), true);
  });

  it('flags a missing published copy', () => {
    assert.equal(publishedContractDrift(exported, undefined), true);
  });
});
