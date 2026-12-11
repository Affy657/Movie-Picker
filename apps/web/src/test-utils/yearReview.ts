import type { GroupYearReview, YearReviewFilm } from '@/features/groups/yearReview/yearReviewApi';
import type { PersonalYearReview } from '@/features/groups/yearReview/personalYearReviewApi';

export function yearReviewFilm(
  title: string,
  overrides: Partial<YearReviewFilm> = {}
): YearReviewFilm {
  return {
    movieId: title,
    tmdbId: title.length,
    mediaType: 'movie',
    title,
    year: '2024',
    posterPath: `/${title}.jpg`,
    genreIds: [],
    nightDate: '2026-03-13',
    proposerName: 'Sarah',
    averageRating: 7,
    ratingCount: 3,
    ...overrides,
  };
}

export function groupYearReview(overrides: Partial<GroupYearReview> = {}): GroupYearReview {
  const best = yearReviewFilm('Past Lives', { averageRating: 8.67 });
  const worst = yearReviewFilm('Megalopolis', { averageRating: 3, nightDate: '2026-10-09' });
  const split = yearReviewFilm('The Substance', { averageRating: 5.5 });
  return {
    year: 2026,
    groupName: 'Jeudis ciné',
    members: [
      { userId: 'lea', displayName: 'Léa', avatarId: null },
      { userId: 'hugo', displayName: 'Hugo', avatarId: null },
    ],
    nightCount: 3,
    filmCount: 3,
    runtimeMinutes: 360,
    films: [best, split, worst],
    best,
    worst,
    topProposers: [{ userId: 'lea', displayName: 'Léa', avatarId: null, winningCount: 2 }],
    mostDivisive: { film: split, ratings: [2, 5, 9] },
    agreed: [],
    regulars: [],
    shareSlug: null,
    ...overrides,
  };
}

export function personalYearReview(
  overrides: Partial<PersonalYearReview> = {}
): PersonalYearReview {
  const best = yearReviewFilm('Past Lives', { averageRating: 8.67 });
  const worst = yearReviewFilm('Megalopolis', { averageRating: 3, nightDate: '2026-10-09' });
  return {
    year: 2026,
    me: { userId: 'lea', displayName: 'Léa', avatarId: null },
    nightCount: 2,
    filmCount: 2,
    runtimeMinutes: 240,
    films: [best, worst],
    best: { film: best, rating: 9 },
    worst: { film: worst, rating: 2 },
    contrarian: null,
    companions: [{ userId: 'hugo', displayName: 'Hugo', avatarId: null, nightCount: 2 }],
    ...overrides,
  };
}
