import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PUBLISHED_CONTRACT,
  publishedContract,
  publishedContractDrift,
  withoutConsole,
} from './publish-openapi.mjs';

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

    assert.equal(
      published,
      '{"openapi":"3.0.4","paths":{"/health":{"get":{"summary":"Liveness probe"}}}}\n'
    );
    assert.deepEqual(JSON.parse(published), JSON.parse(exported));
  });

  it('is served by the web app as a static file', () => {
    assert.equal(PUBLISHED_CONTRACT, 'apps/web/public/openapi-v1.json');
  });
});

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const answering = (name) => ({
  responses: { 200: { content: { 'application/json': { schema: ref(name) } } } },
});

const withConsole = {
  openapi: '3.0.4',
  paths: {
    '/api/v1/auth/me': { get: answering('UserProfileResponse') },
    '/api/v1/admin/usage': { get: answering('AdminUsageResponse') },
    '/api/v1/admin/audit': { get: answering('AdminAuditPageResponse') },
    '/api/v1/administrators': { get: answering('ApiErrorResponse') },
  },
  components: {
    schemas: {
      UserProfileResponse: { properties: { banner: ref('ProfileBannerResponse') } },
      ProfileBannerResponse: { type: 'object' },
      AdminUsageResponse: {
        properties: { accounts: ref('AdminAccountsFigures'), banner: ref('ProfileBannerResponse') },
      },
      AdminAccountsFigures: { type: 'object' },
      AdminAuditPageResponse: { properties: { items: { items: ref('AdminAuditEntryResponse') } } },
      AdminAuditEntryResponse: { type: 'object' },
      ApiErrorResponse: { type: 'object' },
      LeftOverResponse: { type: 'object' },
    },
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: '__session' } },
  },
};

describe('withoutConsole', () => {
  it('drops the administration routes and the schemas only they reach', () => {
    const published = withoutConsole(withConsole);

    assert.deepEqual(Object.keys(published.paths), ['/api/v1/auth/me', '/api/v1/administrators']);
    assert.deepEqual(Object.keys(published.components.schemas), [
      'UserProfileResponse',
      'ProfileBannerResponse',
      'ApiErrorResponse',
      'LeftOverResponse',
    ]);
    assert.deepEqual(published.components.securitySchemes, withConsole.components.securitySchemes);
  });

  it('is applied to the copy the web app serves', () => {
    const published = JSON.parse(publishedContract(JSON.stringify(withConsole)));

    assert.equal(published.paths['/api/v1/admin/usage'], undefined);
    assert.equal(published.components.schemas.AdminAuditEntryResponse, undefined);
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
