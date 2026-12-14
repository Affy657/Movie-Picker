import { useCallback, useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import clsx from 'clsx';
import { SEARCH_MIN_CHARS } from '@/features/movies/hooks/useMovieSearch';
import { HISTORY_ITEM_SELECTOR } from './SearchHistoryDropdown';
import styles from './AddMovieForm.module.css';
import type { SuggestionsBrowsing } from './addMovieFormTypes';

type ViewInput = {
  trimmed: string;
  searching: boolean;
  searchAllowed: boolean;
  resultsCount: number;
  displayedCount: number;
  hasError: boolean;
  answeredEmpty: boolean;
  availabilityFilter: string | undefined;
  historyChips: boolean;
  historyCount: number;
  suggestionsCount: number;
};

export function viewFlags(input: ViewInput) {
  const settled = !input.searching;
  const showNoResults =
    settled &&
    input.searchAllowed &&
    input.resultsCount === 0 &&
    !input.hasError &&
    input.answeredEmpty;
  const empty = input.trimmed.length === 0;
  return {
    showMinCharsHint: !empty && input.trimmed.length < SEARCH_MIN_CHARS,
    showNoResults,
    showAvailabilityEmpty:
      settled &&
      input.resultsCount > 0 &&
      input.displayedCount === 0 &&
      input.availabilityFilter != null,
    showResults: input.displayedCount > 0,
    showHistoryChips: input.historyChips && empty && input.historyCount > 0,
    showSuggestions: input.suggestionsCount > 0 && (empty || showNoResults),
  };
}

type KeyHandlers = {
  search: () => void;
  showHistory: boolean;
  dismissHistory: () => void;
  historyAvailable: boolean;
  focusHistoryItem: (position: 'first' | 'last') => void;
};

export function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>, h: KeyHandlers) {
  if (e.key === 'Enter') {
    e.preventDefault();
    h.search();
    return;
  }
  if (e.key === 'Escape' && h.showHistory) {
    e.preventDefault();
    e.stopPropagation();
    h.dismissHistory();
    return;
  }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && h.historyAvailable) {
    e.preventDefault();
    h.focusHistoryItem(e.key === 'ArrowDown' ? 'first' : 'last');
  }
}

export function focusAfterAddition({
  input,
  rowTitle,
  stayInPlace,
}: Readonly<{
  input: HTMLInputElement | null;
  rowTitle: HTMLElement | null | undefined;
  stayInPlace: boolean;
}>) {
  if (!stayInPlace) {
    input?.focus();
    return;
  }
  (rowTitle ?? input)?.focus({ preventScroll: true });
}

export function useSuggestionsBrowsing(
  browsing: SuggestionsBrowsing | undefined,
  active: boolean
): SuggestionsBrowsing | undefined {
  const onChange = browsing?.onChange;
  useEffect(() => onChange?.(active), [onChange, active]);
  return active ? browsing : undefined;
}

export function useHistoryFocus(
  containerRef: RefObject<HTMLDivElement | null>,
  showHistory: boolean,
  setHistoryDismissed: (dismissed: boolean) => void
) {
  const pendingRef = useRef<'first' | 'last' | null>(null);

  const focusEntry = useCallback(
    (position: 'first' | 'last') => {
      const items = containerRef.current?.querySelectorAll<HTMLElement>(HISTORY_ITEM_SELECTOR);
      if (!items?.length) return;
      items[position === 'first' ? 0 : items.length - 1]?.focus();
    },
    [containerRef]
  );

  useEffect(() => {
    const position = pendingRef.current;
    if (!position || !showHistory) return;
    pendingRef.current = null;
    focusEntry(position);
  });

  return (position: 'first' | 'last') => {
    if (showHistory) {
      focusEntry(position);
      return;
    }
    pendingRef.current = position;
    setHistoryDismissed(false);
  };
}

export function useFocusLeave(
  containerRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  onLeave: () => void
) {
  useEffect(() => {
    const el = containerRef.current;
    if (!enabled || !el) return;
    const onFocusOut = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) onLeave();
    };
    el.addEventListener('focusout', onFocusOut);
    return () => el.removeEventListener('focusout', onFocusOut);
  }, [containerRef, enabled, onLeave]);
}

export function formClasses(flat: boolean, quick: boolean) {
  return {
    root: clsx(styles.root, flat && styles.rootFlat),
    inputWrap: clsx(styles.inputWrap, quick && styles.inputWrapWide),
    input: clsx('input', quick && styles.inputLarge),
  };
}
