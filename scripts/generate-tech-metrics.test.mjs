import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  publishedReleases,
  readmeMetricsRow,
  sonarCoverageFloor,
  withReadmeMetrics,
  workflowJobs,
} from '../apps/web/scripts/generate-tech-metrics.mjs';

describe('publishedReleases', () => {
  it('counts the released versions of the changelog, not the pending section', () => {
    const changelog = [
      '# Journal des modifications',
      '## [Non publié]',
      '## [1.65.3] - 2026-12-12',
      '### Changed',
      '## [1.0.0] - 2026-05-19',
      '## [0.1.0] - 2026-02-27',
      '[1.65.3]: https://github.com/Affy657/Movie-Picker/compare/v1.65.2...v1.65.3',
    ].join('\n');

    assert.equal(publishedReleases(changelog), 3);
  });
});

describe('workflowJobs', () => {
  it('counts the jobs of a workflow, not their steps nor the triggers', () => {
    const workflow = [
      'on:',
      '  push:',
      '    branches: [master]',
      'jobs:',
      '  lint-web:',
      '    runs-on: ubuntu-24.04',
      '    steps:',
      '      - run: pnpm lint',
      '  e2e:',
      '    needs: lint-web',
    ].join('\n');

    assert.equal(workflowJobs(workflow), 2);
  });

  it('finds no job in a file without a jobs section', () => {
    assert.equal(workflowJobs('on:\n  push:\n'), 0);
  });
});

describe('readmeMetricsRow', () => {
  it('rounds the tests down to the hundred and spells the figures the way the README does', () => {
    assert.equal(
      readmeMetricsRow({ testCases: 11621, coverageFloor: 94, releases: 130 }),
      '| 11 600 tests | 94 % de couverture exigée | 130 versions en production | 0 issue SonarCloud |'
    );
  });

  it('keeps a figure under a thousand without a separator', () => {
    assert.equal(
      readmeMetricsRow({ testCases: 950, coverageFloor: 80, releases: 7 }),
      '| 900 tests | 80 % de couverture exigée | 7 versions en production | 0 issue SonarCloud |'
    );
  });
});

describe('withReadmeMetrics', () => {
  const row =
    '| 11 600 tests | 94 % de couverture exigée | 130 versions en production | 0 issue SonarCloud |';

  it('replaces the figures row of the README and nothing else', () => {
    const readme = [
      '## L’auteur',
      '',
      '| 10 800 tests | 86 % de couverture exigée | 95 versions en production | 0 issue SonarCloud |',
      '| :---: | :---: | :---: | :---: |',
      '',
      '| Fichier | Ce qu’il montre |',
    ].join('\n');

    assert.equal(
      withReadmeMetrics(readme, row),
      [
        '## L’auteur',
        '',
        row,
        '| :---: | :---: | :---: | :---: |',
        '',
        '| Fichier | Ce qu’il montre |',
      ].join('\n')
    );
  });

  it('fails when the README no longer has a figures row to rewrite', () => {
    assert.throws(() => withReadmeMetrics('# Movie Picker\n', row), /figures row/);
  });
});

describe('sonarCoverageFloor', () => {
  it('reads the coverage floor that the Sonar gate enforces', () => {
    assert.equal(sonarCoverageFloor("import x from 'y';\nconst COVERAGE_FLOOR = 94;\n"), 94);
  });
});
