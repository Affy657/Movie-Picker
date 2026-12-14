import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { GroupWatchlistItem } from '@/features/events/api/groupWatchlistApi';
import {
  useGroupWatchlist,
  useGroupWatchlistAvailability,
} from '@/features/events/hooks/useGroupWatchlist';
import { usePersonCredits } from '@/features/events/hooks/usePeople';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useWatchlist, useWatchlistAvailability } from '@/features/movies/hooks/useWatchlist';
import { matchesSearchFilters } from '@/features/movies/utils/matchesSearchFilters';
import { admitsTitle, type ImposedTheme } from '@/features/events/lib/imposedTheme';
import type {
  MovieSuggestionGroup,
  SearchFiltersState,
  SuggestionsBrowsing,
} from '@/features/movies/components/addMovieFormTypes';
import { useTranslation } from '@/shared/i18n';
import { randomIndex } from '@/shared/utils/random';
import type { MovieMediaType } from '@/shared/types/movie';
import { Tabs } from '@/shared/components/Tabs';
import { ROUTES } from '@/app/routes';
import styles from './ProposeMovieDialog.module.css';
import { type Author, FiltersHideAll } from './ProposeMovieFooter';

const MAX_SUGGESTIONS = 30;

export type SourceKey = 'person' | 'group' | 'mine';

interface SuggestionSource {
  key: SourceKey;
  tabLabel: string;
  listTitle: string;
  items: MovieSearchItem[];
  action?: ReactNode;
}

export function useFilmographySuggestions(
  imposedTheme: ImposedTheme | null,
  open: boolean,
  allowSeries: boolean
): { name: string; items: MovieSearchItem[] } | null {
  const person = imposedTheme?.person ?? null;
  const credits = usePersonCredits(open && person ? person.id : null);
  return useMemo(() => {
    const items = (credits?.credits ?? [])
      .filter((item) => allowSeries || item.mediaType !== 'tv')
      .filter((item) => !imposedTheme || admitsTitle(imposedTheme, titleFacts(item)));
    if (!person || items.length === 0) return null;
    return { name: person.name, items };
  }, [credits, person, imposedTheme, allowSeries]);
}

export function titleFacts(item: MovieSearchItem) {
  return { ...item, tmdbId: item.id };
}

export function keyOf(tmdbId: number, mediaType?: MovieMediaType | null): string {
  return `${mediaType ?? 'movie'}-${tmdbId}`;
}

type SuggestedTitle = Pick<
  GroupWatchlistItem,
  | 'tmdbId'
  | 'mediaType'
  | 'title'
  | 'year'
  | 'posterPath'
  | 'voteAverage'
  | 'runtimeMinutes'
  | 'genreIds'
>;

type TitleOffer = Pick<
  MovieSearchItem,
  'voteAverage' | 'runtimeMinutes' | 'watchProviders' | 'tmdbWatchPageUrl'
>;

function toSuggestion(item: SuggestedTitle, offer?: Partial<TitleOffer>): MovieSearchItem {
  return {
    id: item.tmdbId,
    mediaType: item.mediaType,
    title: item.title,
    year: item.year,
    posterPath: item.posterPath,
    voteAverage: item.voteAverage ?? offer?.voteAverage ?? null,
    runtimeMinutes: item.runtimeMinutes ?? offer?.runtimeMinutes ?? null,
    genreIds: item.genreIds,
    watchProviders: offer?.watchProviders ?? null,
    tmdbWatchPageUrl: offer?.tmdbWatchPageUrl ?? null,
  };
}

export function useWatchlistSuggestions(enabled: boolean, allowSeries: boolean): MovieSearchItem[] {
  const watchlist = useWatchlist({ enabled });
  const availability = useWatchlistAvailability({ enabled });
  return useMemo(() => {
    const offers = new Map(
      (availability.data?.items ?? []).map((a) => [keyOf(a.tmdbId, a.mediaType), a])
    );
    return (watchlist.data ?? [])
      .filter((item) => allowSeries || item.mediaType !== 'tv')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => toSuggestion(item, offers.get(keyOf(item.tmdbId, item.mediaType))));
  }, [watchlist.data, availability.data, allowSeries]);
}

interface GroupSuggestions {
  groupName: string;
  items: MovieSearchItem[];
  authors: Map<string, Author>;
}

export function useGroupSuggestions(
  groupId: string | null,
  enabled: boolean,
  allowSeries: boolean
): GroupSuggestions | null {
  const options = { enabled: enabled && !!groupId };
  const list = useGroupWatchlist(groupId ?? undefined, options);
  const availability = useGroupWatchlistAvailability(groupId ?? undefined, options);
  return useMemo(() => {
    if (!list.data) return null;
    const offers = new Map(
      (availability.data?.items ?? []).map((a) => [keyOf(a.tmdbId, a.mediaType), a])
    );
    const items = list.data.items.filter((item) => allowSeries || item.mediaType !== 'tv');
    return {
      groupName: list.data.groupName,
      items: items.map((item) =>
        toSuggestion(item, offers.get(keyOf(item.tmdbId, item.mediaType)))
      ),
      authors: new Map(
        items.flatMap((item): Array<[string, Author]> =>
          item.addedBy
            ? [
                [
                  keyOf(item.tmdbId, item.mediaType),
                  {
                    name: item.addedBy.displayName,
                    avatarId: item.addedBy.avatarId || null,
                    frame: item.addedBy.avatarFrame,
                  },
                ],
              ]
            : []
        )
      ),
    };
  }, [list.data, availability.data, allowSeries]);
}

type ShownSource = SuggestionSource & { kept: MovieSearchItem[] };

export function useSuggestionSources({
  ownSuggestions,
  group,
  filmography,
  filters,
  imposedTheme,
}: Readonly<{
  ownSuggestions: MovieSearchItem[];
  group: GroupSuggestions | null;
  filmography: { name: string; items: MovieSearchItem[] } | null;
  filters: SearchFiltersState;
  imposedTheme: ImposedTheme | null;
}>): ShownSource[] {
  const { t } = useTranslation();
  const sources = useMemo(() => {
    const onTheme = (items: MovieSearchItem[]) =>
      imposedTheme ? items.filter((item) => admitsTitle(imposedTheme, titleFacts(item))) : items;
    const groupKeys = new Set((group?.items ?? []).map((item) => keyOf(item.id, item.mediaType)));
    const mine = onTheme(
      ownSuggestions.filter((item) => !groupKeys.has(keyOf(item.id, item.mediaType)))
    );
    const groupItems = onTheme(group?.items ?? []);
    const all: SuggestionSource[] = [];
    if (filmography) {
      const title = t('events.imposedTheme.personTitles', { name: filmography.name });
      all.push({ key: 'person', tabLabel: title, listTitle: title, items: filmography.items });
    }
    if (group && groupItems.length > 0) {
      all.push({
        key: 'group',
        tabLabel: t('events.propose.tabGroup'),
        listTitle: t('events.propose.groupList', { name: group.groupName }),
        items: groupItems,
      });
    }
    if (mine.length > 0) {
      all.push({
        key: 'mine',
        tabLabel: t('events.propose.tabMine'),
        listTitle: t('events.propose.myList'),
        items: mine,
      });
    }
    return all;
  }, [filmography, group, ownSuggestions, imposedTheme, t]);

  const { activeFilters, availabilityFilter } = filters;
  return useMemo(
    () =>
      sources.map((source) => ({
        ...source,
        kept: source.items.filter((item) =>
          matchesSearchFilters(item, activeFilters, availabilityFilter)
        ),
      })),
    [sources, activeFilters, availabilityFilter]
  );
}

export function suggestionGroupsOf(
  current: ShownSource | undefined,
  tabbed: boolean
): MovieSuggestionGroup[] {
  if (!current) return [];
  return [
    {
      title: current.listTitle,
      items: current.kept.slice(0, MAX_SUGGESTIONS),
      hideTitle: tabbed,
      action: current.key === 'mine' ? <SeeAllMine /> : undefined,
    },
  ];
}

function SeeAllMine() {
  const { t } = useTranslation();
  return (
    <Link to={ROUTES.watchlist} className={styles.seeAll}>
      {t('events.propose.myListSeeAll')}
    </Link>
  );
}

export function browsingOf({
  sources,
  current,
  tabsId,
  filters,
  onSelect,
  onChange,
}: Readonly<{
  sources: ShownSource[];
  current: ShownSource | undefined;
  tabsId: string;
  filters: SearchFiltersState;
  onSelect: (key: SourceKey) => void;
  onChange: (browsing: boolean) => void;
}>): SuggestionsBrowsing {
  const empty = filtersHideAll(current, filters) ? (
    <FiltersHideAll onClear={filters.clearAllFilters} />
  ) : undefined;
  if (!current || sources.length < 2) return { empty, onChange };
  return {
    header: (
      <SourceTabs idBase={tabsId} sources={sources} active={current.key} onSelect={onSelect} />
    ),
    panel: { idBase: tabsId, tabKey: current.key },
    empty,
    onChange,
  };
}

function SourceTabs({
  idBase,
  sources,
  active,
  onSelect,
}: Readonly<{
  idBase: string;
  sources: ShownSource[];
  active: SourceKey;
  onSelect: (key: SourceKey) => void;
}>) {
  const { t } = useTranslation();
  return (
    <Tabs
      idBase={idBase}
      tabs={sources.map((source) => ({
        key: source.key,
        label: source.tabLabel,
        badge: source.kept.length,
      }))}
      active={active}
      onChange={onSelect}
      ariaLabel={t('events.propose.sourcesAria')}
    />
  );
}

export function selectionOf(filters: SearchFiltersState): string | null {
  const chips = filters.activeFilterChips;
  return chips.length > 0 ? chips.map((chip) => chip.label).join(', ') : null;
}

function filtersHideAll(source: ShownSource | undefined, filters: SearchFiltersState): boolean {
  if (!source || source.kept.length > 0 || source.items.length === 0) return false;
  return filters.activeFilterChips.length > 0;
}

export function drawFrom(pool: readonly MovieSearchItem[], current: MovieSearchItem | null) {
  const others = current
    ? pool.filter((item) => keyOf(item.id, item.mediaType) !== keyOf(current.id, current.mediaType))
    : pool;
  return others.length > 0 ? others[randomIndex(others.length)] : undefined;
}
