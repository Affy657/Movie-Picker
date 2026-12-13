import type {
  MovieCastMember,
  MovieCrewMember,
  MovieDetails,
  MovieVideo,
} from '@/features/movies/api/moviesApi';
import type { MoviePageSeed } from '@/features/movies/hooks/useOpenMoviePage';
import type { Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { MovieMediaType, TitleSummary } from '@/shared/types/movie';
import { formatReleaseDate, yearFromDate } from '@/shared/utils/formatReleaseDate';
import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';
import { tmdbBackdropSrcSet } from '@/shared/utils/posterUrl';
import { heroPosterSources } from '@/app/pages/movie/heroPoster';
import { extractYouTubeId } from '@/shared/utils/youtube';
import { genreLabel } from '@/shared/utils/tmdbGenres';
import type { MovieHeroView } from '@/app/pages/movie/MovieHero';
import type { MovieInfoRow } from '@/app/pages/movie/MovieAside';
import {
  audienceOf,
  countryNames,
  dollarAmountLabel,
  languageName,
} from '@/app/pages/movie/moviePageFacts';

interface ViewInput {
  mediaType: MovieMediaType;
  details: MovieDetails | undefined;
  seed: MoviePageSeed | undefined;
  t: Translate;
  locale: LocaleCode;
  tmdbLanguage: string;
}

function lengthLabel({ mediaType, details, seed, t }: ViewInput): string | null {
  if (mediaType === 'tv' && details?.seasonCount) {
    return pluralizeCount(
      details.seasonCount,
      'movies.details.seasonsOne',
      'movies.details.seasonsMany',
      t
    );
  }
  return formatRuntimeMinutes(details?.runtimeMinutes ?? seed?.runtimeMinutes);
}

function genresOf({ details, seed, tmdbLanguage }: ViewInput): string[] {
  if (details?.genres.length) return details.genres;
  return [...new Set((seed?.genreIds ?? []).map((id) => genreLabel(id, tmdbLanguage)))];
}

export function titleOf(details: MovieDetails | undefined, seed: MoviePageSeed | undefined) {
  return details?.title || seed?.title || '';
}

export function yearOf(details: MovieDetails | undefined, seed: MoviePageSeed | undefined) {
  return yearFromDate(details?.releaseDate) ?? (seed?.year || undefined);
}

function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function upcomingReleaseLabel({ mediaType, details, t, locale }: ViewInput): string | null {
  if (mediaType !== 'movie') return null;
  const date = details?.frenchReleaseDate ?? details?.releaseDate;
  if (!date || date <= todayIsoDate()) return null;
  return t('moviePage.inTheatersOn', { date: formatReleaseDate(date, locale) });
}

export function buildHeroView(input: ViewInput, detailsPending: boolean): MovieHeroView {
  const { details, seed, mediaType } = input;
  const title = titleOf(details, seed);
  const poster = heroPosterSources(details?.posterPath ?? seed?.posterPath);
  const originalTitle = details?.originalTitle;
  return {
    title,
    originalTitle: originalTitle && originalTitle !== title ? originalTitle : null,
    facts: [upcomingReleaseLabel(input) ?? yearOf(details, seed), lengthLabel(input)].filter(
      (fact): fact is string => !!fact
    ),
    genres: genresOf(input),
    audience: audienceOf(details?.certification ?? null),
    contentWarnings: details?.contentWarnings ?? [],
    posterSrc: poster.src,
    posterSrcSet: poster.srcSet,
    backdropSrc: details?.backdropPath ?? null,
    backdropSrcSet: tmdbBackdropSrcSet(details?.backdropPath),
    voteAverage: details?.voteAverage ?? seed?.voteAverage ?? null,
    voteCount: details?.voteCount ?? null,
    providers: details?.watchProviders ?? [],
    watchPageUrl: details?.tmdbWatchPageUrl ?? null,
    isTv: mediaType === 'tv',
    detailsPending,
  };
}

function audienceText(input: ViewInput, details: MovieDetails): string | null {
  const audience = audienceOf(details.certification);
  if (!audience) return null;
  if (audience.kind === 'all') return input.t('moviePage.audienceAll');
  return input.t(input.mediaType === 'tv' ? 'moviePage.audienceShow' : 'moviePage.audienceMovie', {
    age: audience.age,
  });
}

function releaseRow({ t, locale, mediaType }: ViewInput, details: MovieDetails): InfoEntry {
  if (mediaType === 'tv')
    return [t('moviePage.infoFirstAired'), dateText(details.releaseDate, locale)];
  if (details.frenchReleaseDate) {
    return [t('moviePage.infoReleasedInFrance'), dateText(details.frenchReleaseDate, locale)];
  }
  return [t('moviePage.infoReleased'), dateText(details.releaseDate, locale)];
}

function dateText(date: string | null, locale: LocaleCode): string | null {
  return date ? formatReleaseDate(date, locale) : null;
}

function namesText(names: readonly string[]): string | null {
  return names.length > 0 ? names.join(', ') : null;
}

function nextEpisodeText({ t, locale }: ViewInput, details: MovieDetails): string | null {
  const next = details.nextEpisode;
  if (!next) return null;
  return t('moviePage.nextEpisode', {
    date: formatReleaseDate(next.airDate, locale),
    season: next.seasonNumber,
    episode: next.episodeNumber,
  });
}

function seriesRows(input: ViewInput, details: MovieDetails): InfoEntry[] {
  const { t } = input;
  return [
    [t('moviePage.infoNetworks'), namesText(details.networks)],
    [
      t('moviePage.infoStatus'),
      details.seriesStatus ? t(`moviePage.seriesStatus.${details.seriesStatus}`) : null,
    ],
    [t('moviePage.infoNextEpisode'), nextEpisodeText(input, details)],
  ];
}

function filmRows({ t, locale }: ViewInput, details: MovieDetails): InfoEntry[] {
  return [
    [t('moviePage.infoBudget'), dollarAmountLabel(details.budget, locale)],
    [t('moviePage.infoBoxOffice'), dollarAmountLabel(details.revenue, locale)],
    [t('moviePage.infoStudios'), namesText(details.productionCompanies)],
  ];
}

type InfoEntry = [string, string | null];

export function buildInfoRows(input: ViewInput, view: MovieHeroView): MovieInfoRow[] {
  const { details, t, locale, mediaType } = input;
  if (!details) return [];
  const isTv = mediaType === 'tv';
  const rows: InfoEntry[] = [
    [t('moviePage.infoOriginalTitle'), view.originalTitle],
    [t('moviePage.infoLanguage'), languageName(details.originalLanguage, locale)],
    releaseRow(input, details),
    [t(isTv ? 'moviePage.infoSeasons' : 'moviePage.infoRuntime'), lengthLabel(input)],
    ...(isTv ? seriesRows(input, details) : []),
    [t('moviePage.infoAudience'), audienceText(input, details)],
    [t('moviePage.infoCountries'), countryNames(details.productionCountries, locale)],
    ...(isTv ? [] : filmRows(input, details)),
  ];
  return rows
    .filter((row): row is [string, string] => !!row[1])
    .map(([label, value]) => ({ label, value }));
}

export function castOf(details: MovieDetails | undefined): MovieCastMember[] {
  if (!details) return [];
  if (details.castMembers.length > 0) return details.castMembers;
  return details.cast.map((name) => ({ name, character: null, profilePath: null }));
}

export function crewOf(
  details: MovieDetails | undefined,
  mediaType: MovieMediaType
): MovieCrewMember[] {
  if (!details) return [];
  if (details.crew.length > 0) return details.crew;
  if (!details.director) return [];
  return [{ job: mediaType === 'tv' ? 'creator' : 'director', name: details.director }];
}

export function videosOf(details: MovieDetails | undefined): MovieVideo[] {
  if (!details) return [];
  if (details.videos.length > 0) return details.videos;
  const key = extractYouTubeId(details.trailerUrl);
  return key ? [{ key, name: details.title, type: 'Trailer', language: null }] : [];
}

export function directorOf(details: MovieDetails | undefined): { id: number; name: string } | null {
  if (!details?.directorId) return null;
  const name =
    details.crew.find((member) => member.job === 'director')?.name ?? details.director ?? null;
  return name ? { id: details.directorId, name } : null;
}

export function youtubeWatchUrl(video: MovieVideo): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(video.key)}`;
}

export function documentTitleOf(title: string, year: string | undefined): string {
  return year && title ? `${title} (${year})` : title;
}

export function libraryItemOf({
  tmdbId,
  mediaType,
  details,
  seed,
  view,
}: {
  tmdbId: number;
  mediaType: MovieMediaType;
  details: MovieDetails | undefined;
  seed: MoviePageSeed | undefined;
  view: MovieHeroView;
}): TitleSummary {
  return {
    tmdbId,
    mediaType,
    title: titleOf(details, seed),
    year: yearOf(details, seed) ?? '',
    posterPath: details?.posterPath ?? seed?.posterPath ?? null,
    voteAverage: view.voteAverage,
    runtimeMinutes: details?.runtimeMinutes ?? seed?.runtimeMinutes ?? null,
    genreIds: seed?.genreIds,
  };
}
