import { describe, expect, it } from 'vitest';
import { drawPopcornRunner, POPCORN_RUNNER, popcornRunnerPose } from './drawPopcornRunner';
import {
  POPCORN_PAINT_TOKENS,
  POPCORN_PALETTE_TOKENS,
  type PopcornPalette,
  type PopcornSkinPalette,
} from './popcornPalette';

type Call = { name: string; args: unknown[] };

function recordingContext() {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = { globalAlpha: 1 };
  const context = new Proxy(target, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return (...args: unknown[]) => {
        calls.push({ name: key, args });
      };
    },
    set(store, key: string, value) {
      store[key] = value;
      return true;
    },
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

const palette = {
  ...Object.fromEntries(Object.keys(POPCORN_PALETTE_TOKENS).map((key) => [key, key])),
  paint: Object.fromEntries(Object.keys(POPCORN_PAINT_TOKENS).map((key) => [key, key])),
} as unknown as PopcornPalette;

const skin = new Proxy(
  { glasses: false },
  { get: (store, key) => (key in store ? store[key as 'glasses'] : String(key)) }
) as unknown as PopcornSkinPalette;

describe('popcornRunnerPose', () => {
  it('stays on the ground most of the time', () => {
    expect(popcornRunnerPose(1).y).toBe(0);
    expect(popcornRunnerPose(1).squash).toBe(0);
  });

  it('hops in place now and then without leaving the button', () => {
    const lowest = Math.min(
      ...Array.from({ length: 300 }, (_, step) => popcornRunnerPose(step / 100).y)
    );
    expect(lowest).toBeLessThan(-4);
    expect(lowest).toBeGreaterThanOrEqual(-POPCORN_RUNNER.hop);
  });

  it('squashes a little right after landing', () => {
    const squashes = Array.from({ length: 300 }, (_, step) => popcornRunnerPose(step / 100).squash);
    expect(Math.max(...squashes)).toBeGreaterThan(0);
  });
});

describe('drawPopcornRunner', () => {
  function frame(time: number) {
    const { context, calls } = recordingContext();
    drawPopcornRunner(context, { palette, skin }, time);
    return calls;
  }

  it('keeps the bucket at the same place while it runs', () => {
    const placement = (time: number) =>
      frame(time)
        .filter((call) => call.name === 'translate' || call.name === 'scale')
        .slice(0, 2);
    expect(placement(0.3)).toEqual(placement(1.7));
  });

  it('draws the bucket much smaller than in the game', () => {
    const scale = frame(1).find((call) => call.name === 'scale');
    expect(scale?.args).toEqual([POPCORN_RUNNER.scale, POPCORN_RUNNER.scale]);
    expect(POPCORN_RUNNER.scale).toBeLessThanOrEqual(0.5);
  });

  it('lets the footer line be the only floor', () => {
    const calls = frame(0.1);
    const beforeBucket = calls.slice(
      0,
      calls.findIndex((call) => call.name === 'save')
    );
    expect(beforeBucket.map((call) => call.name)).toEqual(['clearRect']);
  });

  it('clears the previous frame first', () => {
    expect(frame(0)[0]).toEqual({
      name: 'clearRect',
      args: [0, 0, POPCORN_RUNNER.width, POPCORN_RUNNER.height],
    });
  });
});
