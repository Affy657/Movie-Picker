import { describe, expect, it } from 'vitest';
import {
  POSTER_WALL_SPACING,
  posterWallGrid,
  posterWallTiles as wallTiles,
  type PosterWallMeasure,
} from './posterWallTiles';

const posterWallTiles = (posters: readonly string[], count: number) =>
  wallTiles(posters, count).map((tile) => tile.poster);

const posters = (count: number) => Array.from({ length: count }, (_, index) => `p${index}`);

function closestRepeat(tiles: readonly string[]): number {
  const lastSeen = new Map<string, number>();
  let closest = Number.POSITIVE_INFINITY;
  tiles.forEach((tile, index) => {
    const previous = lastSeen.get(tile);
    if (previous !== undefined) closest = Math.min(closest, index - previous);
    lastSeen.set(tile, index);
  });
  return closest;
}

describe('posterWallTiles', () => {
  it('shows every poster once before showing any of them again', () => {
    const tiles = posterWallTiles(posters(96), 160);

    expect(new Set(tiles.slice(0, 96)).size).toBe(96);
    expect(tiles).toHaveLength(160);
  });

  it('keeps a repeated poster rows away from itself on the wall', () => {
    expect(closestRepeat(posterWallTiles(posters(96), 320))).toBeGreaterThan(POSTER_WALL_SPACING);
  });

  it('keeps a repeated poster half the posters away when there are few of them', () => {
    expect(closestRepeat(posterWallTiles(posters(24), 160))).toBeGreaterThan(12);
  });

  it('does not repeat the posters in the same order, which drew lines on the wall', () => {
    const tiles = posterWallTiles(posters(24), 72);

    expect(tiles.slice(24, 48)).not.toEqual(tiles.slice(0, 24));
    expect(tiles.slice(0, 24)).not.toEqual(posters(24));
  });

  it('lays the same wall on every render', () => {
    expect(posterWallTiles(posters(40), 160)).toEqual(posterWallTiles(posters(40), 160));
  });

  it('still fills the wall with fewer posters than the spacing', () => {
    const tiles = posterWallTiles(posters(3), 12);

    expect(tiles).toHaveLength(12);
    expect(new Set(tiles)).toEqual(new Set(posters(3)));
  });

  it('gives each tile a key that no other tile shares', () => {
    const tiles = wallTiles(posters(30), 160);

    expect(new Set(tiles.map((tile) => tile.key)).size).toBe(160);
  });

  it('lays no tile without a poster', () => {
    expect(posterWallTiles([], 160)).toEqual([]);
  });
});

const desktopTiles = { tileWidth: 104, tileHeight: 156, columnGap: 12, rowGap: 12 } as const;
const phoneTiles = { tileWidth: 64, tileHeight: 96, columnGap: 8, rowGap: 8 } as const;

function farthestCornerInGrid(measure: PosterWallMeasure) {
  const { columns, rows } = posterWallGrid(measure);
  const radians = (measure.tiltDegrees * Math.PI) / 180;
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => [(sx * measure.width) / 2, (sy * measure.height) / 2] as const)
  );
  const inGrid = corners.map(([x, y]) => ({
    x: Math.abs(x * Math.cos(radians) + y * Math.sin(radians)),
    y: Math.abs(-x * Math.sin(radians) + y * Math.cos(radians)),
  }));
  const cellWidth = measure.tileWidth + measure.columnGap;
  const cellHeight = measure.tileHeight + measure.rowGap;
  return {
    x: Math.max(...inGrid.map((corner) => corner.x)),
    y: Math.max(...inGrid.map((corner) => corner.y)),
    halfWidthLessASpareCell: (columns * cellWidth - measure.columnGap) / 2 - cellWidth,
    halfHeightLessASpareCell: (rows * cellHeight - measure.rowGap) / 2 - cellHeight,
  };
}

describe('posterWallGrid', () => {
  it.each([
    { width: 1745, height: 560, tiles: desktopTiles },
    { width: 1280, height: 420, tiles: desktopTiles },
    { width: 3440, height: 700, tiles: desktopTiles },
    { width: 2560, height: 1440, tiles: desktopTiles },
    { width: 768, height: 1024, tiles: desktopTiles },
    { width: 390, height: 620, tiles: phoneTiles },
    { width: 767, height: 1024, tiles: phoneTiles },
  ])(
    'reaches every corner of a $width x $height wall tilted either way, with a spare cell for the drift',
    ({ width, height, tiles }) => {
      for (const tiltDegrees of [-8, 8]) {
        const corner = farthestCornerInGrid({ width, height, tiltDegrees, ...tiles });
        expect(corner.x).toBeLessThanOrEqual(corner.halfWidthLessASpareCell);
        expect(corner.y).toBeLessThanOrEqual(corner.halfHeightLessASpareCell);
      }
    }
  );

  it('grows with the wall instead of holding a fixed number of posters', () => {
    const phone = posterWallGrid({ width: 390, height: 620, tiltDegrees: -8, ...phoneTiles });
    const ultrawide = posterWallGrid({
      width: 3440,
      height: 700,
      tiltDegrees: -8,
      ...desktopTiles,
    });

    expect(phone.columns * phone.rows).toBeLessThan(100);
    expect(ultrawide.columns).toBeGreaterThan(phone.columns * 3);
  });

  it('asks for a single poster while the tiles have no size yet', () => {
    expect(
      posterWallGrid({ width: 1745, height: 560, tiltDegrees: -8, ...desktopTiles, tileWidth: 0 })
    ).toEqual({ columns: 1, rows: 1 });
  });
});
