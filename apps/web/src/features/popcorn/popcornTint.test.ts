import { describe, expect, it, vi } from 'vitest';
import { popcornRgb } from './popcornColor';
import { createPopcornTints } from './popcornTint';

function probe(pixel: [number, number, number]) {
  const context = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let index = 0; index < data.length; index += 4) data.set([...pixel, 255], index);
      return { data };
    }),
  };
  const canvas = { width: 0, height: 0, getContext: vi.fn(() => context) };
  return { canvas, context, create: vi.fn(() => canvas as unknown as HTMLCanvasElement) };
}

describe('popcorn screen tints', () => {
  it('lights the hall with the hue of what the screen shows', () => {
    const { create } = probe([150, 30, 20]);
    const tints = createPopcornTints(create);
    const tint = tints.measure('feature:horror', 384, 86, () => [() => undefined]);
    const [r, g, b] = popcornRgb(tint?.color ?? '');
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
  });

  it('paints every sample on a small copy of the screen', () => {
    const { create, canvas, context } = probe([10, 10, 10]);
    const samples = [vi.fn(), vi.fn(), vi.fn()];
    createPopcornTints(create).measure('credits', 384, 86, () => samples);
    for (const sample of samples) expect(sample).toHaveBeenCalledWith(context);
    expect(context.getImageData).toHaveBeenCalledTimes(samples.length);
    expect(context.clearRect).toHaveBeenCalledTimes(samples.length);
    expect(canvas.width).toBeLessThan(384);
    expect(canvas.height).toBeLessThan(86);
  });

  it('measures a moment once', () => {
    const { create, context } = probe([10, 10, 10]);
    const tints = createPopcornTints(create);
    const sample = vi.fn();
    tints.measure('finale', 384, 86, () => [sample]);
    tints.measure('finale', 384, 86, () => [sample]);
    expect(sample).toHaveBeenCalledTimes(1);
    expect(context.getImageData).toHaveBeenCalledTimes(1);
  });

  it('throws no light where the browser gives no canvas to read', () => {
    const tints = createPopcornTints(
      () => ({ getContext: () => null }) as unknown as HTMLCanvasElement
    );
    expect(tints.measure('credits', 384, 86, () => [() => undefined])).toBeNull();
  });

  it('frees the copy of the screen when the game stops', () => {
    const { create, canvas } = probe([10, 10, 10]);
    const tints = createPopcornTints(create);
    tints.measure('credits', 384, 86, () => [() => undefined]);
    tints.release();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });
});
