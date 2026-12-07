import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/shared/i18n';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import PopcornGame from './PopcornGame';
import { startPopcornLoop, type PopcornResult } from './popcornLoop';

vi.mock('./popcornLoop', () => ({ startPopcornLoop: vi.fn() }));

const press = vi.fn();
const release = vi.fn();
const stop = vi.fn();

beforeEach(() => {
  vi.mocked(startPopcornLoop).mockReturnValue({
    state: {} as ReturnType<typeof startPopcornLoop>['state'],
    press,
    release,
    stop,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function renderGame() {
  return render(
    <LocaleProvider>
      <PopcornGame />
    </LocaleProvider>
  );
}

function gameButton() {
  return screen.getByRole('button', { name: 'Jeu Pop-corn' });
}

function lastLoopOptions() {
  return vi.mocked(startPopcornLoop).mock.calls.at(-1)![0];
}

describe('PopcornGame', () => {
  it('offers the touch controls on a screen without a mouse', () => {
    renderGame();
    expect(gameButton()).toHaveAttribute('data-autofocus');
    expect(gameButton()).toHaveAccessibleDescription(
      'Touchez pour sauter, maintenez pour sauter plus haut.'
    );
    expect(lastLoopOptions().labels).toEqual({
      best: 'Record',
      start: 'Touchez pour commencer',
      over: 'Fin de la séance',
      newBest: 'Nouveau record',
      replay: 'Touchez pour rejouer',
    });
  });

  it('offers the keyboard controls on a screen with a mouse', () => {
    stubHoverCapability();
    renderGame();
    expect(gameButton()).toHaveAccessibleDescription(
      'Espace pour sauter, maintenez pour sauter plus haut.'
    );
    expect(lastLoopOptions().labels).toMatchObject({
      start: 'Espace pour commencer',
      replay: 'Espace pour rejouer',
    });
  });

  it('jumps with Space, the up arrow or Enter and lets go on key up', () => {
    renderGame();
    for (const key of [' ', 'ArrowUp', 'Enter']) {
      expect(fireEvent.keyDown(gameButton(), { key })).toBe(false);
      expect(fireEvent.keyUp(gameButton(), { key })).toBe(false);
    }
    expect(press).toHaveBeenCalledTimes(3);
    expect(release).toHaveBeenCalledTimes(3);
  });

  it('ignores a held key repeating and keys that are not controls', () => {
    renderGame();
    fireEvent.keyDown(gameButton(), { key: ' ', repeat: true });
    expect(fireEvent.keyDown(gameButton(), { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyUp(gameButton(), { key: 'Tab' })).toBe(true);
    expect(press).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it('jumps on a touch and lets go when the finger lifts or leaves', () => {
    renderGame();
    fireEvent.pointerDown(gameButton());
    expect(press).toHaveBeenCalledTimes(1);
    expect(gameButton()).toHaveFocus();
    fireEvent.pointerUp(gameButton());
    fireEvent.pointerCancel(gameButton());
    fireEvent.pointerLeave(gameButton());
    expect(release).toHaveBeenCalledTimes(3);
  });

  it('announces the score at the end of a run', () => {
    renderGame();
    const report = (result: PopcornResult) => act(() => lastLoopOptions().onOver(result));
    report({ score: 42, newBest: false });
    expect(screen.getByRole('status')).toHaveTextContent('Fin de la séance, 42 points.');
    report({ score: 120, newBest: true });
    expect(screen.getByRole('status')).toHaveTextContent('Nouveau record, 120 points.');
  });

  it('stops the game when it closes', () => {
    const { unmount } = renderGame();
    unmount();
    expect(stop).toHaveBeenCalled();
  });
});
