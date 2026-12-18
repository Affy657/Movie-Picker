import { useId, type ReactNode, type RefObject } from 'react';
import clsx from 'clsx';
import { Check, History, ListFilter, Lock, Plus } from 'lucide-react';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { RatingScale } from '@/shared/types/theme';
import TmdbAttribution from '@/features/movies/components/TmdbAttribution';
import { SEARCH_MIN_CHARS } from '@/features/movies/hooks/useMovieSearch';
import type { LockedSearchFilters } from '@/features/movies/utils/lockedSearchFilters';
import MovieSearchFiltersPanel from '@/features/movies/components/MovieSearchFiltersPanel';
import MovieSearchQuickFilters from '@/features/movies/components/MovieSearchQuickFilters';
import ActiveFilterChips from '@/features/movies/components/ActiveFilterChips';
import Chip from '@/shared/components/Chip';
import { TabPanel } from '@/shared/components/Tabs';
import styles from './AddMovieForm.module.css';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import CountBadge from '@/shared/components/CountBadge';
import type { SearchFiltersState, SuggestionsBrowsing } from './addMovieFormTypes';
import { viewFlags } from './addMovieFormBehavior';

type AddActionLabels = {
  add: string;
  aria: (title: string) => string;
  added: string;
  addedHint?: string;
};

export function addActionLabelsFor(
  custom: {
    addLabel?: string;
    addAriaLabel?: (title: string) => string;
    alreadyAddedLabel?: string;
    alreadyAddedHint?: string;
  },
  t: Translate
): AddActionLabels {
  return {
    add: custom.addLabel ?? t('movies.search.addButton'),
    aria: custom.addAriaLabel ?? ((title) => t('movies.search.addButtonAria', { title })),
    added: custom.alreadyAddedLabel ?? t('movies.search.alreadyListed'),
    addedHint: custom.alreadyAddedHint,
  };
}

export function AddAction({
  item,
  alreadyAdded,
  blocked,
  onAdd,
  labels,
}: Readonly<{
  item: MovieSearchItem;
  alreadyAdded: boolean;
  blocked: boolean;
  onAdd: (item: MovieSearchItem, trigger: HTMLElement) => void;
  labels: AddActionLabels;
}>) {
  if (alreadyAdded) {
    return (
      <span className={styles.added} title={labels.addedHint}>
        <Check size={ICON_SIZE.md} aria-hidden />
        {labels.added}
      </span>
    );
  }
  return (
    <Button
      type="button"
      variant="secondary"
      className={styles.addButton}
      onClick={(e) => onAdd(item, e.currentTarget)}
      disabled={blocked}
      aria-label={labels.aria(item.title)}
    >
      <Plus size={ICON_SIZE.md} aria-hidden />
      <span className={styles.addLabel}>{labels.add}</span>
    </Button>
  );
}

export function FiltersToggle({
  filters,
  panelId,
  toggleRef,
}: Readonly<{
  filters: SearchFiltersState;
  panelId: string;
  toggleRef: RefObject<HTMLButtonElement | null>;
}>) {
  const { t } = useTranslation();
  const activeFiltersCount = filters.activeFilterChips.length;
  return (
    <Button
      ref={toggleRef}
      variant={filters.filtersOpen ? 'soft' : 'secondary'}
      className={clsx(styles.filterIconBtn, styles.filterIconBtnLabeled)}
      onClick={() => filters.setFiltersOpen((v) => !v)}
      aria-expanded={filters.filtersOpen}
      aria-controls={panelId}
      data-filters-toggle
    >
      <ListFilter size={ICON_SIZE.sm} aria-hidden />
      <span className={styles.filterIconBtnLabel}>{t('movies.search.filtersToggle')}</span>
      {activeFiltersCount > 0 && (
        <CountBadge value={activeFiltersCount} size="sm" aria-hidden="true" />
      )}
    </Button>
  );
}

export function LockedFilterChips({ locked }: Readonly<{ locked: LockedSearchFilters }>) {
  return (
    <ul className={styles.lockedFilters} aria-label={locked.label}>
      {locked.chips.map((chip) => (
        <li key={chip}>
          <Chip tone="primary" icon={Lock}>
            {chip}
          </Chip>
        </li>
      ))}
    </ul>
  );
}

export function FiltersArea({
  quick,
  filters,
  tmdbLanguage,
  panelId,
  panelRef,
  ratingScale,
}: Readonly<{
  quick: boolean;
  filters: SearchFiltersState;
  tmdbLanguage: string;
  panelId: string;
  panelRef: RefObject<HTMLDivElement | null>;
  ratingScale?: RatingScale;
}>) {
  const { t } = useTranslation();
  if (quick) return <MovieSearchQuickFilters filters={filters} tmdbLanguage={tmdbLanguage} />;
  return (
    <>
      <ActiveFilterChips
        chips={filters.activeFilterChips}
        groupAriaLabel={t('movies.search.filtersToggle')}
        removeAriaLabel={t('movies.search.removeFilterAria')}
        clearAllLabel={t('movies.search.filtersClearAll')}
        onClearAll={filters.clearAllFilters}
      />
      {filters.filtersOpen && (
        <div ref={panelRef}>
          <MovieSearchFiltersPanel
            panelId={panelId}
            tmdbLanguage={tmdbLanguage}
            selectedGenres={filters.selectedGenres}
            selectedDecade={filters.selectedDecade}
            voteMin={filters.voteMin}
            selectedLanguage={filters.selectedLanguage}
            availabilityFilter={filters.availabilityFilter}
            runtimeRange={filters.runtimeRange}
            ratingScale={ratingScale}
            onToggleGenre={filters.toggleGenre}
            onToggleDecade={filters.toggleDecade}
            onToggleVoteMin={filters.toggleVoteMin}
            onToggleLanguage={filters.toggleLanguage}
            onToggleAvailability={filters.toggleAvailability}
            onChangeRuntimeRange={filters.changeRuntimeRange}
          />
        </div>
      )}
    </>
  );
}

export function HistoryChips({
  history,
  onSelect,
}: Readonly<{ history: string[]; onSelect: (query: string) => void }>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.sectionTitle}>
        {t('movies.search.historyTitle')}
      </h3>
      <div className={styles.recentChips}>
        {history.map((entry) => (
          <Chip
            key={entry}
            icon={History}
            onClick={() => onSelect(entry)}
            ariaLabel={t('movies.search.historySelectAria', { query: entry })}
          >
            {entry}
          </Chip>
        ))}
      </div>
    </section>
  );
}

function NoResults({ term, withTip }: Readonly<{ term: string; withTip: boolean }>) {
  const { t } = useTranslation();
  const forQuery = term.length >= SEARCH_MIN_CHARS;
  return (
    <div className={styles.noResults}>
      <p className={styles.noResultsHint}>
        {forQuery
          ? t('movies.search.noResultsForQuery', { query: term })
          : t('movies.search.noResultsForFilters')}
      </p>
      {withTip && forQuery ? (
        <p className={styles.noResultsTip}>{t('movies.search.noResultsTip')}</p>
      ) : null}
    </div>
  );
}

export function ResultsBlock({
  region,
  flat,
  withAttribution,
  children,
}: Readonly<{
  region: string | null | undefined;
  flat: boolean;
  withAttribution: boolean;
  children: ReactNode;
}>) {
  const { t } = useTranslation();
  return (
    <>
      {region ? (
        <p className={styles.regionHint}>{t('movies.search.regionHint', { region })}</p>
      ) : null}
      <ul
        className={clsx(styles.results, flat && styles.resultsFlat)}
        aria-label={t('movies.search.resultsListAria')}
      >
        {children}
      </ul>
      {withAttribution ? <TmdbAttribution /> : null}
    </>
  );
}

export function SuggestionsPanel({
  panel,
  empty,
  children,
}: Readonly<{ panel: SuggestionsBrowsing['panel']; empty: ReactNode; children: ReactNode }>) {
  if (!panel) {
    return (
      <>
        {children}
        {empty}
      </>
    );
  }
  return (
    <TabPanel idBase={panel.idBase} tabKey={panel.tabKey} active className={styles.panel}>
      {children}
      {empty}
    </TabPanel>
  );
}

export function SuggestionsSection({
  title,
  action,
  hideTitle = false,
  flat,
  children,
}: Readonly<{
  title: string;
  action?: ReactNode;
  hideTitle?: boolean;
  flat: boolean;
  children: ReactNode[];
}>) {
  const { t } = useTranslation();
  const titleId = useId();
  const heading = (
    <h3 id={titleId} className={hideTitle ? 'visually-hidden' : styles.sectionTitle}>
      {title}
    </h3>
  );
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      {hideTitle && !action ? (
        heading
      ) : (
        <div className={clsx(styles.sectionHead, hideTitle && styles.sectionHeadEnd)}>
          {heading}
          {action}
        </div>
      )}
      {children.length > 0 ? (
        <ul className={clsx(styles.results, flat && styles.resultsFlat)} aria-label={title}>
          {children}
        </ul>
      ) : (
        <p className={styles.noResultsHint}>{t('movies.search.noResultsForFilters')}</p>
      )}
    </section>
  );
}

export function SearchMessages({
  flags,
  term,
  withTip,
  minCharsHintId,
  statusLabel,
  error,
}: Readonly<{
  flags: ReturnType<typeof viewFlags>;
  term: string;
  withTip: boolean;
  minCharsHintId: string;
  statusLabel: string;
  error: string | null;
}>) {
  const { t } = useTranslation();
  return (
    <>
      {flags.showMinCharsHint ? (
        <p id={minCharsHintId} className={styles.minCharsHint}>
          {t('movies.search.liveSearchMinCharsHint', { min: SEARCH_MIN_CHARS })}
        </p>
      ) : null}
      <p role="status" aria-live="polite" aria-atomic="true" className="visually-hidden">
        {statusLabel}
      </p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {flags.showNoResults ? <NoResults term={term} withTip={withTip} /> : null}
      {flags.showAvailabilityEmpty ? (
        <p className={styles.noResultsHint}>{t('movies.search.noResultsAvailability')}</p>
      ) : null}
    </>
  );
}
