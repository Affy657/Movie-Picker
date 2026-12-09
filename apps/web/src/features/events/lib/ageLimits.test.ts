import { describe, expect, it } from 'vitest';
import { ageLimitLabel, ageRatingLabel, readAgeLimit } from './ageLimits';
import { t, type Translate } from '@/shared/i18n';

const inEnglish: Translate = (key, vars) => t(key, vars, 'en');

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

  it.each([
    [18, '-18'],
    [12, '-12'],
    [0, 'Tous publics'],
  ])('names the rating %s as %s', (rating, label) => {
    expect(ageRatingLabel(rating, t)).toBe(label);
  });

  it('tells a limit from a rating in English', () => {
    expect(ageLimitLabel(16, inEnglish)).toBe('Up to 16');
    expect(ageRatingLabel(18, inEnglish)).toBe('18+');
    expect(ageLimitLabel(0, inEnglish)).toBe('All ages');
  });
});
