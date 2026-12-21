import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_TARGET, RULES_FILE, ZAP_IMAGE, parseRules, zapArguments } from './scan-dast.mjs';

describe('parseRules', () => {
  it('reads one rule per line: alert id, level and the reason it has that level', () => {
    assert.deepEqual(parseRules('10015\tIGNORE\tno-cache is wanted\n\n10027\tFAIL\tnever\n'), [
      { id: '10015', level: 'IGNORE', reason: 'no-cache is wanted' },
      { id: '10027', level: 'FAIL', reason: 'never' },
    ]);
  });

  it('refuses a rule without its reason', () => {
    assert.throws(() => parseRules('10015\tIGNORE\n'), /reason/);
    assert.throws(() => parseRules('10015\tIGNORE\t   \n'), /reason/);
  });

  it('refuses a level ZAP does not know', () => {
    assert.throws(() => parseRules('10015\tSKIP\twhatever\n'), /SKIP/);
  });

  it('refuses an id that is not a ZAP alert id, or one given twice', () => {
    assert.throws(() => parseRules('abc\tIGNORE\tx\n'), /abc/);
    assert.throws(() => parseRules('10015\tIGNORE\tx\n10015\tWARN\ty\n'), /twice/);
  });

  it('keeps the rules of the repository readable', () => {
    const rules = parseRules(readFileSync(join(import.meta.dirname, '..', RULES_FILE), 'utf8'));
    assert.ok(rules.length > 0);
  });
});

describe('zapArguments', () => {
  it('runs the passive baseline of the pinned image against the target, reports in the mounted folder', () => {
    const args = zapArguments({ target: DEFAULT_TARGET, reportDir: '/tmp/dast', extra: [] });

    assert.deepEqual(args.slice(0, 4), [
      '-v',
      '/tmp/dast:/zap/wrk:rw',
      ZAP_IMAGE,
      'zap-baseline.py',
    ]);
    assert.deepEqual(args.slice(4, 6), ['-t', 'https://staging.movie-picker.fr']);
    for (const option of ['-c', '-r', '-J', '-w']) assert.ok(args.includes(option), option);
    assert.equal(args[args.indexOf('-c') + 1], 'rules.tsv');
  });

  it('passes the extra options to zap-baseline.py after its own', () => {
    const args = zapArguments({
      target: 'https://example.test',
      reportDir: '/r',
      extra: ['-m', '5'],
    });

    assert.deepEqual(args.slice(-2), ['-m', '5']);
  });

  it('pins the image by digest', () => {
    assert.match(ZAP_IMAGE, /^zaproxy\/zap-stable:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
  });
});
