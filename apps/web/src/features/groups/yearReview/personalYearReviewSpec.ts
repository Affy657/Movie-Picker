import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { formatRating } from '@/shared/utils/formatRating';
import type { PersonalYearReview } from './personalYearReviewApi';
import {
  cardSpec,
  decadesContent,
  filmsDetail,
  hasBusiestMonth,
  hasTimeTravel,
  largePosterOf,
  MAX_COVER_POSTERS,
  MAX_PROPOSERS,
  monthsContent,
  mosaicPosters,
  personOf,
  ratingText,
  seenText,
  summaryPosters,
  type CardContent,
  type YearReviewCardKind,
  type YearReviewDeck,
  type YearReviewRowSpec,
  type YearReviewSpecOptions,
} from './yearReviewSpec';

export type PersonalYearReviewCardKind = Exclude<YearReviewCardKind, 'proposers' | 'divisive'>;

type RatedFilm = NonNullable<PersonalYearReview['best']>;

function personalCardKinds(review: PersonalYearReview): PersonalYearReviewCardKind[] {
  const kinds: PersonalYearReviewCardKind[] = ['cover', 'films'];
  if (hasBusiestMonth(review)) kinds.push('months');
  if (review.best && review.worst) kinds.push('best', 'worst');
  if (review.companions.length > 0) kinds.push('companions');
  if (review.contrarian) kinds.push('contrarian');
  if (hasTimeTravel(review)) kinds.push('decades');
  kinds.push('summary');
  return kinds;
}

function ratedFilmCard(
  label: string,
  rated: RatedFilm | null,
  options: YearReviewSpecOptions,
  detail: string | null = null
): CardContent {
  if (!rated) return { headline: label };
  return {
    headline: label,
    posters: [largePosterOf(rated.film)],
    film: {
      title: rated.film.title,
      ratingValue: rated.rating,
      ratingText: ratingText(rated.rating, options, 0),
    },
    detail: detail ?? seenText(rated.film, options),
  };
}

function nightsText(count: number, options: YearReviewSpecOptions): string {
  return pluralizeCount(
    count,
    'groups.yearReview.summaryNightsOne',
    'groups.yearReview.summaryNights',
    options.t
  );
}

function summaryRows(
  review: PersonalYearReview,
  options: YearReviewSpecOptions
): YearReviewRowSpec[] {
  const { t, scale, locale } = options;
  const rows: YearReviewRowSpec[] = [
    {
      label: t('groups.yearReview.summaryFilms'),
      value: String(review.filmCount),
      detail: nightsText(review.nightCount, options),
    },
  ];
  const rated = (label: string, film: RatedFilm | null) => {
    const detail = film ? ratingText(film.rating, options, 0) : null;
    if (film && detail) rows.push({ label, value: film.film.title, detail });
  };
  rated(t('groups.yearReview.summaryBest'), review.best);
  rated(t('groups.yearReview.summaryWorst'), review.worst);
  if (review.contrarian) {
    const bare = (value: number) => formatRating(value, scale, locale, { withMax: false });
    rows.push({
      label: t('groups.yearReview.contrarian'),
      value: review.contrarian.film.title,
      detail: t('groups.yearReview.summaryAgainst', {
        mine: bare(review.contrarian.rating),
        others: bare(review.contrarian.othersAverage),
      }),
    });
  }
  const companion = review.companions[0];
  if (companion) {
    rows.push({
      label: t('groups.yearReview.summaryCompanion'),
      value: companion.displayName,
      detail: nightsText(companion.nightCount, options),
    });
  }
  return rows;
}

function cardContent(
  review: PersonalYearReview,
  kind: PersonalYearReviewCardKind,
  options: YearReviewSpecOptions
): CardContent {
  const { t } = options;
  switch (kind) {
    case 'cover':
      return {
        headline: String(review.year),
        subline: review.me.displayName,
        detail: t('groups.yearReview.coverSubtitle'),
        posters: review.films.slice(0, MAX_COVER_POSTERS).map(largePosterOf),
      };
    case 'films':
      return {
        headline: pluralizeCount(
          review.filmCount,
          'groups.yearReview.filmsOne',
          'groups.yearReview.films',
          t
        ),
        subline: t(
          review.filmCount === 1
            ? 'groups.yearReview.seenAtNightsOne'
            : 'groups.yearReview.seenAtNights'
        ),
        detail: filmsDetail(review, t),
        posters: mosaicPosters(review.films),
      };
    case 'months':
      return monthsContent(review, options);
    case 'decades':
      return decadesContent(review, options);
    case 'best':
      return ratedFilmCard(t('groups.yearReview.best'), review.best, options);
    case 'worst':
      return ratedFilmCard(t('groups.yearReview.worst'), review.worst, options);
    case 'companions': {
      const first = review.companions[0];
      return {
        headline: t('groups.yearReview.companions'),
        people: review.companions
          .slice(0, MAX_PROPOSERS)
          .map((person) => personOf(person, String(person.nightCount))),
        detail: first
          ? pluralizeCount(
              first.nightCount,
              'groups.yearReview.companionDetailOne',
              'groups.yearReview.companionDetail',
              t
            )
          : null,
      };
    }
    case 'contrarian': {
      const contrarian = review.contrarian;
      return ratedFilmCard(
        t('groups.yearReview.contrarian'),
        contrarian,
        options,
        contrarian
          ? t('groups.yearReview.contrarianDetail', {
              rating: ratingText(contrarian.othersAverage, options) ?? '',
            })
          : null
      );
    }
    case 'summary':
      return {
        headline: t('groups.yearReview.summary', { year: review.year }),
        posters: summaryPosters(
          [review.best?.film, review.worst?.film, review.contrarian?.film],
          review.films
        ),
        rows: summaryRows(review, options),
      };
  }
}

export function personalYearReviewDeck(
  review: PersonalYearReview
): YearReviewDeck<PersonalYearReviewCardKind> {
  return {
    id: `me-${review.year}-${review.me.userId ?? ''}-${review.filmCount}`,
    kinds: personalCardKinds(review),
    spec: (kind, options) =>
      cardSpec(
        kind,
        options.t('groups.yearReview.kicker', { name: review.me.displayName, year: review.year }),
        options.t('groups.yearReview.footer'),
        cardContent(review, kind, options)
      ),
  };
}
