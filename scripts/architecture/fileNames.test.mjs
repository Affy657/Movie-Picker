import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { caseOnlyNameViolations } from './fileNames.mjs';

describe('file names that only differ by case', () => {
  it('refuses two modules of one directory that Windows and macOS resolve to the same import', () => {
    const violations = caseOnlyNameViolations([
      'apps/web/src/app/pages/releaseNotes/ReleaseTimeline.tsx',
      'apps/web/src/app/pages/releaseNotes/releaseTimeline.ts',
      'apps/web/src/app/pages/releaseNotes/ReleaseEntry.tsx',
    ]);

    assert.equal(violations.length, 1);
    assert.match(violations[0], /releaseNotes\/ReleaseTimeline\.tsx and .*releaseTimeline\.ts/);
  });

  it('accepts a module and its test, a CSS module and the same name in another directory', () => {
    assert.deepEqual(
      caseOnlyNameViolations([
        'apps/web/src/app/pages/releaseNotes/ReleaseTimeline.tsx',
        'apps/web/src/app/pages/releaseNotes/ReleaseTimeline.test.tsx',
        'apps/web/src/app/pages/releaseNotes/ReleaseTimeline.module.css',
        'apps/web/src/app/pages/releaseNotes/releaseTimelineModel.ts',
        'apps/web/src/app/pages/other/releaseTimeline.ts',
      ]),
      []
    );
  });
});
