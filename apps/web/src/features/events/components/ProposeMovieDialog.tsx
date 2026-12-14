import { Fragment, useCallback, useId, useMemo, useState } from 'react';
import { Check, ThumbsUp } from 'lucide-react';
import { removeMovieFromEvent } from '@/features/events/api/eventMoviesApi';
import { addProposalToEvent } from '@/features/events/hooks/useProposeMovieToEvent';
import { haptic } from '@/shared/utils/haptics';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { LockedSearchFilters } from '@/features/movies/utils/lockedSearchFilters';
import { useMovieSearchFilters } from '@/features/movies/hooks/useMovieSearchFilters';
import {
  admitsTitle,
  imposedThemeChips,
  type ImposedTheme,
} from '@/features/events/lib/imposedTheme';
import AddMovieForm from '@/features/movies/components/AddMovieForm';
import type { MovieSearchItemAside } from '@/features/movies/components/addMovieFormTypes';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { getErrorMessage } from '@/shared/api/apiError';
import type { MovieData } from '@/shared/types/movie';
import { ageLimitLabel } from '@/features/events/lib/ageLimits';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import { getParticipantId } from '@/shared/utils/movieParticipant';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './ProposeMovieDialog.module.css';
import { type Proposal, AddedBy, ProposeFooter } from './ProposeMovieFooter';
import { MoviePreview } from './ProposeMoviePreview';
import {
  type SourceKey,
  useFilmographySuggestions,
  titleFacts,
  keyOf,
  useWatchlistSuggestions,
  useGroupSuggestions,
  useSuggestionSources,
  suggestionGroupsOf,
  browsingOf,
  selectionOf,
  drawFrom,
} from './proposeSuggestionSources';
import { usePreviewNavigation } from './useProposePreviewNavigation';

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

function positiveLimit(limit: number | null | undefined): number | null {
  return limit != null && limit > 0 ? limit : null;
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
