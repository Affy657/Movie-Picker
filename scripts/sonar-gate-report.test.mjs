import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  duplicatedFiles,
  failingConditionLines,
  issueLines,
  scopeQuery,
} from './sonar-gate-report.mjs';

describe('sonar-gate-report', () => {
  it('queries a pull request by its number and anything else by its branch', () => {
    assert.equal(scopeQuery({ branch: 'feat/x', pullRequest: '42' }), '&pullRequest=42');
    assert.equal(scopeQuery({ branch: 'feat/x y', pullRequest: '' }), '&branch=feat%2Fx%20y');
  });

  it('turns each failing condition into an error annotation', () => {
    const lines = failingConditionLines({
      conditions: [
        { status: 'OK', metricKey: 'coverage' },
        {
          status: 'ERROR',
          metricKey: 'new_duplicated_lines_density',
          actualValue: '1.2',
          comparator: 'GT',
          errorThreshold: '0',
        },
      ],
    });

    assert.deepEqual(lines, ['::error::new_duplicated_lines_density = 1.2 (threshold GT 0)']);
  });

  it('places each issue on its file and line', () => {
    const lines = issueLines([
      {
        rule: 'S1192',
        type: 'CODE_SMELL',
        severity: 'MINOR',
        component: 'p:a.cs',
        line: 7,
        message: 'm',
      },
      { rule: 'S2', component: 'p:b.ts', message: 'n' },
    ]);

    assert.deepEqual(lines, [
      '::error::S1192 CODE_SMELL MINOR p:a.cs:7 m',
      '::error::S2   p:b.ts:? n',
    ]);
  });

  it('lists the duplicated files with their new, total and density', () => {
    const rows = duplicatedFiles({
      components: [
        {
          path: 'a.ts',
          measures: [
            { metricKey: 'new_duplicated_lines', periods: [{ value: '4' }] },
            { metricKey: 'duplicated_lines', value: '10' },
            { metricKey: 'duplicated_lines_density', value: '2.5' },
          ],
        },
        { path: 'b.ts', measures: [] },
      ],
    });

    assert.deepEqual(rows, ['  4 / 10 / 2.5%  a.ts']);
  });
});
