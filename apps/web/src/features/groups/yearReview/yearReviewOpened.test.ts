import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { markYearReviewOpened, useYearReviewOpened } from './yearReviewOpened';

describe('the opened state of my year review', () => {
  afterEach(() => localStorage.clear());

  it('starts unopened', () => {
    const { result } = renderHook(() => useYearReviewOpened(2026));

    expect(result.current).toBe(false);
  });

  it('turns opened for every reader once the review of that year is opened', () => {
    const { result } = renderHook(() => useYearReviewOpened(2026));

    act(() => markYearReviewOpened(2026));

    expect(result.current).toBe(true);
    expect(renderHook(() => useYearReviewOpened(2026)).result.current).toBe(true);
  });

  it('keeps the review of the next year unopened', () => {
    markYearReviewOpened(2026);

    expect(renderHook(() => useYearReviewOpened(2027)).result.current).toBe(false);
  });
});
