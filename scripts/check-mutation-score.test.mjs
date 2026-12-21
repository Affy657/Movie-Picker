import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mutationFloor, mutationScore, verdict, RAISE_MARGIN } from './check-mutation-score.mjs';

const reportOf = (...statuses) => ({
  files: {
    'Domain/A.cs': { mutants: statuses.slice(0, 2).map((status) => ({ status })) },
    'Domain/B.cs': { mutants: statuses.slice(2).map((status) => ({ status })) },
  },
});

describe('check-mutation-score', () => {
  it('counts killed and timed out mutants as detected, survived and uncovered ones as missed', () => {
    const result = mutationScore(
      reportOf(
        'Killed',
        'Timeout',
        'Survived',
        'NoCoverage',
        'CompileError',
        'Ignored',
        'Killed',
        'Killed'
      )
    );

    assert.deepEqual(result, { detected: 4, undetected: 2, score: (4 / 6) * 100 });
  });

  it('has no score when no mutant was tested', () => {
    assert.equal(mutationScore(reportOf('CompileError', 'Ignored')).score, null);
    assert.equal(verdict({ score: null }, 70).failed, true);
  });

  it('reads the floor from thresholds.break and refuses a config without one', () => {
    assert.equal(mutationFloor({ 'stryker-config': { thresholds: { break: 72 } } }), 72);
    assert.throws(() => mutationFloor({ 'stryker-config': { thresholds: { break: 0 } } }));
    assert.throws(() => mutationFloor({ 'stryker-config': {} }));
  });

  it('fails below the floor and passes on it', () => {
    assert.match(verdict({ score: 69.99 }, 70).message, /69\.99% < 70% required/);
    assert.deepEqual(verdict({ score: 70 }, 70), { failed: false, message: null });
  });

  it(`asks to raise the floor once the score is ${RAISE_MARGIN} points above it`, () => {
    assert.equal(verdict({ score: 70 + RAISE_MARGIN - 0.01 }, 70).message, null);
    const { failed, message } = verdict({ score: 74.5 }, 70);
    assert.equal(failed, false);
    assert.match(message, /74\.50% is 2 points above the floor: raise thresholds\.break .* to 74/);
  });
});
