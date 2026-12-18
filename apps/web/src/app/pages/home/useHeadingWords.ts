import { useLocale, useTranslation, type TranslationKey } from '@/shared/i18n';
import { genreLabel } from '@/shared/utils/tmdbGenres';
import type { ShowcaseDecade } from '@/features/movies/api/showcaseApi';
import { PROVIDER_LABEL_KEYS, THEME_LABEL_KEYS } from '@/features/movies/showcaseSections';
import type { HeadingWords } from './homeFeedPlan';

export const DECADE_LABEL_KEYS: Record<ShowcaseDecade, TranslationKey> = {
  '2020': 'home.feed.decade.2020',
  '2010': 'home.feed.decade.2010',
  '2000': 'home.feed.decade.2000',
  '1990': 'home.feed.decade.1990',
  '1980': 'home.feed.decade.1980',
  '1970': 'home.feed.decade.1970',
  'before-1970': 'home.feed.decade.before-1970',
};

export function useHeadingWords(): HeadingWords {
  const { t } = useTranslation();
  const { locale } = useLocale();
  return {
    t,
    genre: (genreId) => genreLabel(genreId, locale),
    provider: (provider) => t(PROVIDER_LABEL_KEYS[provider]),
    theme: (theme) => t(THEME_LABEL_KEYS[theme]),
    decade: (decade) => t(DECADE_LABEL_KEYS[decade]),
  };
}
