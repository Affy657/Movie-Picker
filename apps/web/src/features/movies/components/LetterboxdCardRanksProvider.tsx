import type { ReactNode } from 'react';
import {
  LetterboxdCardRanksContext,
  useLetterboxdCardRanksSource,
} from '@/features/movies/hooks/useLetterboxdTop';

export default function LetterboxdCardRanksProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const ranks = useLetterboxdCardRanksSource();
  return (
    <LetterboxdCardRanksContext.Provider value={ranks}>
      {children}
    </LetterboxdCardRanksContext.Provider>
  );
}
