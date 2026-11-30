import { describe, expect, it } from 'vitest';
import { reviewYearShownOn } from './yearReviewWindow';

describe('the year review shown on the group page', () => {
  it('is the current year in December', () => {
    expect(reviewYearShownOn(new Date('2026-12-01T00:00:00Z'))).toBe(2026);
    expect(reviewYearShownOn(new Date('2026-12-31T23:59:00Z'))).toBe(2026);
  });

  it('is the previous year in January', () => {
    expect(reviewYearShownOn(new Date('2027-01-31T12:00:00Z'))).toBe(2026);
  });

  it('is none the rest of the year', () => {
    expect(reviewYearShownOn(new Date('2026-11-30T23:00:00Z'))).toBeNull();
    expect(reviewYearShownOn(new Date('2027-02-01T00:00:00Z'))).toBeNull();
  });
});
