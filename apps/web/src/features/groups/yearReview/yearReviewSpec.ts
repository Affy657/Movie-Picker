import type { LocaleCode, Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { RatingScale } from '@/shared/types/theme';
import { avatarUrl } from '@/shared/utils/avatar';
import { formatRating } from '@/shared/utils/formatRating';
import { initialsOf } from '@/shared/utils/initials';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { chartedGenreIds, genreLabel } from '@/shared/utils/tmdbGenres';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';

export type GroupYearReviewCardKind =
  | 'cover'
  | 'films'
  | 'months'
  | 'best'
  | 'worst'
  | 'agreed'
  | 'proposers'
  | 'regulars'
  | 'divisive'
  | 'decades'
  | 'genres'
  | 'summary';

export type YearReviewCardKind = GroupYearReviewCardKind | 'companions' | 'contrarian';

type FilmsOfYear = Pick<GroupYearReview, 'films'>;

const MAX_COVER_POSTERS = 3;
export const MAX_FILM_POSTERS = 12;
const FILM_MOSAIC_COUNTS = [MAX_FILM_POSTERS, 6, 3];
const MIN_FILMS_FOR_SMALL_POSTERS = 6;
export const MAX_PROPOSERS = 5;
export const MAX_SUMMARY_POSTERS = 3;
const LARGE_POSTER_SIZE = 'w780';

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

export type YearReviewBarSpec = {
  label: string;
  value: number;
  highlighted: boolean;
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
  headline: string;
  subline: string | null;
  detail: string | null;
  posters: Array<string | null>;
  film: YearReviewFilmSpec | null;
  people: YearReviewPersonSpec[];
  spread: YearReviewSpreadSpec | null;
  bars: YearReviewBarSpec[];
  rows: YearReviewRowSpec[];
};

export type YearReviewSpecOptions = {
  t: Translate;
  locale: LocaleCode;
  scale: RatingScale;
};

export type YearReviewDeck<Kind extends YearReviewCardKind = YearReviewCardKind> = {
  id: string;
  kinds: readonly Kind[];
  spec: (kind: Kind, options: YearReviewSpecOptions) => YearReviewSpec;
};

const MINUTES_PER_HOUR = 60;
const MONTHS_IN_YEAR = 12;
const MIN_NIGHTS_FOR_MONTHS = 3;
const MIN_DATED_FILMS_FOR_DECADES = 3;
const DECADE = 10;
const MAX_GENRES = 3;
const MIN_FILMS_WITH_GENRES = 3;
const MIN_REGULARS = 2;

function nightsPerMonth(review: FilmsOfYear): number[] {
  const nights = new Set(review.films.map((film) => film.nightDate));
  const counts: number[] = Array.from({ length: MONTHS_IN_YEAR }, () => 0);
  for (const night of nights) {
    const month = Number(night.slice(5, 7)) - 1;
    if (month >= 0 && month < MONTHS_IN_YEAR) counts[month] = (counts[month] ?? 0) + 1;
  }
  return counts;
}

export function hasBusiestMonth(review: FilmsOfYear): boolean {
  const counts = nightsPerMonth(review);
  const nights = counts.reduce((sum, count) => sum + count, 0);
  const record = Math.max(...counts);
  return (
    nights >= MIN_NIGHTS_FOR_MONTHS &&
    counts.filter((count) => count > 0).length > 1 &&
    counts.filter((count) => count === record).length === 1
  );
}

type DatedFilm = { film: YearReviewFilm; year: number };

function datedFilms(review: FilmsOfYear): DatedFilm[] {
  return review.films
    .map((film) => ({ film, year: Number.parseInt(film.year, 10) }))
    .filter((item) => Number.isFinite(item.year))
    .sort((a, b) => a.year - b.year);
}

export function hasTimeTravel(review: FilmsOfYear): boolean {
  const dated = datedFilms(review);
  return (
    dated.length >= MIN_DATED_FILMS_FOR_DECADES && (dated[0]?.year ?? 0) < (dated.at(-1)?.year ?? 0)
  );
}

export function hasFavoriteGenres(review: FilmsOfYear): boolean {
  return (
    review.films.filter((film) => chartedGenreIds(film.genreIds).length > 0).length >=
    MIN_FILMS_WITH_GENRES
  );
}

function hasRegulars(review: GroupYearReview): boolean {
  const everyoneAlways =
    review.regulars.length === review.members.length &&
    review.regulars.every((person) => person.nightCount === review.nightCount);
  return review.regulars.length >= MIN_REGULARS && !everyoneAlways;
}

export function yearReviewCardKinds(review: GroupYearReview): GroupYearReviewCardKind[] {
  const kinds: GroupYearReviewCardKind[] = ['cover', 'films'];
  if (hasBusiestMonth(review)) kinds.push('months');
  if (review.best && review.worst) kinds.push('best', 'worst');
  if (review.agreed.some((film) => film.movieId !== review.best?.movieId)) kinds.push('agreed');
  if (review.topProposers.length > 0) kinds.push('proposers');
  if (hasRegulars(review)) kinds.push('regulars');
  if (review.mostDivisive) kinds.push('divisive');
  if (hasTimeTravel(review)) kinds.push('decades');
  if (hasFavoriteGenres(review)) kinds.push('genres');
  kinds.push('summary');
  return kinds;
}

function posterOf(film: YearReviewFilm | null | undefined): string | null {
  return posterImageSrc(film?.posterPath) ?? null;
}

function mosaicPosters(films: readonly YearReviewFilm[]): (string | null)[] {
  const count = FILM_MOSAIC_COUNTS.find((size) => size <= films.length) ?? films.length;
  const shown = films.slice(0, count);
  return shown.map(count < MIN_FILMS_FOR_SMALL_POSTERS ? largePosterOf : posterOf);
}

export function largePosterOf(film: YearReviewFilm | null | undefined): string | null {
  return posterSrcAtSize(posterOf(film) ?? undefined, LARGE_POSTER_SIZE) ?? null;
}

export function summaryPosters(
  highlights: ReadonlyArray<YearReviewFilm | null | undefined>,
  films: readonly YearReviewFilm[]
): Array<string | null> {
  const chosen = highlights.filter((film): film is YearReviewFilm => !!film);
  const shown = chosen.length > 0 ? chosen : films;
  const unique = [...new Map(shown.map((film) => [film.movieId, film])).values()];
  return unique.slice(0, MAX_SUMMARY_POSTERS).map(largePosterOf);
}

export function ratingText(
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

export function seenText(film: YearReviewFilm, { t, locale }: YearReviewSpecOptions): string {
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

function filmsDetail(
  review: Pick<GroupYearReview, 'nightCount' | 'runtimeMinutes'>,
  t: Translate
): string {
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

export function personOf(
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

function monthName(month: number, locale: LocaleCode, width: 'long' | 'narrow'): string {
  const name = new Intl.DateTimeFormat(locale, { month: width, timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month, 1))
  );
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

export function monthsContent(review: FilmsOfYear, options: YearReviewSpecOptions): CardContent {
  const { t, locale } = options;
  const counts = nightsPerMonth(review);
  const record = Math.max(...counts);
  const busiest = counts.indexOf(record);
  return {
    headline: t('groups.yearReview.busiestMonth'),
    subline: monthName(busiest, locale, 'long'),
    detail: pluralizeCount(
      record,
      'groups.yearReview.summaryNightsOne',
      'groups.yearReview.summaryNights',
      t
    ),
    bars: counts.map((value, month) => ({
      label: monthName(month, locale, 'narrow'),
      value,
      highlighted: month === busiest,
    })),
  };
}

function mostWatchedDecade(dated: readonly DatedFilm[]): number {
  const counts = new Map<number, number>();
  for (const { year } of dated) {
    const decade = Math.floor(year / DECADE) * DECADE;
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = 0;
  for (const [decade, count] of counts) {
    if (count > bestCount || (count === bestCount && decade > best)) {
      best = decade;
      bestCount = count;
    }
  }
  return best;
}

export function decadesContent(review: FilmsOfYear, { t }: YearReviewSpecOptions): CardContent {
  const dated = datedFilms(review);
  const oldest = dated[0];
  const newest = dated.at(-1);
  const row = (label: string, item: DatedFilm | undefined) =>
    item ? [{ label, value: item.film.title, detail: String(item.year) }] : [];
  return {
    headline: t('groups.yearReview.timeTravel'),
    subline: t('groups.yearReview.decade', { decade: mostWatchedDecade(dated) }),
    posters: [oldest, newest].filter((item) => !!item).map((item) => largePosterOf(item?.film)),
    rows: [
      ...row(t('groups.yearReview.oldest'), oldest),
      ...row(t('groups.yearReview.newest'), newest),
    ],
  };
}

function genreCounts(review: FilmsOfYear): Array<{ genreId: number; count: number }> {
  const counts = new Map<number, number>();
  for (const film of review.films) {
    for (const genreId of chartedGenreIds(film.genreIds)) {
      counts.set(genreId, (counts.get(genreId) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([genreId, count]) => ({ genreId, count }))
    .sort((a, b) => b.count - a.count);
}

export function genresContent(
  review: Pick<GroupYearReview, 'films' | 'filmCount'>,
  { t, locale }: YearReviewSpecOptions
): CardContent {
  const top = genreCounts(review).slice(0, MAX_GENRES);
  const leader = top[0];
  return {
    headline: t('groups.yearReview.genres'),
    subline: leader ? genreLabel(leader.genreId, locale) : null,
    detail: leader
      ? pluralizeCount(
          leader.count,
          'groups.yearReview.genreDetailOne',
          'groups.yearReview.genreDetail',
          t,
          { total: review.filmCount }
        )
      : null,
    bars: top.map((genre, index) => ({
      label: genreLabel(genre.genreId, locale),
      value: genre.count,
      highlighted: index === 0,
    })),
  };
}

function agreedContent(review: GroupYearReview, options: YearReviewSpecOptions): CardContent {
  const { t } = options;
  const [only, ...others] = review.agreed;
  if (only && others.length === 0) return filmCard(t('groups.yearReview.agreed'), only, options);
  return {
    headline: t('groups.yearReview.agreed'),
    posters: review.agreed.map(largePosterOf),
    rows: review.agreed.map((film) => ({
      label: pluralizeCount(
        film.ratingCount,
        'groups.yearReview.ratingsOne',
        'groups.yearReview.ratings',
        t
      ),
      value: film.title,
      detail: ratingText(film.averageRating, options) ?? '',
    })),
  };
}

function regularsContent(review: GroupYearReview, t: Translate): CardContent {
  const leader = review.regulars[0];
  return {
    headline: t('groups.yearReview.regulars'),
    people: review.regulars
      .slice(0, MAX_PROPOSERS)
      .map((person) => personOf(person, String(person.nightCount))),
    detail: leader
      ? pluralizeCount(
          leader.nightCount,
          'groups.yearReview.regularDetailOne',
          'groups.yearReview.regularDetail',
          t,
          { total: review.nightCount }
        )
      : null,
  };
}

export type CardContent = Partial<
  Omit<YearReviewSpec, 'kind' | 'kicker' | 'footer' | 'headline'>
> & {
  headline: string;
};

export function coverContent(
  review: Pick<GroupYearReview, 'year' | 'films'>,
  name: string,
  t: Translate
): CardContent {
  return {
    headline: String(review.year),
    subline: name,
    detail: t('groups.yearReview.coverSubtitle'),
    posters: review.films.slice(0, MAX_COVER_POSTERS).map(largePosterOf),
  };
}

export function filmsContent(
  review: Pick<GroupYearReview, 'filmCount' | 'nightCount' | 'runtimeMinutes' | 'films'>,
  subline: string,
  t: Translate
): CardContent {
  return {
    headline: pluralizeCount(
      review.filmCount,
      'groups.yearReview.filmsOne',
      'groups.yearReview.films',
      t
    ),
    subline,
    detail: filmsDetail(review, t),
    posters: mosaicPosters(review.films),
  };
}

function filmCard(
  label: string,
  film: YearReviewFilm | null,
  options: YearReviewSpecOptions
): CardContent {
  if (!film) return { headline: label };
  return {
    headline: label,
    posters: [largePosterOf(film)],
    film: filmSpec(film, options),
    detail: seenText(film, options),
  };
}

function cardContent(
  review: GroupYearReview,
  kind: GroupYearReviewCardKind,
  options: YearReviewSpecOptions
): CardContent {
  const { t } = options;
  switch (kind) {
    case 'cover':
      return coverContent(review, review.groupName, t);
    case 'films':
      return filmsContent(
        review,
        t(
          review.filmCount === 1
            ? 'groups.yearReview.seenTogetherOne'
            : 'groups.yearReview.seenTogether'
        ),
        t
      );
    case 'months':
      return monthsContent(review, options);
    case 'decades':
      return decadesContent(review, options);
    case 'genres':
      return genresContent(review, options);
    case 'best':
      return filmCard(t('groups.yearReview.best'), review.best, options);
    case 'worst':
      return filmCard(t('groups.yearReview.worst'), review.worst, options);
    case 'agreed':
      return agreedContent(review, options);
    case 'regulars':
      return regularsContent(review, t);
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
        posters: [largePosterOf(split.film)],
        film: filmSpec(split.film, options),
        spread,
        detail: t('groups.yearReview.range', { min: spread.minText, max: spread.maxText }),
      };
    }
    case 'summary':
      return {
        headline: t('groups.yearReview.summary', { year: review.year }),
        posters: summaryPosters(
          [review.best, review.worst, review.mostDivisive?.film],
          review.films
        ),
        rows: summaryRows(review, options),
      };
  }
}

export function cardSpec(
  kind: YearReviewCardKind,
  kicker: string,
  footer: string,
  content: CardContent
): YearReviewSpec {
  return {
    kind,
    kicker,
    footer,
    subline: null,
    detail: null,
    posters: [],
    film: null,
    people: [],
    spread: null,
    bars: [],
    rows: [],
    ...content,
  };
}

export function yearReviewSpec(
  review: GroupYearReview,
  kind: GroupYearReviewCardKind,
  options: YearReviewSpecOptions
): YearReviewSpec {
  return cardSpec(
    kind,
    options.t('groups.yearReview.kicker', { name: review.groupName, year: review.year }),
    options.t('groups.yearReview.footer'),
    cardContent(review, kind, options)
  );
}

export function groupYearReviewDeck(
  review: GroupYearReview
): YearReviewDeck<GroupYearReviewCardKind> {
  return {
    id: `group-${review.year}-${review.groupName}-${review.filmCount}`,
    kinds: yearReviewCardKinds(review),
    spec: (kind, options) => yearReviewSpec(review, kind, options),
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
