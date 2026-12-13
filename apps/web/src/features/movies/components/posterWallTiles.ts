export const POSTER_WALL_SPACING = 48;

const WALL_SEED = 0x5eed;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function shuffled(items: readonly string[], random: () => number): string[] {
  return items
    .map((item) => ({ item, rank: random() }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ item }) => item);
}

export function posterWallTiles(posters: readonly string[], count: number): string[] {
  if (posters.length === 0) return [];
  const random = seededRandom(WALL_SEED);
  const spacing = Math.min(POSTER_WALL_SPACING, Math.floor(posters.length / 2));
  const tiles: string[] = [];
  let pool: string[] = [];
  while (tiles.length < count) {
    if (pool.length === 0) pool = shuffled(posters, random);
    const recent = new Set(spacing > 0 ? tiles.slice(-spacing) : []);
    const freshIndex = pool.findIndex((poster) => !recent.has(poster));
    const [tile] = pool.splice(Math.max(freshIndex, 0), 1);
    if (tile === undefined) break;
    tiles.push(tile);
  }
  return tiles;
}
