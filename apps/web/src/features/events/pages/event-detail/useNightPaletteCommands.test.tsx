import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { LocaleProvider } from '@/shared/i18n';
import { readPageCommands } from '@/shared/commands/pageCommands';
import { forgetRecentPages, readRecentPages } from '@/shared/commands/recentPages';
import { useNightPaletteCommands, type NightPaletteInput } from './useNightPaletteCommands';

const copyTextToClipboard = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());
vi.mock('@/shared/utils/copyTextToClipboard', () => ({ copyTextToClipboard }));

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <LocaleProvider>{children}</LocaleProvider>;
}

function openNight(overrides: Partial<NightPaletteInput> = {}): NightPaletteInput {
  return {
    slug: 'soiree-horreur',
    title: 'Soirée horreur',
    finished: false,
    offline: false,
    canAddMovie: true,
    canConfigure: false,
    wheel: {
      canSpin: false,
      spinDisabled: false,
      loading: false,
      hasWinner: false,
      launch: vi.fn(),
    },
    unratedWinner: null,
    canShareRecap: false,
    onPropose: vi.fn(),
    onInvite: vi.fn(),
    onOpenSettings: vi.fn(),
    onShareRecap: vi.fn(),
    ...overrides,
  };
}

function labels(): string[] {
  return readPageCommands()?.commands.map((command) => command.label) ?? [];
}

function commandLabelled(label: string) {
  const command = readPageCommands()?.commands.find((item) => item.label === label);
  if (!command) throw new Error(`no command ${label}`);
  return command;
}

describe('useNightPaletteCommands', () => {
  afterEach(() => {
    forgetRecentPages();
    copyTextToClipboard.mockReset();
  });

  it('offers a participant to propose, invite and copy the link, under the night label', () => {
    renderHook(() => useNightPaletteCommands(openNight()), { wrapper });

    expect(readPageCommands()?.label).toBe('Dans cette soirée');
    expect(labels()).toEqual([
      'Proposer un film',
      'Inviter des amis',
      'Copier le lien de la soirée',
    ]);
  });

  it('runs what the page does for each command', () => {
    const night = openNight();
    renderHook(() => useNightPaletteCommands(night), { wrapper });

    void commandLabelled('Proposer un film').run?.();
    void commandLabelled('Inviter des amis').run?.();

    expect(night.onPropose).toHaveBeenCalledOnce();
    expect(night.onInvite).toHaveBeenCalledOnce();
  });

  it('gives the host the wheel and the settings', () => {
    const night = openNight({
      canConfigure: true,
      wheel: {
        canSpin: true,
        spinDisabled: false,
        loading: false,
        hasWinner: false,
        launch: vi.fn(),
      },
    });
    renderHook(() => useNightPaletteCommands(night), { wrapper });

    expect(labels()).toEqual([
      'Proposer un film',
      'Inviter des amis',
      'Copier le lien de la soirée',
      'Lancer la roue',
      'Réglages de la soirée',
    ]);
    void commandLabelled('Lancer la roue').run?.();
    void commandLabelled('Réglages de la soirée').run?.();
    expect(night.wheel.launch).toHaveBeenCalledOnce();
    expect(night.onOpenSettings).toHaveBeenCalledOnce();
  });

  it('draws one more film once a winner is out', () => {
    renderHook(
      () =>
        useNightPaletteCommands(
          openNight({
            wheel: {
              canSpin: true,
              spinDisabled: false,
              loading: false,
              hasWinner: true,
              launch: vi.fn(),
            },
          })
        ),
      { wrapper }
    );

    expect(labels()).toContain('Tirer un film de plus');
  });

  it('hides what cannot be done right now', () => {
    renderHook(
      () =>
        useNightPaletteCommands(
          openNight({
            canAddMovie: false,
            wheel: {
              canSpin: true,
              spinDisabled: true,
              loading: false,
              hasWinner: false,
              launch: vi.fn(),
            },
          })
        ),
      { wrapper }
    );

    expect(labels()).toEqual(['Inviter des amis', 'Copier le lien de la soirée']);
  });

  it('offers nothing but the link while offline', () => {
    renderHook(
      () =>
        useNightPaletteCommands(
          openNight({
            offline: true,
            canAddMovie: false,
            canConfigure: false,
          })
        ),
      { wrapper }
    );

    expect(labels()).toEqual(['Copier le lien de la soirée']);
  });

  it('offers to rate the film and share the recap once the night is over', () => {
    const night = openNight({
      finished: true,
      canAddMovie: false,
      unratedWinner: { id: 'm1', title: 'Hérédité' },
      canShareRecap: true,
    });
    renderHook(() => useNightPaletteCommands(night), { wrapper });

    expect(labels()).toEqual(['Noter Hérédité', 'Partager le récap']);
    expect(commandLabelled('Noter Hérédité').to).toBe('/e/soiree-horreur?rate=m1');
    void commandLabelled('Partager le récap').run?.();
    expect(night.onShareRecap).toHaveBeenCalledOnce();
  });

  it('says the link is copied, or that it could not be', async () => {
    renderHook(() => useNightPaletteCommands(openNight()), { wrapper });
    const copy = commandLabelled('Copier le lien de la soirée');

    copyTextToClipboard.mockResolvedValueOnce(true);
    await expect(copy.run?.()).resolves.toEqual({
      title: 'Lien copié',
      description: 'Collez-le pour inviter vos amis à la soirée.',
    });
    expect(copyTextToClipboard).toHaveBeenCalledWith(expect.stringMatching(/\/e\/soiree-horreur$/));

    copyTextToClipboard.mockResolvedValueOnce(false);
    await expect(copy.run?.()).resolves.toEqual({
      title: 'Lien non copié',
      description: 'Le navigateur a refusé la copie. Ouvrez Inviter des amis pour copier le lien.',
    });
  });

  it('remembers the night among the pages opened recently', () => {
    renderHook(() => useNightPaletteCommands(openNight()), { wrapper });

    expect(readRecentPages()).toEqual([
      { to: '/e/soiree-horreur', label: 'Soirée horreur', kind: 'night' },
    ]);
  });
});
