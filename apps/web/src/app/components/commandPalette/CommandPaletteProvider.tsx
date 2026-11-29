import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import Notice from '@/shared/components/Notice';
import type { PaletteCommand, PaletteNotice } from '@/shared/commands/paletteCommand';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { useIdlePrefetch } from '@/shared/hooks/useIdlePrefetch';
import { useTranslation } from '@/shared/i18n';
import { CommandPaletteContext } from './commandPaletteContext';
import { useGlobalShortcuts } from './useGlobalShortcuts';

const loadCommandPalette = () => import('./CommandPalette');
const loadShortcutsDialog = () => import('./KeyboardShortcutsDialog');
const CommandPalette = lazy(loadCommandPalette);
const KeyboardShortcutsDialog = lazy(loadShortcutsDialog);
const PALETTE_CHUNKS = [loadCommandPalette];
const NOTICE_DURATION_MS = 6000;

export default function CommandPaletteProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { track } = useAnalytics();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notice, setNotice] = useState<PaletteNotice | null>(null);
  useIdlePrefetch(PALETTE_CHUNKS);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openHelp = useCallback(() => {
    setPaletteOpen(false);
    setHelpOpen(true);
  }, []);

  useGlobalShortcuts({
    paletteOpen,
    onTogglePalette: () => setPaletteOpen((open) => !open),
    onOpenHelp: openHelp,
  });

  useEffect(() => {
    setPaletteOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!notice) return;
    const timer = globalThis.setTimeout(() => setNotice(null), NOTICE_DURATION_MS);
    return () => globalThis.clearTimeout(timer);
  }, [notice]);

  const run = (command: PaletteCommand) => {
    setPaletteOpen(false);
    track('command_palette_used', { command: command.id });
    const failed = () =>
      setNotice({
        title: t('commandPalette.commands.failed'),
        description: t('commandPalette.commands.failedDetail'),
      });
    try {
      void Promise.resolve(command.run?.()).then((reported) => {
        if (reported) setNotice(reported);
      }, failed);
    } catch {
      failed();
    }
  };

  const follow = (command: PaletteCommand) => {
    setPaletteOpen(false);
    track('command_palette_used', { command: command.id });
  };

  return (
    <CommandPaletteContext.Provider value={openPalette}>
      {children}
      {paletteOpen ? (
        <Suspense fallback={null}>
          <CommandPalette
            onClose={closePalette}
            onOpenHelp={openHelp}
            onRun={run}
            onFollow={follow}
          />
        </Suspense>
      ) : null}
      {helpOpen ? (
        <Suspense fallback={null}>
          <KeyboardShortcutsDialog onClose={() => setHelpOpen(false)} />
        </Suspense>
      ) : null}
      {notice ? (
        <Notice
          placement="bottom"
          title={notice.title}
          description={notice.description}
          onClose={() => setNotice(null)}
        />
      ) : null}
    </CommandPaletteContext.Provider>
  );
}
