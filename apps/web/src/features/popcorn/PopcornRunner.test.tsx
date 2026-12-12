import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import PopcornRunner from './PopcornRunner';
import * as palettes from './popcornPalette';
import { POPCORN_SKIN_KEY } from './popcornSkins';

const { drawRunner } = vi.hoisted(() => ({ drawRunner: vi.fn() }));

vi.mock('./drawPopcornRunner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./drawPopcornRunner')>()),
  drawPopcornRunner: drawRunner,
}));

type Observer = {
  callback: (entries: Partial<IntersectionObserverEntry>[]) => void;
  disconnected: boolean;
};

let observers: Observer[] = [];
let frames: Array<(now: number) => void> = [];

function stubMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: reduced && query.includes('reduced-motion') }))
  );
}

beforeEach(() => {
  observers = [];
  frames = [];
  drawRunner.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    setTransform: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      record: Observer;
      constructor(callback: Observer['callback']) {
        this.record = { callback, disconnected: false };
        observers.push(this.record);
      }
      observe() {}
      disconnect() {
        this.record.disconnected = true;
      }
    }
  );
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) =>
    frames.push(callback)
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  stubMotion(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function showOnScreen(visible: boolean) {
  act(() => observers.at(-1)?.callback([{ isIntersecting: visible }]));
}

function playFrame(now: number) {
  const next = frames.shift();
  act(() => next?.(now));
}

describe('PopcornRunner', () => {
  it('always runs with the classic bucket, whatever pot the player wears', () => {
    localStorage.setItem(POPCORN_SKIN_KEY, 'gold');
    const read = vi.spyOn(palettes, 'readPopcornSkinPalette');
    render(<PopcornRunner />);
    expect(read).toHaveBeenCalledWith('classic', document.documentElement);
    localStorage.removeItem(POPCORN_SKIN_KEY);
  });

  it('draws a still bucket as soon as it mounts', () => {
    render(<PopcornRunner />);
    expect(drawRunner).toHaveBeenCalledOnce();
  });

  it('runs in place while the footer is on screen', () => {
    render(<PopcornRunner />);
    showOnScreen(true);
    playFrame(1000);
    playFrame(1016);
    expect(drawRunner).toHaveBeenCalledTimes(3);
    expect(drawRunner.mock.calls.at(-1)?.[2]).toBeCloseTo(1.016);
  });

  it('stops running once the footer leaves the screen', () => {
    render(<PopcornRunner />);
    showOnScreen(true);
    playFrame(1000);
    showOnScreen(false);
    playFrame(1016);
    expect(drawRunner).toHaveBeenCalledTimes(2);
    expect(frames).toHaveLength(0);
  });

  it('stays still when the reader asks for less motion', () => {
    stubMotion(true);
    render(<PopcornRunner />);
    expect(observers).toHaveLength(0);
    expect(drawRunner).toHaveBeenCalledOnce();
  });

  it('lets go of the observer when it unmounts', () => {
    const { unmount } = render(<PopcornRunner />);
    unmount();
    expect(observers[0]?.disconnected).toBe(true);
  });
});
