import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import Chip from '@/shared/components/Chip';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import ListMoviesPage, {
  type ListMoviesHeaderSlots,
} from '@/features/library/components/ListMoviesPage';
import SaveListAction from '@/features/library/components/SaveListAction';
import type { WatchlistSortConfig } from '@/features/library/components/WatchlistToolbar';
import type { LibraryEntry } from '@/features/library/hooks/useLibraryToolbar';
import { useSavedListToggle } from '@/features/library/hooks/useSavedLists';
import { useWatchedKeys } from '@/features/library/hooks/useWatched';
import { useWatchlistToggle } from '@/features/library/hooks/useWatchlistToggle';
import { listCountLabel, withWatchedCount } from '@/features/library/utils/listCount';
import { listPageLabels } from '@/features/library/utils/listPageLabels';
import { watchedPercent } from '@/features/library/utils/listProgress';
import { LETTERBOXD_TOP_SOURCE } from '@/features/movies/api/letterboxdTopApi';
import { LetterboxdDots } from '@/features/movies/components/LetterboxdRank';
import {
  letterboxdRankOf,
  useLetterboxdTop,
  type LetterboxdRanks,
} from '@/features/movies/hooks/useLetterboxdTop';

type RankedEntry = LibraryEntry;

function ranksIn(
  items: ReadonlyArray<{ id: number; rank?: number | null }> | undefined
): LetterboxdRanks {
  return new Map(
    (items ?? []).flatMap((item) => (item.rank == null ? [] : [[item.id, item.rank] as const]))
  );
}

function saveTopSlot(
  isSignedIn: boolean,
  toggle: ReturnType<typeof useSavedListToggle>
): ListMoviesHeaderSlots['primary'] {
  return ({ isMobile }) => (
    <SaveListAction isSignedIn={isSignedIn} compact={isMobile} toggle={toggle} />
  );
}

function rankSorts(t: Translate): WatchlistSortConfig {
  return {
    keys: ['relevance', 'title', 'voteAverage', 'duration', 'year'],
    labels: { relevance: t('letterboxdTop.sortRank') },
    defaultKey: 'relevance',
  };
}

function updatedOn(updatedAt: string | null | undefined, locale: LocaleCode): string | null {
  if (!updatedAt) return null;
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Paris',
  }).format(date);
}

function TopMeta({ updatedAt, url }: Readonly<{ updatedAt: string | null; url: string }>) {
  const { t } = useTranslation();
  return (
    <>
      {updatedAt ? <span>{t('letterboxdTop.updatedOn', { date: updatedAt })}</span> : null}
      <Chip href={url} external size="sm" leading={<LetterboxdDots />} trailingIcon={ExternalLink}>
        {t('letterboxdTop.viewOnLetterboxd')}
      </Chip>
    </>
  );
}

export default function LetterboxdTopPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const isSignedIn = !!user;

  const top = useLetterboxdTop();
  const ranks = useMemo(() => ranksIn(top.data?.items), [top.data?.items]);
  const savedToggle = useSavedListToggle(LETTERBOXD_TOP_SOURCE, isSignedIn);
  const watchedKeys = useWatchedKeys(isSignedIn);
  const watchlistToggle = useWatchlistToggle(isSignedIn);

  const rows = top.data?.ready ? top.data.items : undefined;
  const items = useMemo<RankedEntry[]>(
    () =>
      (rows ?? []).map((row) => ({
        ...toTitleSummary(row),
        genreIds: row.genreIds ?? [],
        runtimeMinutes: row.runtimeMinutes ?? null,
        createdAt: '',
      })),
    [rows]
  );
  const sorts = useMemo(() => rankSorts(t), [t]);
  const name = t('letterboxdTop.title');

  usePageSeo({
    title: pageTitle(name),
    description: t('letterboxdTop.seoDescription'),
    noindex: true,
  });

  const watched = watchedKeys.ready ? watchedKeys.countAmong(items) : 0;
  const isWatched = isSignedIn ? (entry: RankedEntry) => watchedKeys.has(entry) : undefined;

  return (
    <ListMoviesPage
      title={name}
      subtitle={rows ? withWatchedCount(listCountLabel(items.length, t), watched, t) : null}
      items={items}
      isLoading={top.isPending}
      isError={top.isError}
      storageScope="catalog"
      storageListId="letterboxd_top-500"
      randomPick={{ historyKey: 'catalog.randomPick', source: 'catalog' }}
      emptyIcon={<LetterboxdDots />}
      labels={{
        ...listPageLabels(
          name,
          { title: t('letterboxdTop.pendingTitle'), message: t('letterboxdTop.pendingMessage') },
          t
        ),
        loadError: t('showcase.error'),
      }}
      header={{
        back: { to: ROUTES.home, label: t('showcase.backToHome') },
        progress: watchedPercent(watched, items.length),
        metaExtra: top.data ? (
          <TopMeta updatedAt={updatedOn(top.data.updatedAt, locale)} url={top.data.url} />
        ) : null,
        primary: saveTopSlot(isSignedIn, savedToggle),
      }}
      toolbarOptions={{ sorts }}
      card={{
        inWatchlist: (entry) => watchlistToggle.has(entry),
        isWatched,
        showListBadge: true,
        letterboxdRank: (entry) => letterboxdRankOf(ranks, entry),
        onToggleWatchlist: (entry) => watchlistToggle.toggle(entry),
        error: savedToggle.error ?? watchlistToggle.error,
      }}
    />
  );
}
