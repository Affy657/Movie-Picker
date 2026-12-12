import { useState } from 'react';
import { usePersonalYearReview } from './useYearReview';
import { useYearReviewOpened } from './yearReviewOpened';
import { reviewYearShownOn } from './yearReviewWindow';

export type PersonalYearReviewEntry = { year: number; unopened: boolean };

export function usePersonalYearReviewEntry(): PersonalYearReviewEntry | null {
  const [year] = useState(() => reviewYearShownOn(new Date()));
  const { data: review } = usePersonalYearReview(year ?? 0, { enabled: year !== null });
  const opened = useYearReviewOpened(year ?? 0);
  if (year === null || !review || review.filmCount === 0) return null;
  return { year, unopened: !opened };
}
