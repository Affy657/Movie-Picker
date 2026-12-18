import { describe, expect, it } from 'vitest';
import { hallCrowdBox, paintHallCrowd } from './drawPopcornAudience';
import { readPopcornPalette } from './popcornPalette';
import { POPCORN_ROOMS } from './popcornRun';

type Point = [number, number];

function tracingContext() {
  const points: Point[] = [];
  let shift: Point = [0, 0];
  const at = (x: number, y: number) => points.push([x + shift[0], y + shift[1]]);
  const context = {
    translate: (x: number, y: number) => {
      shift = [shift[0] + x, shift[1] + y];
    },
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => at(x, y),
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      at(x - rx, y - ry);
      at(x + rx, y + ry);
    },
    arc: (x: number, y: number, radius: number) => {
      at(x - radius, y - radius);
      at(x + radius, y + radius);
    },
    fillRect: (x: number, y: number, width: number, height: number) => {
      at(x, y);
      at(x + width, y + height);
    },
    beginPath: () => undefined,
    closePath: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
  };
  return { context: context as unknown as CanvasRenderingContext2D, points };
}

describe('hall crowd', () => {
  const size = { width: 600, groundY: 204 };
  const hall = readPopcornPalette(document.documentElement).hall;

  it('fits every person in its copy, arms raised, in every room', () => {
    for (const room of POPCORN_ROOMS) {
      const box = hallCrowdBox(room, size);
      const { context, points } = tracingContext();
      paintHallCrowd(context, hall, size, { room, fill: 1, cheer: true, light: 0.2 });
      expect(points.length).toBeGreaterThan(50);
      for (const [x, y] of points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(box.width);
        expect(y).toBeLessThanOrEqual(box.height);
      }
    }
  });

  it('keeps its copy far smaller than the room', () => {
    for (const room of POPCORN_ROOMS) {
      const box = hallCrowdBox(room, size);
      expect(box.width * box.height).toBeLessThan(600 * 240 * 0.25);
    }
  });
});
