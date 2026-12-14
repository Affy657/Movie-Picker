import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from '@/shared/utils/safeStorage';

const CONSENT_STORAGE_KEY = 'moviepicker-consent';

type ConsentPrefs = {
  decided: boolean;
  analytics: boolean;
};

type ConsentContextValue = {
  decided: boolean;
  analytics: boolean;
  acceptAll: () => void;
  rejectAll: () => void;
  savePreferences: (prefs: Pick<ConsentPrefs, 'analytics'>) => void;
  reset: () => void;
};

const ConsentContext = createContext<ConsentContextValue | null>(null);

function readStored(): ConsentPrefs {
  if (globalThis.window === undefined) return { decided: false, analytics: false };
  const raw = safeLocalStorageGet(CONSENT_STORAGE_KEY);
  if (!raw) return { decided: false, analytics: false };
  try {
    const parsed = JSON.parse(raw) as unknown;
    const p = parsed as Record<string, unknown>;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof p.decided === 'boolean' &&
      typeof p.analytics === 'boolean'
    ) {
      return { decided: p.decided, analytics: p.analytics };
    }
  } catch {}
  return { decided: false, analytics: false };
}

function persist(prefs: ConsentPrefs): void {
  safeLocalStorageSet(CONSENT_STORAGE_KEY, JSON.stringify(prefs));
}

export function ConsentProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [prefs, setPrefs] = useState<ConsentPrefs>(() => readStored());

  useEffect(() => {
    const followOtherTabs = (event: StorageEvent): void => {
      if (event.storageArea !== localStorage) return;
      if (event.key !== null && event.key !== CONSENT_STORAGE_KEY) return;
      setPrefs(readStored());
    };
    window.addEventListener('storage', followOtherTabs);
    return () => window.removeEventListener('storage', followOtherTabs);
  }, []);

  const acceptAll = useCallback(() => {
    const next = { decided: true, analytics: true };
    setPrefs(next);
    persist(next);
  }, []);

  const rejectAll = useCallback(() => {
    const next = { decided: true, analytics: false };
    setPrefs(next);
    persist(next);
  }, []);

  const savePreferences = useCallback(({ analytics }: Pick<ConsentPrefs, 'analytics'>) => {
    const next = { decided: true, analytics };
    setPrefs(next);
    persist(next);
  }, []);

  const reset = useCallback(() => {
    const next = { decided: false, analytics: false };
    setPrefs(next);
    safeLocalStorageRemove(CONSENT_STORAGE_KEY);
  }, []);

  const value = useMemo<ConsentContextValue>(
    () => ({
      decided: prefs.decided,
      analytics: prefs.analytics,
      acceptAll,
      rejectAll,
      savePreferences,
      reset,
    }),
    [prefs.decided, prefs.analytics, acceptAll, rejectAll, savePreferences, reset]
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext);
  if (!ctx) throw new Error('useConsent must be used within ConsentProvider');
  return ctx;
}
