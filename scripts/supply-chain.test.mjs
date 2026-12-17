import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { supplyChainAssetNames } from './release.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');

const deploy = read('.github/workflows/deploy.yml');
const scorecard = read('.github/workflows/scorecard.yml');
const readme = read('README.md');

function jobsOf(workflow) {
  const body = workflow.slice(workflow.indexOf('\njobs:\n'));
  const jobs = {};
  let current;
  for (const line of body.split('\n')) {
    const header = /^ {2}([a-z][a-z0-9-]*):$/.exec(line);
    if (header) {
      current = header[1];
      jobs[current] = '';
    } else if (current) {
      jobs[current] += `${line}\n`;
    }
  }
  return jobs;
}

const deployJobs = jobsOf(deploy);

function stepOf(job, needle) {
  const steps = job.split(/\n(?= {6}- )/);
  return steps.find((step) => step.includes(needle)) ?? '';
}

function permissionsOf(job) {
  const block = /\n {4}permissions:\n((?: {6}.+\n)+)/.exec(job);
  return block ? block[1] : '';
}

describe('deploy.yml supply chain', () => {
  it('attests the provenance and the SBOM of the API image it builds for the staging', () => {
    const image = deployJobs.image;
    const attestations = [...image.matchAll(/uses: actions\/attest@[0-9a-f]{40}/g)];
    assert.equal(attestations.length, 2, 'the image job attests the provenance and the SBOM');
    assert.match(image, /sbom-path:/);
    assert.match(permissionsOf(image), /attestations: write/);
  });

  it('names the attested image without the registry path, which would publish the project id', () => {
    const names = [...deploy.matchAll(/subject-name: (.+)/g)].map((match) => match[1].trim());
    assert.ok(names.length > 0, 'the image attestations name their subject');
    for (const name of names) {
      assert.doesNotMatch(name, /\$\{\{|docker\.pkg\.dev/);
    }
  });

  it('refuses an image whose provenance was not signed by this workflow on master', () => {
    const step = stepOf(deployJobs.image, 'gh attestation verify');
    assert.match(step, /--signer-workflow "\$GITHUB_REPOSITORY\/\.github\/workflows\/deploy\.yml"/);
    assert.match(step, /--source-ref refs\/heads\/master/);
    assert.doesNotMatch(
      step,
      /if: inputs\.stage/,
      'the staging rehearses the check production runs'
    );
  });

  it('signs the web build in a job that runs no code of the lockfile and holds no stage identity', () => {
    const signer = Object.entries(deployJobs).find(
      ([name, job]) => name !== 'image' && /attestations: write/.test(permissionsOf(job))
    );
    assert.ok(signer, 'a job attests the web build');
    const [, job] = signer;
    assert.match(job, /needs: build-front/);
    assert.match(job, /subject-checksums:/);
    assert.doesNotMatch(job, /setup-web|pnpm |environment:/);
  });

  it('publishes no web build before it is signed', () => {
    const signer = Object.keys(deployJobs).find(
      (name) => name !== 'image' && /attestations: write/.test(permissionsOf(deployJobs[name]))
    );
    const needs = /needs: \[([^\]]+)\]/.exec(deployJobs['deploy-front'])?.[1] ?? '';
    assert.ok(
      needs
        .split(',')
        .map((need) => need.trim())
        .includes(signer)
    );
    assert.match(deployJobs['deploy-front'], new RegExp(`needs\\.${signer}\\.result == 'success'`));
  });

  it('produces every file the release attaches', () => {
    for (const asset of supplyChainAssetNames()) {
      assert.ok(deploy.includes(asset), `deploy.yml produces ${asset}`);
    }
  });

  it('attaches the supply chain files to the release of the version production serves', () => {
    const publish = deployJobs['publish-release'];
    assert.match(publish, /gh release upload "\$tag" "\$\{attached\[@\]\}"/);
    assert.match(publish, /node scripts\/release\.mjs verification "\$version" "\$\{lanes\[@\]\}"/);
  });

  it('downloads the files of its own jobs by name and attaches only the expected ones', () => {
    const publish = deployJobs['publish-release'];
    assert.doesNotMatch(publish, /pattern:/);
    assert.match(publish, /name: supply-chain-api\n/);
    assert.match(publish, /name: supply-chain-web\n/);
    assert.match(publish, /node scripts\/release\.mjs assets/);
    assert.doesNotMatch(publish, /find "\$supply_chain"/);
  });

  it('tops up on a rerun only the release this very run published', () => {
    const publish = deployJobs['publish-release'];
    assert.match(publish, /marker="<!-- supply-chain-run: \$GITHUB_RUN_ID -->"/);
    assert.match(publish, /echo "\$marker"/);
    assert.match(publish, /contains\(\$marker\)/);
    assert.match(publish, /\.state == "uploaded"/);
  });

  it('stops when the list of files or lanes cannot be read', () => {
    const publish = deployJobs['publish-release'];
    assert.doesNotMatch(publish, /< <\(node/);
  });

  it('takes the SBOM of the image before the image carries its registry path', () => {
    const image = deployJobs.image;
    const sbom = image.indexOf('name: Image SBOM');
    const push = image.indexOf('name: Tag & push image');
    assert.ok(sbom >= 0 && push >= 0, 'both steps exist');
    assert.ok(sbom < push);
    const guard = stepOf(image, 'Keep the registry path out of the SBOM');
    assert.match(
      guard,
      /grep -qF -e "\/\$\{GCP_PROJECT_ID\}\/" -e docker\.pkg\.dev sbom\.cdx\.json/
    );
    assert.match(guard, /\[ ! -s sbom\.cdx\.json \]/);
  });

  it('binds the provenance and the published SBOM of the image to the deployed commit', () => {
    const verifications = [
      ...deployJobs.image.matchAll(/gh attestation verify[\s\S]*?\n(?! {12})/g),
    ];
    assert.equal(verifications.length, 2, 'the provenance and the SBOM are both verified');
    for (const [verification] of verifications) {
      assert.match(verification, /--source-digest "\$GITHUB_SHA"/);
      assert.match(verification, /--signer-workflow/);
    }
  });
});

describe('web SBOM', () => {
  it('lists the packages the service worker bundles, which only dependencies reach', () => {
    const manifest = JSON.parse(read('apps/web/package.json'));
    const imported = [...read('apps/web/src/sw.ts').matchAll(/from '([^'.][^']*)'/g)]
      .map(([, specifier]) => specifier)
      .filter((specifier) => !specifier.startsWith('@/'))
      .map((specifier) =>
        specifier
          .split('/')
          .slice(0, specifier.startsWith('@') ? 2 : 1)
          .join('/')
      );
    assert.ok(imported.length > 0, 'the service worker imports its packages');
    for (const name of imported) {
      assert.ok(name in manifest.dependencies, `${name} is a dependency of apps/web`);
    }
  });
});

describe('OpenSSF Scorecard', () => {
  const ALLOWED_ACTIONS = new Set([
    'actions/checkout',
    'actions/upload-artifact',
    'github/codeql-action/upload-sarif',
    'ossf/scorecard-action',
    'step-security/harden-runner',
  ]);

  it('publishes the score of master every week', () => {
    assert.match(scorecard, /uses: ossf\/scorecard-action@[0-9a-f]{40}/);
    assert.match(scorecard, /publish_results: true/);
    assert.match(scorecard, /push:\n {4}branches: \[master\]/);
    assert.match(scorecard, /schedule:/);
  });

  it('keeps to the restrictions under which the Scorecard API accepts the results', () => {
    assert.doesNotMatch(scorecard, /^(env|defaults):/m);
    assert.match(scorecard, /^permissions: \{\}$/m);
    assert.doesNotMatch(scorecard, /^ {4}(env|defaults|container|services):/m);
    for (const [, action] of scorecard.matchAll(/uses: ([^@\s]+)@/g)) {
      assert.ok(ALLOWED_ACTIONS.has(action), `${action} is not allowed next to the Scorecard step`);
    }
  });

  it('shows the score in the README', () => {
    assert.match(
      readme,
      /https:\/\/api\.scorecard\.dev\/projects\/github\.com\/Affy657\/Movie-Picker\/badge/
    );
  });
});
