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
  function bucketShift(time: number) {
    const { context, calls } = recordingContext();
    drawPopcornRunner(context, { palette, skin, ground: 'ground' }, time);
    return { calls, shift: calls.find((call) => call.name === 'translate')?.args[0] };
  }

  it('keeps the bucket at the same place while it runs', () => {
    expect(bucketShift(0.3).shift).toBe(bucketShift(1.7).shift);
  });

  it('scrolls the floor under the bucket', () => {
    const dashes = (time: number) =>
      bucketShift(time)
        .calls.filter((call) => call.name === 'fillRect')
        .map((call) => call.args[0]);
    expect(dashes(0.1)).not.toEqual(dashes(0.15));
  });

  it('clears the previous frame first', () => {
    expect(bucketShift(0).calls[0]).toEqual({
      name: 'clearRect',
      args: [0, 0, POPCORN_RUNNER.width, POPCORN_RUNNER.height],
    });
  });
});
