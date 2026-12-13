import { describe, expect, it } from 'vitest';
import { POSTER_WALL_SPACING, posterWallTiles as wallTiles } from './posterWallTiles';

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
