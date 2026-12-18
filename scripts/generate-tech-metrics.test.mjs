import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { publishedReleases, workflowJobs } from '../apps/web/scripts/generate-tech-metrics.mjs';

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
