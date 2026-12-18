import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { getErrorMessage } from '@/shared/api/apiError';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useSearchHistory } from '@/features/movies/hooks/useSearchHistory';
import { SEARCH_MIN_CHARS, useMovieSearch } from '@/features/movies/hooks/useMovieSearch';
import { useMovieSearchFilters } from '@/features/movies/hooks/useMovieSearchFilters';
import {
  matchesSearchFilters,
  mayBeAvailableAs,
} from '@/features/movies/utils/matchesSearchFilters';
import { withLockedFilters } from '@/features/movies/utils/lockedSearchFilters';
import MovieSearchRow from '@/features/movies/components/MovieSearchRow';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import SearchHistoryDropdown from './SearchHistoryDropdown';
import styles from './AddMovieForm.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';
import type { AddMovieFormProps } from './addMovieFormTypes';
import {
  viewFlags,
  handleSearchKeyDown,
  focusAfterAddition,
  useSuggestionsBrowsing,
  useHistoryFocus,
  useFocusLeave,
  formClasses,
} from './addMovieFormBehavior';
import {
  addActionLabelsFor,
  AddAction,
  FiltersToggle,
  LockedFilterChips,
  FiltersArea,
  HistoryChips,
  ResultsBlock,
  SuggestionsPanel,
  SuggestionsSection,
  SearchMessages,
} from './AddMovieFormSections';

function searchFailureMessage(failure: unknown, t: Translate): string | null {
  return failure ? getErrorMessage(failure, t('movies.search.fallbackError')) : null;
}

function searchStatusLabel(
  search: { searching: boolean; answered: boolean; count: number },
  t: Translate
): string {
  if (search.searching) return t('movies.search.a11ySearching');
  if (!search.answered) return '';
  if (search.count === 0) return t('movies.search.a11yNoResults');
  return pluralizeCount(
    search.count,
    'movies.search.a11yResultsCountOne',
    'movies.search.a11yResultsCount',
    t
  );
}

function itemKey(item: MovieSearchItem): string {
  return `${item.mediaType ?? 'movie'}-${item.id}`;
}

export default function AddMovieForm({
  slug,
  onAddItem,
  onAdded,
  disabled,
  addDisabled = false,
  onAddError,
  isItemAlreadyAdded,
  alreadyAddedLabel,
  alreadyAddedHint,
  addErrorLabel,
  addLabel,
  addAriaLabel,
  searchPlaceholder,
  searchAriaLabel,
  searchWrapClassName,
  showWatchProviders = true,
  includeSeries = false,
  quickFilters = false,
  historyChips = false,
  flatResults = false,
  hideAttribution = false,
  suggestions,
  filters: sharedFilters,
  browsing,
  renderItemAside,
  onOpenItem,
  onItemsShown,
  lockedFilters,
}: Readonly<AddMovieFormProps>) {
  const { t } = useTranslation();
  const { tmdbLanguage } = useLocale();
  const { user } = useAuth();
  const { history, addToHistory, removeFromHistory, clearHistory } = useSearchHistory(user?.userId);
  const minCharsHintId = useId();
  const filtersPanelId = useId();

  const [query, setQuery] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [historyDismissed, setHistoryDismissed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const ownFilters = useMovieSearchFilters(tmdbLanguage, user?.ratingScale);
  const filters = sharedFilters ?? ownFilters;
  const apiFiltersAlone = (filters.hasApiFilters || !!lockedFilters) && !suggestions?.length;
  const searchFilters = useMemo(
    () => withLockedFilters(filters.activeFilters, lockedFilters),
    [filters.activeFilters, lockedFilters]
  );
  const admits = lockedFilters?.admits;

  const trimmedForSearch = useMemo(() => query.trim(), [query]);
  const browse = useSuggestionsBrowsing(browsing, trimmedForSearch.length === 0);

  const immediateSearchRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const filtersPanelRef = useRef<HTMLDivElement | null>(null);
  const filtersToggleRef = useRef<HTMLButtonElement | null>(null);

  const closeFilters = useCallback(() => filters.setFiltersOpen(false), [filters]);
  useClickOutside(filtersPanelRef, closeFilters, filters.filtersOpen, {
    ignoreSelector: '[data-filters-toggle]',
    returnFocusTo: filtersToggleRef,
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const filterChangedRef = filters.filterChangedRef;
  const takeImmediateSearch = useCallback(() => {
    const immediate = immediateSearchRef.current || filterChangedRef.current;
    immediateSearchRef.current = false;
    filterChangedRef.current = false;
    return immediate;
  }, [filterChangedRef]);

  const {
    searchKey,
    results,
    meta: searchMeta,
    searching,
    answered,
    failure,
    emptySearchKey,
    searchNow,
  } = useMovieSearch({
    term: trimmedForSearch,
    filters: searchFilters,
    hasApiFilters: apiFiltersAlone,
    lang: tmdbLanguage,
    eventSlug: slug,
    includeSeries,
    takeImmediate: takeImmediateSearch,
    onSearched: addToHistory,
  });

  useEffect(() => setAddError(null), [searchKey]);

  const error = addError ?? searchFailureMessage(failure, t);

  const searchAllowed = trimmedForSearch.length >= SEARCH_MIN_CHARS || apiFiltersAlone;

  const search = useCallback(() => {
    if (!searchAllowed) return;
    setAddError(null);
    searchNow();
  }, [searchAllowed, searchNow]);

  const selectHistoryItem = useCallback((q: string) => {
    immediateSearchRef.current = true;
    setHistoryDismissed(true);
    setQuery(q);
  }, []);

  const dismissHistory = useCallback(() => setHistoryDismissed(true), []);

  const historyAvailable = !historyChips && !trimmedForSearch && history.length > 0;
  const showHistory = inputFocused && !historyDismissed && historyAvailable;
  const focusHistoryItem = useHistoryFocus(containerRef, showHistory, setHistoryDismissed);

  const displayedResults = useMemo(
    () =>
      results.filter(
        (r) => mayBeAvailableAs(r, filters.availabilityFilter) && (admits?.(r) ?? true)
      ),
    [results, filters.availabilityFilter, admits]
  );
  const a11ySearchStatus = searchStatusLabel(
    { searching, answered, count: displayedResults.length },
    t
  );

  const shownSuggestions = useMemo(
    () =>
      (suggestions ?? [])
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) =>
              matchesSearchFilters(item, filters.activeFilters, filters.availabilityFilter) &&
              (admits?.(item) ?? true)
          ),
        }))
        .filter((group) => group.items.length > 0),
    [suggestions, filters.activeFilters, filters.availabilityFilter, admits]
  );

  useEffect(() => {
    onItemsShown?.([...displayedResults, ...shownSuggestions.flatMap((group) => group.items)]);
  }, [onItemsShown, displayedResults, shownSuggestions]);

  const leaveSearch = useCallback(() => {
    setInputFocused(false);
    setHistoryDismissed(false);
  }, []);
  useFocusLeave(containerRef, !disabled, leaveSearch);

  const reportAddError = (message: string | null) => {
    if (onAddError) onAddError(message);
    else setAddError(message);
  };

  const addMovie = async (item: MovieSearchItem, trigger: HTMLElement) => {
    const row = trigger.closest('li');
    reportAddError(null);
    setAdding(true);
    try {
      await onAddItem(item);
      onAdded(item);
      setHistoryDismissed(true);
      focusAfterAddition({
        input: searchInputRef.current,
        rowTitle: flatResults && onOpenItem ? row?.querySelector('button') : null,
        stayInPlace: flatResults,
      });
    } catch (err) {
      reportAddError(getErrorMessage(err, addErrorLabel ?? t('movies.search.addError')));
    } finally {
      setAdding(false);
    }
  };

  const addActionLabels = addActionLabelsFor(
    { addLabel, addAriaLabel, alreadyAddedLabel, alreadyAddedHint },
    t
  );

  if (disabled) return null;

  const classes = formClasses(flatResults, quickFilters);

  const trimmed = trimmedForSearch;
  const flags = viewFlags({
    trimmed,
    searching,
    searchAllowed,
    resultsCount: results.length,
    displayedCount: displayedResults.length,
    hasError: !!error,
    answeredEmpty: emptySearchKey === searchKey,
    availabilityFilter: filters.availabilityFilter,
    historyChips,
    historyCount: history.length,
    suggestionsCount: (suggestions ?? []).reduce((count, group) => count + group.items.length, 0),
  });

  const renderRow = (item: MovieSearchItem) => {
    const aside = renderItemAside?.(item);
    return (
      <MovieSearchRow
        key={itemKey(item)}
        item={item}
        ratingScale={user?.ratingScale}
        showAvailability={showWatchProviders}
        status={aside?.status}
        action={
          aside?.action ?? (
            <AddAction
              item={item}
              alreadyAdded={isItemAlreadyAdded?.(item) ?? false}
              blocked={adding || addDisabled}
              onAdd={addMovie}
              labels={addActionLabels}
            />
          )
        }
        onOpen={onOpenItem ? (trigger) => onOpenItem(item, trigger) : undefined}
      />
    );
  };

  return (
    <div className={classes.root}>
      <div className={clsx(styles.searchWrap, searchWrapClassName)} ref={containerRef}>
        <div className={styles.searchRow}>
          <div className={classes.inputWrap}>
            <button
              type="button"
              className={styles.searchIconBtn}
              onClick={search}
              disabled={searching || !searchAllowed}
              aria-label={t('movies.search.searchButton')}
            >
              <Search size={ICON_SIZE.md} aria-hidden />
            </button>
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              autoCorrect="off"
              className={classes.input}
              aria-label={searchAriaLabel ?? t('movies.search.inputLabel')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHistoryDismissed(false);
              }}
              onKeyDown={(e) =>
                handleSearchKeyDown(e, {
                  search,
                  showHistory,
                  dismissHistory,
                  historyAvailable,
                  focusHistoryItem,
                })
              }
              onFocus={() => setInputFocused(true)}
              placeholder={searchPlaceholder ?? t('movies.search.placeholder')}
              autoComplete="off"
              aria-busy={searching}
              aria-describedby={flags.showMinCharsHint ? minCharsHintId : undefined}
            />
          </div>
          {quickFilters ? null : (
            <FiltersToggle
              filters={filters}
              panelId={filtersPanelId}
              toggleRef={filtersToggleRef}
            />
          )}
        </div>

        {showHistory && (
          <SearchHistoryDropdown
            history={history}
            inputRef={searchInputRef}
            onSelect={selectHistoryItem}
            onRemove={removeFromHistory}
            onClear={clearHistory}
            onClose={dismissHistory}
          />
        )}
      </div>

      {browse?.header}
      {lockedFilters ? <LockedFilterChips locked={lockedFilters} /> : null}
      <FiltersArea
        quick={quickFilters}
        filters={filters}
        tmdbLanguage={tmdbLanguage}
        panelId={filtersPanelId}
        panelRef={filtersPanelRef}
        ratingScale={user?.ratingScale}
      />

      <SearchMessages
        flags={flags}
        term={trimmed}
        withTip={quickFilters}
        minCharsHintId={minCharsHintId}
        statusLabel={a11ySearchStatus}
        error={error}
      />
      {flags.showHistoryChips ? (
        <HistoryChips history={history} onSelect={selectHistoryItem} />
      ) : null}
      {flags.showResults ? (
        <ResultsBlock
          region={showWatchProviders && !hideAttribution ? searchMeta?.watchProvidersRegion : null}
          flat={flatResults}
          withAttribution={!hideAttribution}
        >
          {displayedResults.map(renderRow)}
        </ResultsBlock>
      ) : null}
      <SuggestionsPanel
        panel={browse?.panel}
        empty={shownSuggestions.length === 0 ? browse?.empty : null}
      >
        {flags.showSuggestions
          ? shownSuggestions.map((group) => (
              <SuggestionsSection
                key={group.title}
                title={group.title}
                action={group.action}
                hideTitle={group.hideTitle}
                flat={flatResults}
              >
                {group.items.map(renderRow)}
              </SuggestionsSection>
            ))
          : null}
      </SuggestionsPanel>
    </div>
  );
}
