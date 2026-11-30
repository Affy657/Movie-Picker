import type { LocaleCode, Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { RatingScale } from '@/shared/types/theme';
import { avatarUrl } from '@/shared/utils/avatar';
import { formatRating } from '@/shared/utils/formatRating';
import { initialsOf } from '@/shared/utils/initials';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';

export type YearReviewCardKind =
  'cover' | 'films' | 'best' | 'worst' | 'proposers' | 'divisive' | 'summary';

export const MAX_COVER_POSTERS = 3;
export const MAX_FILM_POSTERS = 12;
export const MAX_PROPOSERS = 5;

export type YearReviewPersonSpec = {
  name: string;
  avatarSrc: string | null;
  initials: string;
  countText: string;
};

export type YearReviewFilmSpec = {
  title: string;
  ratingValue: number | null;
  ratingText: string | null;
};

export type YearReviewSpreadSpec = {
  values: number[];
  minText: string;
  maxText: string;
};

export type YearReviewRowSpec = {
  label: string;
  value: string;
  detail: string;
};

export type YearReviewSpec = {
  kind: YearReviewCardKind;
  kicker: string;
  footer: string;
  backdropSrc: string | null;
  headline: string;
  subline: string | null;
  detail: string | null;
  posters: Array<string | null>;
  moreText: string | null;
  film: YearReviewFilmSpec | null;
  people: YearReviewPersonSpec[];
  spread: YearReviewSpreadSpec | null;
  rows: YearReviewRowSpec[];
};

export type YearReviewSpecOptions = {
  t: Translate;
  locale: LocaleCode;
  scale: RatingScale;
};

const MINUTES_PER_HOUR = 60;

export function yearReviewCardKinds(review: GroupYearReview): YearReviewCardKind[] {
  const kinds: YearReviewCardKind[] = ['cover', 'films'];
  if (review.best && review.worst) kinds.push('best', 'worst');
  if (review.topProposers.length > 0) kinds.push('proposers');
  if (review.mostDivisive) kinds.push('divisive');
  kinds.push('summary');
  return kinds;
}

function posterOf(film: YearReviewFilm | null | undefined): string | null {
  return posterImageSrc(film?.posterPath) ?? null;
}

function coverFilm(review: GroupYearReview): YearReviewFilm | null {
  return review.best ?? review.films.find((item) => !!item.posterPath) ?? null;
}

function ratingText(
  value: number | null,
  { scale, locale }: YearReviewSpecOptions,
  decimals: 0 | 1 = 1
) {
  return value === null ? null : formatRating(value, scale, locale, { decimals });
}

function filmSpec(film: YearReviewFilm, options: YearReviewSpecOptions): YearReviewFilmSpec {
  return {
    title: film.title,
    ratingValue: film.averageRating,
    ratingText: ratingText(film.averageRating, options),
  };
}

function dayOf(date: string, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`)
  );
}

function seenText(film: YearReviewFilm, { t, locale }: YearReviewSpecOptions): string {
  const date = dayOf(film.nightDate, locale);
  return film.proposerName
    ? t('groups.yearReview.proposedBy', { name: film.proposerName, date })
    : t('groups.yearReview.seenOn', { date });
}

function runtimeText(minutes: number, t: Translate): string {
  return minutes < MINUTES_PER_HOUR
    ? t('groups.yearReview.runtimeMinutes', { count: minutes })
    : t('groups.yearReview.runtimeHours', { count: Math.round(minutes / MINUTES_PER_HOUR) });
}

function filmsDetail(review: GroupYearReview, t: Translate): string {
  const nights = pluralizeCount(
    review.nightCount,
    'groups.yearReview.nightsOne',
    'groups.yearReview.nights',
    t
  );
  return review.runtimeMinutes
    ? t('groups.yearReview.filmsDetailWithRuntime', {
        nights,
        runtime: runtimeText(review.runtimeMinutes, t),
      })
    : t('groups.yearReview.filmsDetail', { nights });
}

function filmPosters(review: GroupYearReview, t: Translate) {
  const posters = review.films.map(posterOf);
  if (posters.length <= MAX_FILM_POSTERS) return { posters, moreText: null };
  const shown = posters.slice(0, MAX_FILM_POSTERS - 1);
  return {
    posters: shown,
    moreText: t('groups.yearReview.moreFilms', { count: review.filmCount - shown.length }),
  };
}

function personOf(
  person: { displayName: string; avatarId?: string | null },
  countText: string
): YearReviewPersonSpec {
  return {
    name: person.displayName,
    avatarSrc: person.avatarId ? avatarUrl(person.avatarId) : null,
    initials: initialsOf(person.displayName),
    countText,
  };
}

function spreadOf(values: readonly number[], { scale, locale }: YearReviewSpecOptions) {
  const sorted = [...values].sort((a, b) => a - b);
  const text = (value: number) => formatRating(value, scale, locale, { withMax: false });
  return {
    values: sorted,
    minText: text(sorted[0] ?? 0),
    maxText: text(sorted.at(-1) ?? 0),
  };
}

function summaryRows(review: GroupYearReview, options: YearReviewSpecOptions): YearReviewRowSpec[] {
  const { t } = options;
  const rows: YearReviewRowSpec[] = [
    {
      label: t('groups.yearReview.summaryFilms'),
      value: String(review.filmCount),
      detail: pluralizeCount(
        review.nightCount,
        'groups.yearReview.summaryNightsOne',
        'groups.yearReview.summaryNights',
        t
      ),
    },
  ];
  const rated = (label: string, film: YearReviewFilm | null) => {
    const detail = film ? ratingText(film.averageRating, options, 0) : null;
    if (film && detail) rows.push({ label, value: film.title, detail });
  };
  rated(t('groups.yearReview.summaryBest'), review.best);
  rated(t('groups.yearReview.summaryWorst'), review.worst);
  if (review.mostDivisive) {
    const spread = spreadOf(review.mostDivisive.ratings, options);
    rows.push({
      label: t('groups.yearReview.summaryDivisive'),
      value: review.mostDivisive.film.title,
      detail: t('groups.yearReview.summaryRange', { min: spread.minText, max: spread.maxText }),
    });
  }
  const leader = review.topProposers[0];
  if (leader) {
    rows.push({
      label: t('groups.yearReview.summaryLeader'),
      value: leader.displayName,
      detail: pluralizeCount(
        leader.winningCount,
        'groups.yearReview.summaryWinsOne',
        'groups.yearReview.summaryWins',
        t
      ),
    });
  }
  return rows;
}

type CardContent = Partial<Omit<YearReviewSpec, 'kind' | 'kicker' | 'footer' | 'headline'>> & {
  headline: string;
};

function filmCard(
  label: string,
  film: YearReviewFilm | null,
  options: YearReviewSpecOptions
): CardContent {
  if (!film) return { headline: label };
  return {
    headline: label,
    backdropSrc: posterOf(film),
    posters: [posterOf(film)],
    film: filmSpec(film, options),
    detail: seenText(film, options),
  };
}

function cardContent(
  review: GroupYearReview,
  kind: YearReviewCardKind,
  options: YearReviewSpecOptions
): CardContent {
  const { t } = options;
  switch (kind) {
    case 'cover':
      return {
        headline: String(review.year),
        subline: review.groupName,
        detail: t('groups.yearReview.coverSubtitle'),
        posters: review.films.slice(0, MAX_COVER_POSTERS).map(posterOf),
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
            ? 'groups.yearReview.seenTogetherOne'
            : 'groups.yearReview.seenTogether'
        ),
        detail: filmsDetail(review, t),
        backdropSrc: posterOf(review.films[0]),
        ...filmPosters(review, t),
      };
    case 'best':
      return filmCard(t('groups.yearReview.best'), review.best, options);
    case 'worst':
      return filmCard(t('groups.yearReview.worst'), review.worst, options);
    case 'proposers': {
      const leader = review.topProposers[0];
      return {
        headline: t('groups.yearReview.proposers'),
        people: review.topProposers
          .slice(0, MAX_PROPOSERS)
          .map((person) => personOf(person, String(person.winningCount))),
        detail: leader
          ? pluralizeCount(
              leader.winningCount,
              'groups.yearReview.proposerDetailOne',
              'groups.yearReview.proposerDetail',
              t,
              { total: review.filmCount }
            )
          : null,
      };
    }
    case 'divisive': {
      const split = review.mostDivisive;
      if (!split) return { headline: t('groups.yearReview.divisive') };
      const spread = spreadOf(split.ratings, options);
      return {
        headline: t('groups.yearReview.divisive'),
        backdropSrc: posterOf(split.film),
        posters: [posterOf(split.film)],
        film: filmSpec(split.film, options),
        spread,
        detail: t('groups.yearReview.range', { min: spread.minText, max: spread.maxText }),
      };
    }
    case 'summary':
      return {
        headline: t('groups.yearReview.summary', { year: review.year }),
        rows: summaryRows(review, options),
      };
  }
}

export function yearReviewSpec(
  review: GroupYearReview,
  kind: YearReviewCardKind,
  options: YearReviewSpecOptions
): YearReviewSpec {
  const content = cardContent(review, kind, options);
  return {
    kind,
    kicker: options.t('groups.yearReview.kicker', { name: review.groupName, year: review.year }),
    footer: options.t('groups.yearReview.footer'),
    subline: null,
    detail: null,
    posters: [],
    moreText: null,
    film: null,
    people: [],
    spread: null,
    rows: [],
    ...content,
    backdropSrc: content.backdropSrc ?? posterOf(coverFilm(review)),
  };
}

export function yearReviewAlt(spec: YearReviewSpec): string {
  const film = spec.film
    ? [spec.film.title, spec.film.ratingText].filter(Boolean).join(', ')
    : null;
  const people = spec.people.map((person) => `${person.name} ${person.countText}`).join(', ');
  const rows = spec.rows.map((row) => `${row.label} ${row.value}, ${row.detail}`).join('. ');
  return [spec.kicker, spec.headline, spec.subline, film, people, spec.detail, rows]
    .filter((part): part is string => !!part)
    .map((part) => part.replace(/\.$/, ''))
    .join('. ')
    .concat('.');
}
