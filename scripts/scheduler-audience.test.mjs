import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');

const deploy = read('.github/workflows/deploy.yml');
const production = read('infra/terraform/environments/production/main.tf');
const staging = read('infra/terraform/environments/staging/main.tf');
const [productionBranch, stagingBranch] = deploy
  .slice(
    deploy.indexOf('if [ "$STAGE" = "production" ]; then'),
    deploy.indexOf('SCHEDULER_ENV="##')
  )
  .split(/^ {10}else$/m);

const queueOf = (root) =>
  /module "letterboxd_imports" \{[^}]*?^\s*name\s*=\s*"([^"]+)"/ms.exec(root)?.[1];
const assigned = (branch, variable) =>
  new RegExp(`^\\s*${variable}="?([^"\\s]+)"?$`, 'm').exec(branch)?.[1];

describe('the audience of the scheduled passes', () => {
  it('is the public API URL in both the jobs Terraform signs and the API deploy.yml configures', () => {
    const apiDomain = /^\s*api_domain\s*=\s*"([^"]+)"/m.exec(production)?.[1];
    const tokenAudience = /^\s*scheduler_oidc_audience\s*=\s*"([^"]+)"/m.exec(production)?.[1];
    const productionApiUrl = /^\s*PRODUCTION_API_URL:\s*(\S+)\s*$/m.exec(deploy)?.[1];

    assert.equal(tokenAudience, 'https://${local.api_domain}');
    assert.equal(productionApiUrl, `https://${apiDomain}`);
    assert.match(deploy, /SCHEDULER_OIDC_AUDIENCE=\$\{CALLER_AUDIENCE\}##/);
    assert.equal(assigned(productionBranch, 'CALLER_AUDIENCE'), '$PRODUCTION_API_URL');
  });

  it('is the staging API URL on the staging', () => {
    const domain = /^\s*domain\s*=\s*"([^"]+)"/m.exec(staging)?.[1];
    const stagingApiUrl = /^\s*STAGING_API_URL:\s*(\S+)\s*$/m.exec(deploy)?.[1];

    assert.equal(stagingApiUrl, `https://${domain}`);
    assert.equal(assigned(stagingBranch, 'CALLER_AUDIENCE'), '$STAGING_API_URL');
  });
});

describe('the queue of the Letterboxd imports', () => {
  it('is the one Terraform creates for the stage', () => {
    assert.ok(queueOf(production));
    assert.equal(assigned(productionBranch, 'IMPORT_QUEUE'), queueOf(production));
    assert.equal(assigned(stagingBranch, 'IMPORT_QUEUE'), queueOf(staging));
    assert.notEqual(queueOf(production), queueOf(staging));
  });

  it('calls the staging back under an account the production refuses', () => {
    const caller =
      /resource "google_service_account" "task_caller" \{[^}]*?account_id\s*=\s*"([^"]+)"/s;

    assert.equal(assigned(productionBranch, 'CALLER_ACCOUNT'), '$SCHEDULER_SERVICE_ACCOUNT_NAME');
    assert.equal(assigned(stagingBranch, 'CALLER_ACCOUNT'), caller.exec(staging)?.[1]);
  });
});
