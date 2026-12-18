import { createContext, useContext } from 'react';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import type { TitleSummary } from '@/shared/types/movie';
import type { HomeFilters } from './homeFilters';

export interface HomeFeedActions {
  library: MovieLibraryActions;
  openDetails: (item: TitleSummary) => void;
  filters: HomeFilters;
  changeFilters: (filters: HomeFilters) => void;
}

export const HomeFeedContext = createContext<HomeFeedActions | null>(null);

export function useHomeFeedActions(): HomeFeedActions {
  const actions = useContext(HomeFeedContext);
  if (!actions) throw new Error('useHomeFeedActions needs a HomeFeedContext provider');
  return actions;
}
