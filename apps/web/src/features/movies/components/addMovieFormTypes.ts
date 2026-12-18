import type { ReactNode } from 'react';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useMovieSearchFilters } from '@/features/movies/hooks/useMovieSearchFilters';
import type { LockedSearchFilters } from '@/features/movies/utils/lockedSearchFilters';

export type MovieSearchItemAside = { status?: ReactNode; action?: ReactNode };

export type SearchFiltersState = ReturnType<typeof useMovieSearchFilters>;

export type MovieSuggestionGroup = {
  title: string;
  items: MovieSearchItem[];
  action?: ReactNode;
  hideTitle?: boolean;
};

export type SuggestionsBrowsing = {
  header?: ReactNode;
  panel?: { idBase: string; tabKey: string };
  empty?: ReactNode;
  onChange?: (browsing: boolean) => void;
};

export interface AddMovieFormProps {
  slug?: string;
  onAddItem: (item: MovieSearchItem) => Promise<void>;
  onAdded: (item: MovieSearchItem) => void;
  disabled?: boolean;
  addDisabled?: boolean;
  onAddError?: (message: string | null) => void;
  isItemAlreadyAdded?: (item: MovieSearchItem) => boolean;
  alreadyAddedLabel?: string;
  alreadyAddedHint?: string;
  addErrorLabel?: string;
  addLabel?: string;
  addAriaLabel?: (title: string) => string;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  searchWrapClassName?: string;
  showWatchProviders?: boolean;
  includeSeries?: boolean;
  quickFilters?: boolean;
  historyChips?: boolean;
  flatResults?: boolean;
  hideAttribution?: boolean;
  suggestions?: ReadonlyArray<MovieSuggestionGroup>;
  filters?: SearchFiltersState;
  browsing?: SuggestionsBrowsing;
  renderItemAside?: (item: MovieSearchItem) => MovieSearchItemAside | undefined;
  onOpenItem?: (item: MovieSearchItem, trigger: HTMLElement) => void;
  onItemsShown?: (items: readonly MovieSearchItem[]) => void;
  lockedFilters?: LockedSearchFilters;
}
