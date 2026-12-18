import { useMemo, useState } from 'react';
import { Film } from 'lucide-react';
import PageLayout from '@/shared/components/PageLayout';
import EmptyState from '@/shared/components/EmptyState';
import SearchField from '@/shared/components/SearchField';
import BackLink from '@/shared/components/BackLink';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { ROUTES } from '@/app/routes';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import MovieCollectionCard, {
  MovieCollectionRows,
} from '@/features/movies/components/MovieCollectionCard';
import { posterStackSources } from '@/features/movies/utils/posterStack';
import { LetterboxdDots } from '@/features/movies/components/LetterboxdRank';
import { useShowcaseThemes } from '@/features/movies/hooks/useMovieShowcase';
import { useLetterboxdTopPreview } from '@/features/movies/hooks/useLetterboxdTop';
import {
  LETTERBOXD_TOP_ENTRY,
  THEME_FAMILIES,
  THEME_LABEL_KEYS,
  type ThemeEntry,
} from '@/features/movies/showcaseSections';
import styles from './ShowcaseThemesPage.module.css';

function foldForSearch(value: string) {
  return value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function usePosterSourcesByEntry() {
  const themes = useShowcaseThemes();
  const top = useLetterboxdTopPreview();
  return useMemo(() => {
    const byEntry = new Map<string, string[]>();
    for (const preview of themes.data ?? []) {
      byEntry.set(
        preview.theme,
        posterStackSources(preview.posters.map((poster) => poster.posterPath))
      );
    }
    const topItems = top.data?.ready ? top.data.items : [];
    byEntry.set(LETTERBOXD_TOP_ENTRY, posterStackSources(topItems.map((item) => item.posterPath)));
    return byEntry;
  }, [themes.data, top.data]);
}

export default function ShowcaseThemesPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const postersByEntry = usePosterSourcesByEntry();

  usePageSeo({
    title: pageTitle(t('showcase.sections.themeTitle')),
    description: t('showcase.seo.themesDescription'),
    canonical: absoluteUrl(ROUTES.showcaseThemes),
  });

  const entryName = (entry: ThemeEntry) =>
    entry === LETTERBOXD_TOP_ENTRY ? t('letterboxdTop.title') : t(THEME_LABEL_KEYS[entry]);

  const query = foldForSearch(search);
  const families = THEME_FAMILIES.map((family) => ({
    ...family,
    entries: family.entries.filter((entry) => foldForSearch(entryName(entry)).includes(query)),
  })).filter((family) => family.entries.length > 0);

  return (
    <PageLayout className={styles.layout}>
      <BackLink to={ROUTES.home}>{t('nav.home')}</BackLink>

      <div className={styles.headerText}>
        <h1 className={styles.pageTitle}>{t('showcase.sections.themeTitle')}</h1>
        <p className={styles.pageSubtitle}>{t('showcase.themeSubtitle')}</p>
      </div>

      <SearchField
        className={styles.search}
        value={search}
        onChange={setSearch}
        ariaLabel={t('showcase.themesToolbar.searchLabel')}
        placeholder={t('showcase.themesToolbar.searchPlaceholder')}
      />

      {families.length === 0 ? (
        <EmptyState
          icon={<Film aria-hidden size={ICON_SIZE['3xl']} />}
          title={t('showcase.themesToolbar.noMatch')}
          message={t('showcase.themesToolbar.noMatchMessage')}
        />
      ) : null}

      {families.map((family) => {
        const label = t(family.labelKey);
        return (
          <section key={family.key} className={styles.family} aria-label={label}>
            <h2 className={styles.familyLabel}>{label}</h2>
            <MovieCollectionRows label={label}>
              {family.entries.map((entry) => (
                <MovieCollectionCard
                  key={entry}
                  layout="row"
                  to={
                    entry === LETTERBOXD_TOP_ENTRY
                      ? ROUTES.letterboxdTop
                      : ROUTES.showcaseTheme(entry)
                  }
                  name={entryName(entry)}
                  namePrefix={entry === LETTERBOXD_TOP_ENTRY ? <LetterboxdDots /> : undefined}
                  stackSrcs={postersByEntry.get(entry) ?? []}
                  emptyIcon={<Film size={ICON_SIZE.lg} />}
                />
              ))}
            </MovieCollectionRows>
          </section>
        );
      })}
    </PageLayout>
  );
}
