import { useEffect, useRef } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { startLetterboxdSync } from '@/features/letterboxd/api/letterboxdApi';
import { useLetterboxdImportWatch } from '@/features/letterboxd/hooks/useLetterboxdImportWatch';
import { useFollowLetterboxdImport } from '@/features/letterboxd/hooks/useLetterboxdImports';

export function useLetterboxdAutoSync(): void {
  const { user } = useAuth();
  const follow = useFollowLetterboxdImport();
  const decidedForUserIdRef = useRef<string | null>(null);
  const userId = user?.userId ?? null;
  const letterboxdUsername = user?.letterboxdUsername ?? null;
  useLetterboxdImportWatch();

  useEffect(() => {
    if (userId === null) {
      decidedForUserIdRef.current = null;
      return;
    }
    if (decidedForUserIdRef.current === userId) return;
    decidedForUserIdRef.current = userId;
    if (!letterboxdUsername) return;

    void startLetterboxdSync(true)
      .then((started) => (started.import ? follow(started.import) : undefined))
      .catch(() => undefined);
  }, [follow, userId, letterboxdUsername]);
}
