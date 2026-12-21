import type { MovieMediaType } from '@/shared/types/movie';

const EVENT_PREFIX = '/e';
const RECAP_PREFIX = '/r';
const YEAR_REVIEW_PREFIX = '/b';

export const NIGHT_QUERY_PARAM = 'soiree';

const MOVIE_SLUG_MAX_LENGTH = 60;

const MOVIE_PAGE_PREFIX: Record<MovieMediaType, string> = { movie: '/film', tv: '/serie' };

export interface MoviePageRef {
  tmdbId: number;
  mediaType?: MovieMediaType;
  title?: string;
}

export function movieSlug(title: string): string {
  const words = title
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.join('-').slice(0, MOVIE_SLUG_MAX_LENGTH).replace(/-$/, '');
}

export function parseMovieRef(movieRef: string | undefined): number | null {
  const id = Number(/^\d+/.exec(movieRef ?? '')?.[0]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function moviePagePath({ tmdbId, mediaType = 'movie', title }: MoviePageRef, nightSlug?: string) {
  const slug = title ? movieSlug(title) : '';
  const ref = slug ? [tmdbId, slug].join('-') : String(tmdbId);
  const path = `${MOVIE_PAGE_PREFIX[mediaType]}/${ref}`;
  return nightSlug ? `${path}?${NIGHT_QUERY_PARAM}=${encodeURIComponent(nightSlug)}` : path;
}

export const RATE_QUERY_PARAM = 'rate';

export const PROPOSED_MOVIE_QUERY_PARAM = 'movie';

export const PROPOSED_MEDIA_TYPE_QUERY_PARAM = 'mediaType';

export const GROUP_QUERY_PARAM = 'group';

export interface ProposedTitle {
  tmdbId: number;
  mediaType: MovieMediaType;
}

function createEventProposing({ tmdbId, mediaType }: ProposedTitle, groupId?: string | null) {
  const proposing = `/new?${PROPOSED_MOVIE_QUERY_PARAM}=${tmdbId}&${PROPOSED_MEDIA_TYPE_QUERY_PARAM}=${mediaType}`;
  return groupId ? `${proposing}&${GROUP_QUERY_PARAM}=${encodeURIComponent(groupId)}` : proposing;
}

export const JOIN_QUERY_PARAM = 'rejoindre';

export const FAVORITES_ANCHOR = 'favoris';

export const ROUTES = {
  home: '/',
  createEvent: '/new',
  createEventProposing,
  login: '/login',
  register: '/register',
  welcome: '/bienvenue',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset',
  verifyEmail: '/verify-email',
  oauthCallback: '/auth/callback',
  assistantAuthorizationPattern: '/autoriser/:requestId',
  account: '/settings',
  accountProfile: '/settings/profil',
  accountFavorites: `/settings/profil#${FAVORITES_ANCHOR}`,
  accountAppearance: '/settings/apparence',
  accountNotifications: '/settings/notifications',
  accountSensitiveContent: '/settings/contenu',
  accountSecurity: '/settings/securite',
  accountLetterboxd: '/settings/letterboxd',
  accountData: '/settings/donnees',
  accountFormerPreferences: '/settings/preferences',
  accountFormerIntegrations: '/settings/integrations',
  myEvents: '/my-events',
  watchlist: '/watchlist',
  lists: '/listes',
  watchedMovies: '/listes/films-vus',
  myProposals: '/listes/propositions',
  myWinningProposals: '/listes/propositions-gagnantes',
  nightMovies: '/listes/films-des-soirees',
  listPattern: '/listes/:listId',
  list: (listId: string) => `/listes/${encodeURIComponent(listId)}`,
  savedListPattern: '/listes/enregistrees/:savedListId',
  savedList: (savedListId: string) => `/listes/enregistrees/${encodeURIComponent(savedListId)}`,
  joinListPattern: '/l/:token/rejoindre',
  joinList: (token: string) => `/l/${encodeURIComponent(token)}/rejoindre`,
  groups: '/groupes',
  groupPattern: '/groupes/:groupId',
  group: (groupId: string) => `/groupes/${encodeURIComponent(groupId)}`,
  groupWatchlistPattern: '/groupes/:groupId/a-voir-ensemble',
  groupWatchlist: (groupId: string) => `/groupes/${encodeURIComponent(groupId)}/a-voir-ensemble`,
  groupSharedWishesPattern: '/groupes/:groupId/envies-communes',
  groupSharedWishes: (groupId: string) => `/groupes/${encodeURIComponent(groupId)}/envies-communes`,
  groupYearReviewPattern: '/groupes/:groupId/bilan/:year',
  groupYearReview: (groupId: string, year: number) =>
    `/groupes/${encodeURIComponent(groupId)}/bilan/${year}`,
  personalYearReviewPattern: '/bilan/:year',
  personalYearReview: (year: number) => `/bilan/${year}`,
  groupJoinPattern: '/g/:token/rejoindre',
  groupJoin: (token: string) => `/g/${encodeURIComponent(token)}/rejoindre`,
  legalNotice: '/mentions-legales',
  privacyPolicy: '/politique-de-confidentialite',
  donate: '/soutenir',
  assistants: '/assistants',
  tech: '/tech',
  apiDocs: '/tech/api',
  releaseNotes: '/nouveautes',
  serviceStatus: '/statut',
  admin: '/admin',
  notifications: '/notifications',
  howItWorks: '/decouvrir',

  movieSearch: '/films/recherche',
  movieCollections: '/films/collections',
  showcaseThemes: '/films/themes',
  letterboxdTop: '/films/top-500-letterboxd',
  showcaseTrending: '/films/tendances',

  showcaseTrendingForGenre: (genreId?: number) =>
    genreId ? `/films/tendances?genre=${genreId}` : '/films/tendances',

  showcaseNowPlaying: '/films/au-cinema',
  showcaseMostProposed: '/films/les-plus-proposes',

  showcaseRecommendationsPattern: '/films/similaires/:seedTmdbId',
  showcaseRecommendations: (seedTmdbId: number, seedMediaType?: MovieMediaType) =>
    seedMediaType === 'tv'
      ? `/films/similaires/${seedTmdbId}?type=tv`
      : `/films/similaires/${seedTmdbId}`,
  showcaseProviderPattern: '/films/streaming/:provider',
  showcaseProvider: (provider: string) => `/films/streaming/${provider}`,
  showcaseThemePattern: '/films/theme/:theme',

  showcaseTheme: (theme: string) => `/films/theme/${theme}`,

  movieCollectionPattern: '/films/collection/:collectionId',

  movieCollection: (collectionId: number | string) => `/films/collection/${collectionId}`,

  moviePagePattern: `${MOVIE_PAGE_PREFIX.movie}/:movieRef`,

  showPagePattern: `${MOVIE_PAGE_PREFIX.tv}/:movieRef`,

  moviePage: moviePagePath,

  movieSearchFor: (query: string) =>
    query.trim() ? `/films/recherche?q=${encodeURIComponent(query.trim())}` : '/films/recherche',

  eventDetailPattern: `${EVENT_PREFIX}/:slug`,

  eventDetail: (slug: string) => `${EVENT_PREFIX}/${slug}`,

  eventDetailJoin: (slug: string) => `${EVENT_PREFIX}/${slug}?${JOIN_QUERY_PARAM}=1`,

  eventDetailRating: (slug: string, movieId?: string) => {
    const rateQuery = movieId ? `${RATE_QUERY_PARAM}=${movieId}` : RATE_QUERY_PARAM;
    return `${EVENT_PREFIX}/${slug}?${rateQuery}`;
  },

  nightRecapPattern: `${RECAP_PREFIX}/:slug`,

  nightRecap: (slug: string) => `${RECAP_PREFIX}/${slug}`,

  yearReviewPattern: `${YEAR_REVIEW_PREFIX}/:slug`,

  yearReview: (slug: string) => `${YEAR_REVIEW_PREFIX}/${encodeURIComponent(slug)}`,

  profilePattern: '/u/:handle',

  profile: (handle: string) => `/u/${handle}`,

  profileMoviesPattern: '/u/:handle/films',

  profileMovies: (handle: string) => `/u/${handle}/films`,

  profileProposalsPattern: '/u/:handle/propositions',

  profileProposals: (handle: string) => `/u/${handle}/propositions`,

  profileWinningProposalsPattern: '/u/:handle/propositions-gagnantes',

  profileWinningProposals: (handle: string) => `/u/${handle}/propositions-gagnantes`,

  profileWatchlistPattern: '/u/:handle/watchlist',

  profileWatchlist: (handle: string) => `/u/${handle}/watchlist`,

  profileListsPattern: '/u/:handle/listes',

  profileLists: (handle: string) => `/u/${handle}/listes`,

  publicListPattern: '/u/:handle/listes/:listId',

  publicList: (handle: string, listId: string) =>
    `/u/${handle}/listes/${encodeURIComponent(listId)}`,
} as const;

export function withReturnTo(path: string, returnTo: string): string {
  if (!returnTo || returnTo === ROUTES.home) return path;
  return `${path}?returnTo=${encodeURIComponent(returnTo)}`;
}
