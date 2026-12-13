import {
  Fragment,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
} from 'react';
import clsx from 'clsx';
import { Link } from 'react-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Dices,
  Film,
  ListFilter,
  Plus,
  ThumbsUp,
} from 'lucide-react';
import { removeMovieFromEvent } from '@/features/events/api/eventMoviesApi';
import type { GroupWatchlistItem } from '@/features/events/api/groupWatchlistApi';
import {
  useGroupWatchlist,
  useGroupWatchlistAvailability,
} from '@/features/events/hooks/useGroupWatchlist';
import { usePersonCredits } from '@/features/events/hooks/usePeople';
import { addProposalToEvent } from '@/features/events/hooks/useProposeMovieToEvent';
import { haptic } from '@/shared/utils/haptics';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useWatchlist, useWatchlistAvailability } from '@/features/movies/hooks/useWatchlist';
import { useMovieDetails } from '@/features/movies/hooks/useMovieDetails';
import type { LockedSearchFilters } from '@/features/movies/utils/lockedSearchFilters';
import { matchesSearchFilters } from '@/features/movies/utils/matchesSearchFilters';
import { useMovieSearchFilters } from '@/features/movies/hooks/useMovieSearchFilters';
import {
  admitsTitle,
  imposedThemeChips,
  type ImposedTheme,
} from '@/features/events/lib/imposedTheme';
import AddMovieForm, {
  type MovieSearchItemAside,
  type MovieSuggestionGroup,
  type SearchFiltersState,
  type SuggestionsBrowsing,
} from '@/features/movies/components/AddMovieForm';
import { MovieDetailsContent } from '@/features/events/components/MovieDetailsPanel';
import MovieFacts from '@/features/movies/components/MovieFacts';
import StreamingStatus from '@/features/movies/components/StreamingStatus';
import TmdbAttribution from '@/features/movies/components/TmdbAttribution';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { getErrorMessage } from '@/shared/api/apiError';
import { posterImageSrc, tmdbPosterSrcForListDisplay } from '@/shared/utils/posterUrl';
import { safeTmdbWatchUrl } from '@/shared/utils/isSafeTmdbWatchPageUrl';
import { randomIndex } from '@/shared/utils/random';
import type { MovieData, MovieMediaType } from '@/shared/types/movie';
import { exceedsAgeLimit } from '@/features/movies/utils/contentWarnings';
import { ageLimitLabel, ageRatingLabel } from '@/features/events/lib/ageLimits';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import { getParticipantId } from '@/shared/utils/movieParticipant';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import Avatar from '@/shared/components/Avatar';
import EmptyState from '@/shared/components/EmptyState';
import { Tabs } from '@/shared/components/Tabs';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import Field from '@/shared/components/Field';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { ROUTES } from '@/app/routes';
import styles from './ProposeMovieDialog.module.css';
import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';

const MAX_SUGGESTIONS = 30;
const PITCH_MAX_LENGTH = 140;

type Proposal = { key: string; id: string; title: string };

type ReturnPoint = { scrollTop: number; trigger: HTMLElement };

type FeedbackTone = 'success' | 'error' | null;

type Props = {
  open: boolean;
  onClose: () => void;
  slug: string;
  eventName: string;
  participant: { participantId: string; pseudo: string };
  movies: MovieData[];
  onChanged: () => void;
  onVote: (movieId: string, value: 1) => Promise<void>;
  allowSeries?: boolean;
  maxProposals?: number | null;
  anonymous?: boolean;
  maxAgeRating?: number | null;
  imposedTheme?: ImposedTheme | null;
  groupId?: string | null;
};

type SourceKey = 'person' | 'group' | 'mine';

interface SuggestionSource {
  key: SourceKey;
  tabLabel: string;
  listTitle: string;
  items: MovieSearchItem[];
  action?: ReactNode;
}

interface Author {
  name: string;
  avatarId: string | null;
  frame: AvatarFrameId | null;
}

function useFilmographySuggestions(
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

function titleFacts(item: MovieSearchItem) {
  return { ...item, tmdbId: item.id };
}

function nightNotices(
  rules: { anonymous: boolean; maxAgeRating: number | null },
  t: Translate
): string[] {
  const notices: string[] = [];
  if (rules.anonymous) notices.push(t('events.propose.anonymousNotice'));
  if (rules.maxAgeRating !== null) {
    notices.push(
      t('events.propose.ageLimitNotice', { limit: ageLimitLabel(rules.maxAgeRating, t) })
    );
  }
  return notices;
}

function aboveAgeLimitNoteOf(
  ageRating: number | null,
  maxAgeRating: number | null,
  t: Translate
): string | null {
  if (ageRating === null || !exceedsAgeLimit({ ageRating }, { maxAgeRating })) return null;
  return t('events.propose.aboveAgeLimit', { rating: ageRatingLabel(ageRating, t) });
}

function keyOf(tmdbId: number, mediaType?: MovieMediaType | null): string {
  return `${mediaType ?? 'movie'}-${tmdbId}`;
}

function feedbackTone(error: string | null, toast: Proposal | null): FeedbackTone {
  if (error) return 'error';
  return toast ? 'success' : null;
}

function positiveLimit(limit: number | null | undefined): number | null {
  return limit != null && limit > 0 ? limit : null;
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

function useWatchlistSuggestions(enabled: boolean, allowSeries: boolean): MovieSearchItem[] {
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

function useGroupSuggestions(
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

function useSuggestionSources({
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

function suggestionGroupsOf(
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

function browsingOf({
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

function selectionOf(filters: SearchFiltersState): string | null {
  const chips = filters.activeFilterChips;
  return chips.length > 0 ? chips.map((chip) => chip.label).join(', ') : null;
}

function filtersHideAll(source: ShownSource | undefined, filters: SearchFiltersState): boolean {
  if (!source || source.kept.length > 0 || source.items.length === 0) return false;
  return filters.activeFilterChips.length > 0;
}

function drawFrom(pool: readonly MovieSearchItem[], current: MovieSearchItem | null) {
  const others = current
    ? pool.filter((item) => keyOf(item.id, item.mediaType) !== keyOf(current.id, current.mediaType))
    : pool;
  return others.length > 0 ? others[randomIndex(others.length)] : undefined;
}

function usePreviewNavigation() {
  const [preview, setPreview] = useState<MovieSearchItem | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnPointRef = useRef<ReturnPoint | null>(null);

  useLayoutEffect(() => {
    const scroller = bodyRef.current?.parentElement;
    if (preview) {
      if (scroller) scroller.scrollTop = 0;
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    const back = returnPointRef.current;
    if (!back) return;
    returnPointRef.current = null;
    if (scroller) scroller.scrollTop = back.scrollTop;
    if (back.trigger.isConnected) back.trigger.focus({ preventScroll: true });
  }, [preview]);

  const openPreview = useCallback((item: MovieSearchItem, trigger: HTMLElement) => {
    returnPointRef.current = {
      scrollTop: bodyRef.current?.parentElement?.scrollTop ?? 0,
      trigger,
    };
    setPreview(item);
  }, []);

  const closePreview = useCallback(() => setPreview(null), []);

  return { preview, openPreview, replacePreview: setPreview, closePreview, bodyRef, headingRef };
}

export default function ProposeMovieDialog({
  open,
  onClose,
  slug,
  eventName,
  participant,
  movies,
  onChanged,
  onVote,
  allowSeries = false,
  maxProposals = null,
  anonymous = false,
  maxAgeRating = null,
  imposedTheme = null,
  groupId = null,
}: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const { tmdbLanguage } = useLocale();
  const { user } = useAuth();
  const { track } = useAnalytics();
  const tabsId = useId();
  const [proposed, setProposed] = useState<Proposal[]>([]);
  const [toast, setToast] = useState<Proposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [votingId, setVotingId] = useState<string | null>(null);
  const { preview, openPreview, replacePreview, closePreview, bodyRef, headingRef } =
    usePreviewNavigation();
  const [drawnAmong, setDrawnAmong] = useState<number | null>(null);
  const [browsing, setBrowsing] = useState(true);
  const [activeSource, setActiveSource] = useState<SourceKey | null>(null);
  const filters = useMovieSearchFilters(tmdbLanguage, user?.ratingScale);
  const ownSuggestions = useWatchlistSuggestions(open && !!user, allowSeries);
  const group = useGroupSuggestions(groupId, open && !!user, allowSeries);
  const filmography = useFilmographySuggestions(imposedTheme, open, allowSeries);
  const shownSources = useSuggestionSources({
    ownSuggestions,
    group,
    filmography,
    filters,
    imposedTheme,
  });

  const moviesByKey = useMemo(
    () => new Map(movies.map((m) => [keyOf(m.tmdbId, m.mediaType), m])),
    [movies]
  );
  const proposedKeys = useMemo(() => new Set(proposed.map((p) => p.key)), [proposed]);
  const proposalLimit = positiveLimit(maxProposals);
  const myProposals = useMemo(
    () => movies.filter((m) => getParticipantId(m) === participant.participantId).length,
    [movies, participant.participantId]
  );
  const limitReached = proposalLimit !== null && myProposals >= proposalLimit;
  const lockedFilters = useMemo<LockedSearchFilters | undefined>(
    () =>
      imposedTheme
        ? {
            label: t('events.imposedTheme.lockedFilters'),
            chips: imposedThemeChips(imposedTheme, t, locale),
            filters: imposedTheme,
            admits: (item) => admitsTitle(imposedTheme, titleFacts(item)),
          }
        : undefined,
    [imposedTheme, t, locale]
  );

  const current = shownSources.find((source) => source.key === activeSource) ?? shownSources[0];
  const tabbed = shownSources.length > 1;

  const drawPool = useMemo(
    () =>
      (current?.kept ?? []).filter((item) => {
        const key = keyOf(item.id, item.mediaType);
        return !moviesByKey.has(key) && !proposedKeys.has(key);
      }),
    [current, moviesByKey, proposedKeys]
  );

  const showPreview = (item: MovieSearchItem, trigger: HTMLElement, among: number | null) => {
    setToast(null);
    setError(null);
    setDrawnAmong(among);
    openPreview(item, trigger);
  };
  const draw = (trigger: HTMLElement) => {
    const item = drawFrom(drawPool, null);
    if (!item) return;
    if (current) setActiveSource(current.key);
    showPreview(item, trigger, drawPool.length);
  };
  const drawAnother = () => {
    const item = drawFrom(drawPool, preview);
    if (item) replacePreview(item);
  };

  const showError = useCallback((message: string | null) => {
    if (message) setToast(null);
    setError(message);
  }, []);

  const propose = useCallback(
    async (item: MovieSearchItem, pitchNote?: string) => {
      setError(null);
      const created = await addProposalToEvent(
        slug,
        toTitleSummary(item),
        participant.participantId,
        pitchNote
      ).catch((error_: unknown) => {
        haptic('warning');
        throw error_;
      });
      haptic('success');
      track('movie_added', { mediaType: item.mediaType });
      const entry = { key: keyOf(item.id, item.mediaType), id: created.id, title: item.title };
      setProposed((prev) => [...prev.filter((p) => p.key !== entry.key), entry]);
      setToast(entry);
      onChanged();
    },
    [slug, participant.participantId, track, onChanged]
  );

  const undo = async () => {
    if (!toast) return;
    const entry = toast;
    setToast(null);
    setError(null);
    try {
      await removeMovieFromEvent(slug, entry.id, participant.participantId);
      setProposed((prev) => prev.filter((p) => p.key !== entry.key));
      onChanged();
    } catch (e) {
      showError(getErrorMessage(e, t('events.propose.undoError')));
    }
  };

  const vote = async (movieId: string) => {
    setError(null);
    setVotingId(movieId);
    try {
      await onVote(movieId, 1);
    } catch (e) {
      showError(getErrorMessage(e, t('movies.list.voteError')));
    } finally {
      setVotingId(null);
    }
  };

  const asideFor = (
    item: MovieSearchItem,
    inPreview: boolean
  ): MovieSearchItemAside | undefined => {
    const key = keyOf(item.id, item.mediaType);
    if (proposedKeys.has(key)) {
      return {
        action: (
          <span className={styles.done}>
            <Check size={ICON_SIZE.md} aria-hidden />
            <span className={styles.doneLabel}>{t('events.propose.added')}</span>
          </span>
        ),
      };
    }
    const movie = moviesByKey.get(key);
    if (!movie) {
      const author = group?.authors.get(key);
      return author ? { status: <AddedBy author={author} inPreview={inPreview} /> } : undefined;
    }
    if (getParticipantId(movie) === participant.participantId) {
      return {
        status: <span className={styles.by}>{t('events.propose.byYou')}</span>,
        action: (
          <span className={styles.done}>
            <Check size={ICON_SIZE.md} aria-hidden />
          </span>
        ),
      };
    }
    const voted = movie.myVote === 1;
    const voting = votingId === movie.id;
    return {
      status: (
        <span className={styles.by}>
          {movie.proposerPseudo
            ? t('events.propose.byOther', { name: movie.proposerPseudo })
            : t('events.propose.byAnonymous')}
        </span>
      ),
      action: (
        <Button
          type="button"
          variant={voted ? 'soft' : 'secondary'}
          className={styles.voteButton}
          aria-pressed={voted}
          aria-label={t('events.propose.voteAria', { title: item.title })}
          loading={voting}
          onClick={() => void vote(movie.id)}
        >
          {voting ? null : <ThumbsUp size={ICON_SIZE.md} aria-hidden />}
          <span className={styles.voteLabel}>
            {t(voted ? 'events.propose.voted' : 'events.propose.vote')}
          </span>
        </Button>
      ),
    };
  };

  const suggestionGroups = suggestionGroupsOf(current, tabbed && browsing);
  const canDraw = browsing && !preview && !limitReached && (current?.kept.length ?? 0) > 0;
  const footerDraw = canDraw ? { count: drawPool.length, onDraw: draw } : null;
  const selection = selectionOf(filters);

  const title = t('events.propose.title');
  const detail = (
    <p className={styles.detail}>
      <span>{eventName}</span>
      <span className={styles.sep} aria-hidden="true" />
      <span>
        {pluralizeCount(
          movies.length,
          'events.propose.moviesCountOne',
          'events.propose.moviesCountMany',
          t
        )}
      </span>
      {nightNotices({ anonymous, maxAgeRating }, t).map((notice) => (
        <Fragment key={notice}>
          <span className={styles.sep} aria-hidden="true" />
          <span>{notice}</span>
        </Fragment>
      ))}
    </p>
  );

  const body = (
    <>
      {preview ? (
        <MoviePreview
          key={keyOf(preview.id, preview.mediaType)}
          item={preview}
          aside={asideFor(preview, true)}
          canPropose={!limitReached}
          maxAgeRating={maxAgeRating}
          headingRef={headingRef}
          drawn={drawnAmong === null ? null : { among: drawnAmong, selection }}
          onDrawAnother={drawnAmong !== null && drawPool.length > 1 ? drawAnother : undefined}
          onBack={closePreview}
          onPropose={async (pitchNote) => {
            await propose(preview, pitchNote);
            closePreview();
          }}
        />
      ) : null}
      <div hidden={!!preview} className={styles.search}>
        <AddMovieForm
          slug={slug}
          onAddItem={(item) => propose(item)}
          onAdded={() => undefined}
          onAddError={showError}
          addDisabled={limitReached}
          addLabel={t('events.propose.add')}
          addAriaLabel={(movieTitle) => t('events.propose.addAria', { title: movieTitle })}
          addErrorLabel={t('events.propose.addError')}
          searchPlaceholder={t('events.propose.searchPlaceholder')}
          quickFilters
          historyChips
          flatResults
          hideAttribution
          suggestions={suggestionGroups.length > 0 ? suggestionGroups : undefined}
          filters={filters}
          browsing={browsingOf({
            sources: shownSources,
            current,
            tabsId,
            filters,
            onSelect: setActiveSource,
            onChange: setBrowsing,
          })}
          renderItemAside={(item) => asideFor(item, false)}
          onOpenItem={(item, trigger) => showPreview(item, trigger, null)}
          lockedFilters={lockedFilters}
        />
      </div>
    </>
  );

  const footer = (
    <ProposeFooter
      toast={toast}
      error={error}
      count={proposed.length}
      reachedLimit={limitReached ? proposalLimit : null}
      draw={footerDraw}
      onUndo={() => void undo()}
      onClose={onClose}
    />
  );

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={title}
      detail={detail}
      size="md"
      sheetSize="lg"
      footer={footer}
      className={styles.dialog}
    >
      <div ref={bodyRef} className={styles.body}>
        {body}
      </div>
    </ResponsiveDialog>
  );
}

function FiltersHideAll({ onClear }: Readonly<{ onClear: () => void }>) {
  const { t } = useTranslation();
  return (
    <EmptyState
      compact
      icon={<ListFilter size={ICON_SIZE.lg} />}
      title={t('events.propose.emptyFilters')}
      actions={
        <Button type="button" variant="secondary" size="sm" onClick={onClear}>
          {t('movies.search.filtersClearAll')}
        </Button>
      }
    />
  );
}

function AddedBy({ author, inPreview }: Readonly<{ author: Author; inPreview: boolean }>) {
  const { t } = useTranslation();
  const label = t('events.propose.addedBy', { name: author.name });
  if (inPreview) return <span className={styles.by}>{label}</span>;
  return (
    <span className={styles.addedBy} title={label}>
      <Avatar avatarId={author.avatarId} pseudo={author.name} size="xs" frame={author.frame} />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

type FooterDraw = { count: number; onDraw: (trigger: HTMLElement) => void };

function DrawButton({ draw }: Readonly<{ draw: FooterDraw }>) {
  const { t } = useTranslation();
  if (draw.count === 0) {
    return (
      <span className={clsx(styles.by, styles.draw)}>{t('events.propose.drawExhausted')}</span>
    );
  }
  return (
    <Button
      type="button"
      variant="secondary"
      className={styles.draw}
      onClick={(event) => draw.onDraw(event.currentTarget)}
    >
      <Dices size={ICON_SIZE.md} aria-hidden />
      {pluralizeCount(draw.count, 'events.propose.drawOne', 'events.propose.drawMany', t)}
    </Button>
  );
}

type FooterProps = {
  toast: Proposal | null;
  error: string | null;
  count: number;
  reachedLimit: number | null;
  draw: FooterDraw | null;
  onUndo: () => void;
  onClose: () => void;
};

function ProposeFooter({
  toast,
  error,
  count,
  reachedLimit,
  draw,
  onUndo,
  onClose,
}: Readonly<FooterProps>) {
  const { t } = useTranslation();
  const tone = feedbackTone(error, toast);
  return (
    <div className={styles.footer}>
      <div
        className={clsx(
          styles.notice,
          tone === 'success' && styles.noticeSuccess,
          tone === 'error' && styles.noticeError
        )}
      >
        {tone === 'success' ? (
          <Check size={ICON_SIZE.lg} aria-hidden className={styles.noticeIcon} />
        ) : null}
        {tone === 'error' ? (
          <AlertCircle size={ICON_SIZE.lg} aria-hidden className={styles.noticeIcon} />
        ) : null}
        <div className={styles.noticeText}>
          <output>
            {tone === 'success' && toast ? t('events.propose.toast', { title: toast.title }) : null}
          </output>
          <p role="alert">{error}</p>
        </div>
        {tone === 'success' ? (
          <Button type="button" variant="ghost" className={styles.noticeAction} onClick={onUndo}>
            {t('events.propose.undo')}
          </Button>
        ) : null}
      </div>
      <div className={styles.footerRow}>
        {draw ? <DrawButton draw={draw} /> : null}
        <div className={styles.footerText}>
          {count > 0 ? (
            <span className={styles.count}>
              {pluralizeCount(
                count,
                'events.propose.sessionCountOne',
                'events.propose.sessionCountMany',
                t
              )}
            </span>
          ) : null}
          {reachedLimit === null ? null : (
            <span className={styles.limit}>
              {pluralizeCount(
                reachedLimit,
                'events.propose.limitReachedOne',
                'events.propose.limitReachedMany',
                t
              )}
            </span>
          )}
          <TmdbAttribution className={styles.attribution} />
        </div>
        <Button type="button" variant={count > 0 ? 'primary' : 'secondary'} onClick={onClose}>
          {count > 0 ? t('events.propose.done') : t('common.close')}
        </Button>
      </div>
    </div>
  );
}

function DrawnChip({ among }: Readonly<{ among: number }>) {
  const { t } = useTranslation();
  return (
    <Chip size="sm" tone="primary" icon={Dices} className={styles.drawnChip}>
      {pluralizeCount(among, 'events.propose.drawnAmongOne', 'events.propose.drawnAmongMany', t)}
    </Chip>
  );
}

function DrawnSelection({ selection }: Readonly<{ selection: string | null }>) {
  const { t } = useTranslation();
  if (!selection) return null;
  return (
    <p className={styles.selection}>{t('events.propose.drawnSelection', { filters: selection })}</p>
  );
}

type PreviewProps = {
  item: MovieSearchItem;
  aside: MovieSearchItemAside | undefined;
  canPropose: boolean;
  maxAgeRating: number | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  drawn: { among: number; selection: string | null } | null;
  onDrawAnother?: () => void;
  onBack: () => void;
  onPropose: (pitchNote: string | undefined) => Promise<void>;
};

function MoviePreview({
  item,
  aside,
  canPropose,
  maxAgeRating,
  headingRef,
  drawn,
  onDrawAnother,
  onBack,
  onPropose,
}: Readonly<PreviewProps>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const panelId = useId();
  const [pitch, setPitch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const details = useMovieDetails(item.id, true, item.mediaType);
  const rawPoster = posterImageSrc(item.posterPath);
  const poster = rawPoster ? tmdbPosterSrcForListDisplay(rawPoster) : undefined;
  const offers = item.watchProviders == null ? details.data : item;
  const genres = details.data?.genres.join(', ');

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onPropose(pitch.trim() || undefined);
    } catch (err) {
      setError(getErrorMessage(err, t('events.propose.addError')));
    } finally {
      setBusy(false);
    }
  };

  const aboveAgeLimitNote = aboveAgeLimitNoteOf(details.data?.ageRating ?? null, maxAgeRating, t);

  let outcome: ReactNode;
  if (aboveAgeLimitNote) {
    outcome = <p className={styles.aboveAgeLimit}>{aboveAgeLimitNote}</p>;
  } else if (aside?.action) {
    outcome = (
      <div className={styles.previewOutcome}>
        {aside.status}
        {aside.action}
      </div>
    );
  } else {
    outcome = (
      <form className={styles.pitchForm} onSubmit={submit}>
        {aside?.status}
        <Field
          label={
            <>
              {t('events.propose.pitchLabel')}{' '}
              <span className={styles.pitchOptional}>{t('events.propose.pitchOptional')}</span>
            </>
          }
          className={styles.pitchField}
        >
          {({ id, describedBy }) => (
            <textarea
              id={id}
              className={clsx('input', styles.pitchInput)}
              maxLength={PITCH_MAX_LENGTH}
              rows={3}
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              placeholder={t('events.propose.pitchPlaceholder')}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        <div className={styles.previewActions}>
          {onDrawAnother ? (
            <Button type="button" variant="secondary" onClick={onDrawAnother}>
              <Dices size={ICON_SIZE.md} aria-hidden />
              {t('events.propose.drawAnother')}
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !canPropose}
            className={styles.previewAdd}
          >
            <Plus size={ICON_SIZE.md} aria-hidden />
            {t('events.propose.previewAdd')}
          </Button>
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <div className={styles.preview}>
      <button type="button" className={styles.back} onClick={onBack}>
        <ArrowLeft size={ICON_SIZE.md} aria-hidden />
        {t('events.propose.back')}
      </button>
      <div className={styles.previewTop}>
        <div className={styles.previewPoster}>
          {poster ? (
            <img src={poster} alt="" decoding="async" />
          ) : (
            <div className={styles.previewPosterEmpty} aria-hidden>
              <Film size={ICON_SIZE['2xl']} />
            </div>
          )}
        </div>
        <div className={styles.previewInfo}>
          {drawn ? <DrawnChip among={drawn.among} /> : null}
          <h3 ref={headingRef} tabIndex={-1} className={styles.previewTitle}>
            {item.title}
          </h3>
          <MovieFacts movie={item} scale={user?.ratingScale} className={styles.facts} />
          {genres ? <p className={styles.genres}>{genres}</p> : null}
          <DrawnSelection selection={drawn?.selection ?? null} />
        </div>
      </div>
      {offers?.watchProviders ? (
        <section className={styles.where} aria-label={t('events.propose.streamingTitle')}>
          {offers.watchProviders.some((p) => p.type === 'flatrate') ? (
            <StreamingStatus
              providers={offers.watchProviders}
              watchPageUrl={safeTmdbWatchUrl(offers.tmdbWatchPageUrl)}
              maxVisible={6}
            />
          ) : (
            <p className={styles.notStreaming}>{t('events.propose.notStreaming')}</p>
          )}
        </section>
      ) : null}
      {outcome}
      <MovieDetailsContent
        query={{ data: details.data, isLoading: details.isLoading, isError: details.isError }}
        mediaType={item.mediaType}
        panelId={panelId}
      />
    </div>
  );
}
