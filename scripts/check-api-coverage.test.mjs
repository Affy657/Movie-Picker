import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-api-coverage.mjs');

function resultsWith(sequenceCoverage, branchCoverage) {
  const directory = mkdtempSync(join(tmpdir(), 'api-coverage-'));
  const run = join(directory, 'a1b2');
  mkdirSync(run);
  writeFileSync(
    join(run, 'coverage.opencover.xml'),
    `<CoverageSession><Summary numSequencePoints="10" sequenceCoverage="${sequenceCoverage}" branchCoverage="${branchCoverage}" /><Modules /></CoverageSession>`
  );
  return directory;
}

function gate(directory) {
  return spawnSync(process.execPath, [script, directory], { encoding: 'utf8' });
}

describe('check-api-coverage', () => {
  it('passes when lines and branches reach their floor', () => {
    const result = gate(resultsWith('91', '82'));

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /API line coverage:\s+91%/);
  });

  for (const [sequence, branch, message] of [
    ['90.99', '84', /line coverage 90\.99% < 91%/],
    ['95', '81.5', /branch coverage 81\.5% < 82%/],
  ]) {
    it(`fails below a floor (${sequence} / ${branch})`, () => {
      const result = gate(resultsWith(sequence, branch));

      assert.equal(result.status, 1);
      assert.match(result.stderr, message);
    });
  }

  it('fails when the tests left no report', () => {
    const result = gate(mkdtempSync(join(tmpdir(), 'api-coverage-')));

    assert.equal(result.status, 1);
    assert.match(result.stderr, /OpenCover coverage report not found/);
  });
});
