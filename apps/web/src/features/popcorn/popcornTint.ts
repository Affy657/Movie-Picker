import type { Ctx } from './drawPopcornShapes';
import { popcornVividTint } from './popcornColor';

export type PopcornTint = { color: string; strength: number };

export type PopcornTints = {
  measure: (
    key: string,
    width: number,
    height: number,
    samples: () => ReadonlyArray<(ctx: Ctx) => void>
  ) => PopcornTint | null;
  release: () => void;
};

const PROBE_SCALE = 0.25;
const MAX_MOMENTS = 24;
const CHANNELS = 4;

function addPixels(data: Uint8ClampedArray, sum: [number, number, number]): number {
  for (let index = 0; index < data.length; index += CHANNELS) {
    sum[0] += data[index] ?? 0;
    sum[1] += data[index + 1] ?? 0;
    sum[2] += data[index + 2] ?? 0;
  }
  return data.length / CHANNELS;
}

export function createPopcornTints(
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')
): PopcornTints {
  const known = new Map<string, PopcornTint | null>();
  let canvas: HTMLCanvasElement | null = null;

  const read = (width: number, height: number, samples: ReadonlyArray<(ctx: Ctx) => void>) => {
    canvas ??= createCanvas();
    const probeWidth = Math.max(1, Math.ceil(width * PROBE_SCALE));
    const probeHeight = Math.max(1, Math.ceil(height * PROBE_SCALE));
    canvas.width = probeWidth;
    canvas.height = probeHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const sum: [number, number, number] = [0, 0, 0];
    let count = 0;
    for (const paint of samples) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, probeWidth, probeHeight);
      ctx.setTransform(PROBE_SCALE, 0, 0, PROBE_SCALE, 0, 0);
      paint(ctx);
      count += addPixels(ctx.getImageData(0, 0, probeWidth, probeHeight).data, sum);
    }
    if (count === 0) return null;
    return popcornVividTint(sum[0] / count, sum[1] / count, sum[2] / count);
  };

  return {
    measure(key, width, height, samples) {
      const cached = known.get(key);
      if (cached !== undefined) return cached;
      if (known.size >= MAX_MOMENTS) {
        const oldest = known.keys().next().value;
        if (oldest !== undefined) known.delete(oldest);
      }
      const tint = read(width, height, samples());
      known.set(key, tint);
      return tint;
    },
    release() {
      known.clear();
      if (!canvas) return;
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
