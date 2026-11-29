import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Film } from 'lucide-react';
import type { PaletteCommand } from './paletteCommand';
import { readPageCommands, usePageCommands } from './pageCommands';

const propose: PaletteCommand = { id: 'propose', label: 'Proposer un film', icon: Film };
const invite: PaletteCommand = { id: 'invite', label: 'Inviter des amis', icon: Film };

describe('page commands', () => {
  it('offers the commands of the page shown, and its latest ones', () => {
    const { rerender, unmount } = renderHook(
      ({ commands }) => usePageCommands('Dans cette soirée', commands),
      { initialProps: { commands: [propose] } }
    );
    expect(readPageCommands()).toEqual({ label: 'Dans cette soirée', commands: [propose] });

    rerender({ commands: [propose, invite] });
    expect(readPageCommands()?.commands).toEqual([propose, invite]);

    unmount();
    expect(readPageCommands()).toBeNull();
  });

  it('keeps the same commands while only their actions change, and runs the latest action', () => {
    const before = vi.fn();
    const after = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ run }) => usePageCommands('Dans cette soirée', [{ ...propose, run }]),
      { initialProps: { run: before } }
    );
    const shownFirst = readPageCommands();

    rerender({ run: after });
    void readPageCommands()?.commands[0]?.run?.();

    expect(readPageCommands()).toBe(shownFirst);
    expect(after).toHaveBeenCalledOnce();
    expect(before).not.toHaveBeenCalled();
    unmount();
  });

  it('offers nothing for a page without any command', () => {
    const { unmount } = renderHook(() => usePageCommands('Dans cette soirée', []));

    expect(readPageCommands()).toBeNull();
    unmount();
  });
});
