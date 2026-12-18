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

export type PosterWallTile = Readonly<{ poster: string; key: string }>;

export function posterWallTiles(posters: readonly string[], count: number): PosterWallTile[] {
  if (posters.length === 0) return [];
  const random = seededRandom(WALL_SEED);
  const spacing = Math.min(POSTER_WALL_SPACING, Math.floor(posters.length / 2));
  const tiles: PosterWallTile[] = [];
  let pool: string[] = [];
  let pass = 0;
  while (tiles.length < count) {
    if (pool.length === 0) {
      pool = shuffled(posters, random);
      pass += 1;
    }
    const recent = new Set(spacing > 0 ? tiles.slice(-spacing).map((tile) => tile.poster) : []);
    const freshIndex = pool.findIndex((poster) => !recent.has(poster));
    const [poster] = pool.splice(Math.max(freshIndex, 0), 1);
    if (poster === undefined) break;
    tiles.push({ poster, key: `${pass}-${poster}` });
  }
  return tiles;
}

const DRIFT_SPARE_CELLS = 1;

export type PosterWallMeasure = Readonly<{
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  columnGap: number;
  rowGap: number;
  tiltDegrees: number;
}>;

export type PosterWallGrid = Readonly<{ columns: number; rows: number }>;

export const SINGLE_POSTER_GRID: PosterWallGrid = { columns: 1, rows: 1 };

function cellsAcross(span: number, tile: number, gap: number): number {
  return Math.ceil((span + gap) / (tile + gap)) + 2 * DRIFT_SPARE_CELLS;
}

export function posterWallGrid(measure: PosterWallMeasure): PosterWallGrid {
  if (measure.tileWidth <= 0 || measure.tileHeight <= 0) return SINGLE_POSTER_GRID;
  const radians = (Math.abs(measure.tiltDegrees) * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const spanAcross = measure.width * cos + measure.height * sin;
  const spanDown = measure.width * sin + measure.height * cos;
  return {
    columns: cellsAcross(spanAcross, measure.tileWidth, measure.columnGap),
    rows: cellsAcross(spanDown, measure.tileHeight, measure.rowGap),
  };
}
