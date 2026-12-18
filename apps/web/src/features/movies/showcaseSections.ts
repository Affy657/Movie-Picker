import type { TranslationKey } from '@/shared/i18n';
import {
  SHOWCASE_PROVIDERS,
  SHOWCASE_THEMES,
  type ShowcaseProvider,
  type ShowcaseSection,
  type ShowcaseTheme,
} from '@/features/movies/api/showcaseApi';

export type ShowcaseListVariant =
  Exclude<ShowcaseSection, 'director' | 'theme' | 'collection' | 'discover'> | 'search';

export const THEME_LABEL_KEYS: Record<ShowcaseTheme, TranslationKey> = {
  noel: 'showcase.themes.noel',
  frissons: 'showcase.themes.frissons',
  'saint-valentin': 'showcase.themes.saintValentin',
  vacances: 'showcase.themes.vacances',
  'comedies-francaises': 'showcase.themes.comediesFrancaises',
  braquages: 'showcase.themes.braquages',
  'science-fiction': 'showcase.themes.scienceFiction',
  westerns: 'showcase.themes.westerns',
  guerre: 'showcase.themes.guerre',
  zombies: 'showcase.themes.zombies',
  'comedies-musicales': 'showcase.themes.comediesMusicales',
  sport: 'showcase.themes.sport',
  classiques: 'showcase.themes.classiques',
  'annees-70': 'showcase.themes.annees70',
  'annees-80': 'showcase.themes.annees80',
  'annees-90': 'showcase.themes.annees90',
  'annees-2000': 'showcase.themes.annees2000',
  'annees-2010': 'showcase.themes.annees2010',
  twist: 'showcase.themes.twist',
  'voyages-dans-le-temps': 'showcase.themes.voyagesDansLeTemps',
  'histoires-vraies': 'showcase.themes.histoiresVraies',
  'road-movies': 'showcase.themes.roadMovies',
  'huis-clos': 'showcase.themes.huisClos',
  survie: 'showcase.themes.survie',
  'tueurs-en-serie': 'showcase.themes.tueursEnSerie',
  dystopies: 'showcase.themes.dystopies',
  'moins-de-90-min': 'showcase.themes.moinsDe90Min',
  'en-famille': 'showcase.themes.enFamille',
  'feel-good': 'showcase.themes.feelGood',
  'grandes-fresques': 'showcase.themes.grandesFresques',
  indetronables: 'showcase.themes.indetronables',
  'pepites-a24': 'showcase.themes.pepitesA24',
  'cinema-coreen': 'showcase.themes.cinemaCoreen',
  'animation-japonaise': 'showcase.themes.animationJaponaise',
  'cinema-italien': 'showcase.themes.cinemaItalien',
};

export const PROVIDER_LABEL_KEYS: Record<ShowcaseProvider, TranslationKey> = {
  netflix: 'showcase.providers.netflix',
  'prime-video': 'showcase.providers.primeVideo',
  'disney-plus': 'showcase.providers.disneyPlus',
  'canal-plus': 'showcase.providers.canalPlus',
  'apple-tv-plus': 'showcase.providers.appleTvPlus',
};

export { SHOWCASE_PROVIDERS as PROVIDER_KEYS } from '@/features/movies/api/showcaseApi';

export function isShowcaseProvider(value: string | undefined): value is ShowcaseProvider {
  return value != null && (SHOWCASE_PROVIDERS as readonly string[]).includes(value);
}

export { SHOWCASE_THEMES as THEME_KEYS } from '@/features/movies/api/showcaseApi';

export function isShowcaseTheme(value: string | undefined): value is ShowcaseTheme {
  return value != null && (SHOWCASE_THEMES as readonly string[]).includes(value);
}

export const LETTERBOXD_TOP_ENTRY = 'letterboxd-top';

export type ThemeEntry = ShowcaseTheme | typeof LETTERBOXD_TOP_ENTRY;

export interface ThemeFamily {
  key: string;
  labelKey: TranslationKey;
  entries: readonly ThemeEntry[];
}

export const THEME_FAMILIES: readonly ThemeFamily[] = [
  {
    key: 'seasons',
    labelKey: 'showcase.themeFamilies.seasons',
    entries: ['noel', 'frissons', 'saint-valentin', 'vacances'],
  },
  {
    key: 'genres',
    labelKey: 'showcase.themeFamilies.genres',
    entries: [
      'comedies-francaises',
      'braquages',
      'science-fiction',
      'westerns',
      'guerre',
      'zombies',
      'comedies-musicales',
      'sport',
    ],
  },
  {
    key: 'eras',
    labelKey: 'showcase.themeFamilies.eras',
    entries: ['classiques', 'annees-70', 'annees-80', 'annees-90', 'annees-2000', 'annees-2010'],
  },
  {
    key: 'stories',
    labelKey: 'showcase.themeFamilies.stories',
    entries: [
      'twist',
      'voyages-dans-le-temps',
      'histoires-vraies',
      'road-movies',
      'huis-clos',
      'survie',
      'tueurs-en-serie',
      'dystopies',
    ],
  },
  {
    key: 'evening',
    labelKey: 'showcase.themeFamilies.evening',
    entries: [
      LETTERBOXD_TOP_ENTRY,
      'moins-de-90-min',
      'en-famille',
      'feel-good',
      'grandes-fresques',
      'indetronables',
      'pepites-a24',
    ],
  },
  {
    key: 'world',
    labelKey: 'showcase.themeFamilies.world',
    entries: ['cinema-coreen', 'animation-japonaise', 'cinema-italien'],
  },
];

export const HOME_THEME_ORDER: readonly ShowcaseTheme[] = [
  'comedies-francaises',
  'twist',
  'annees-80',
  'science-fiction',
  'braquages',
  'voyages-dans-le-temps',
  'feel-good',
  'annees-90',
  'cinema-coreen',
  'indetronables',
  'westerns',
  'animation-japonaise',
  'huis-clos',
];

const OCTOBER = 9;
const DECEMBER = 11;
const FEBRUARY = 1;
const VALENTINES_LAST_DAY = 14;
const JULY = 6;
const AUGUST = 7;

export function seasonalTheme(date: Date): ShowcaseTheme | null {
  const month = date.getMonth();
  if (month === DECEMBER) return 'noel';
  if (month === OCTOBER) return 'frissons';
  if (month === JULY || month === AUGUST) return 'vacances';
  if (month === FEBRUARY && date.getDate() <= VALENTINES_LAST_DAY) return 'saint-valentin';
  return null;
}

export function homeThemeEntries(date: Date): ThemeEntry[] {
  const season = seasonalTheme(date);
  const rest = HOME_THEME_ORDER.filter((theme) => theme !== season);
  return season ? [season, LETTERBOXD_TOP_ENTRY, ...rest] : [LETTERBOXD_TOP_ENTRY, ...rest];
}

export const TRENDING_GENRE_IDS = [28, 35, 53, 18, 27, 16] as const;
