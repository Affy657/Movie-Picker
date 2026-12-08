import { describe, expect, it } from 'vitest';
import { ageLimitLabel, readAgeLimit } from './ageLimits';
import { t } from '@/shared/i18n';

describe('ageLimits', () => {
  it.each([
    [16, 16],
    [0, 0],
    [null, null],
    [14, null],
    ['12', null],
    [undefined, null],
  ])('reads %s as the age limit %s', (raw, expected) => {
    expect(readAgeLimit(raw)).toBe(expected);
  });

  it.each([
    [16, '-16'],
    [10, '-10'],
    [0, 'Tous publics'],
  ])('names the limit %s as %s', (limit, label) => {
    expect(ageLimitLabel(limit, t)).toBe(label);
  });
});
