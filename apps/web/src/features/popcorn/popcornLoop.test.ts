import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POPCORN_BEST_KEY } from './popcornBest';
import { POPCORN_PLAYER } from './popcornRun';
import { POPCORN_RESTART_DELAY_MS, startPopcornLoop } from './popcornLoop';

const labels = {
  best: 'Record',
  start: 'Espace pour commencer',
  over: 'Fin de la séance',
  newBest: 'Nouveau record',
  replay: 'Espace pour rejouer',
};

let frames: FrameRequestCallback[] = [];
let clock = 0;
const cancelAnimationFrameSpy = vi.fn();

function runFrame(advanceMs = 16) {
  clock += advanceMs;
  const pending = frames;
  frames = [];
  for (const callback of pending) callback(clock);
}

function canvasOfSize(width: number, height: number) {
  const canvas = document.createElement('canvas');
  resizeCanvas(canvas, width, height);
  return canvas;
}

function resizeCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: height });
}

function silentContext() {
  const gradient = { addColorStop: () => undefined };
  return new Proxy(
    {},
    {
      get: (_, key) => (key === 'createLinearGradient' ? () => gradient : () => undefined),
      set: () => true,
    }
  ) as CanvasRenderingContext2D;
}

beforeEach(() => {
  frames = [];
  clock = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrameSpy);
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(silentContext());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cancelAnimationFrameSpy.mockReset();
  localStorage.clear();
});

function startLoop(onOver = vi.fn()) {
  const canvas = canvasOfSize(560, 230);
  const loop = startPopcornLoop({ canvas, labels, onOver, random: () => 0.5, now: () => clock });
  return { canvas, loop, onOver };
}

function crash(loop: ReturnType<typeof startPopcornLoop>) {
  loop.state.obstacles.push({
    kind: 'clap',
    x: POPCORN_PLAYER.x + 4,
    width: 36,
    height: 30,
    lift: 0,
  });
  runFrame();
}

describe('startPopcornLoop', () => {
  it('sizes the canvas for the screen density', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const { canvas } = startLoop();
    runFrame();
    expect(canvas.width).toBe(1120);
    expect(canvas.height).toBe(460);
  });

  it('measures the screen on the first frame, once the window is open', () => {
    const { canvas, loop } = startLoop();
    resizeCanvas(canvas, 360, 240);
    loop.press();
    runFrame();
    expect(loop.state.phase).toBe('play');
    expect(canvas.width).toBe(360);
    expect(loop.state.width).toBe(360);
    expect(loop.state.height).toBe(240);
  });

  it('keeps the game waiting until the first press', () => {
    const { loop } = startLoop();
    runFrame();
    runFrame();
    expect(loop.state.phase).toBe('ready');
    loop.press();
    runFrame();
    runFrame();
    expect(loop.state.phase).toBe('play');
    expect(loop.state.distance).toBeGreaterThan(0);
  });

  it('jumps while the press is held and lets go on release', () => {
    const { loop } = startLoop();
    loop.press();
    loop.press();
    runFrame();
    expect(loop.state.vy).toBeLessThan(0);
    loop.release();
    expect(loop.state.holding).toBe(false);
  });

  it('saves a new record and reports it when the run ends', () => {
    const { loop, onOver } = startLoop();
    loop.press();
    runFrame();
    loop.state.distance = 1200;
    crash(loop);
    expect(onOver).toHaveBeenCalledWith({ score: 100, newBest: true });
    expect(localStorage.getItem(POPCORN_BEST_KEY)).toBe('100');
  });

  it('reports a run that does not beat the record', () => {
    localStorage.setItem(POPCORN_BEST_KEY, '5000');
    const { loop, onOver } = startLoop();
    loop.press();
    runFrame();
    crash(loop);
    expect(onOver).toHaveBeenCalledWith({ score: expect.any(Number), newBest: false });
    expect(localStorage.getItem(POPCORN_BEST_KEY)).toBe('5000');
  });

  it('waits a moment after a crash before a press starts a new run', () => {
    const { loop } = startLoop();
    loop.press();
    runFrame();
    crash(loop);
    loop.press();
    expect(loop.state.phase).toBe('over');
    clock += POPCORN_RESTART_DELAY_MS + 1;
    loop.press();
    expect(loop.state.phase).toBe('play');
    expect(loop.state.score).toBe(0);
  });

  it('stops drawing once stopped', () => {
    const { loop } = startLoop();
    runFrame();
    loop.stop();
    expect(cancelAnimationFrameSpy).toHaveBeenCalled();
  });

  it('does nothing when the canvas cannot draw', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { loop } = startLoop();
    loop.press();
    expect(frames).toHaveLength(0);
    expect(() => loop.stop()).not.toThrow();
  });
});
