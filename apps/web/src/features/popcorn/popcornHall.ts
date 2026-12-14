import type { PopcornCrawl } from './drawGenres';
import { clamp01 } from './drawPopcornShapes';
import {
  POPCORN_ROOMS,
  POPCORN_STAGES,
  type PopcornGenre,
  type PopcornRoom,
  type PopcornStageId,
} from './popcornRun';

export type PopcornRoomView = {
  width: number;
  height: number;
  groundY: number;
  scroll: number;
  time: number;
  stageFrom: number;
  stageTo: number;
  stageBlend: number;
  stageTime: number;
  genre: PopcornGenre;
  crawl: PopcornCrawl;
  closing: number;
};

export type HallScreen = { x: number; y: number; width: number; height: number };

export type HallGeometry = {
  screen: HallScreen;
  left: number;
  right: number;
  floor: number;
  vanishY: number;
  slope: number;
  frontTop: number;
};

export type HallRow = {
  top: number;
  scale: number;
  seatWidth: number;
  seatHeight: number;
  seats: number[];
};

export type HallTintMoment = { key: string; samples: { stageTime: number; time: number }[] };

export const HALL_SEAT = { width: 40, height: 22, pitch: 46, deckPitch: 64 } as const;

const WALL_INSET = 34;
const FLOOR_BELOW_SCREEN = 16;
const VANISH_Y = 44;
const FRONT_ROW_RISE = 20;
const FIRST_ROW_BELOW_FLOOR = 10;
const AISLE = 20;
const OPEN_HALF_WIDTH = { base: 150, perScale: 260, fromScale: 0.6 } as const;
const CURTAIN_OPEN_SECONDS = 2;
const CURTAIN_CLOSE_SECONDS = 1.1;
const CURTAIN_WAIT_AFTER_ROOM = 0.6;
const ROOM_FADE_SECONDS = 1.4;
const AUDIENCE_FILL: Record<PopcornStageId, number> = {
  lobby: 0.2,
  trailers: 0.45,
  feature: 0.62,
  finale: 0.68,
  credits: 0.3,
};
const STARTLE = { every: 7, length: 0.5, height: 4 } as const;
const USHER = { every: 24, walk: 9, after: 6 } as const;
const TRAILER_CUT_SECONDS = 8;
const TRAILER_CUTS = 4;
const FEATURE_SAMPLES = [2, 6, 12, 20];
const TRAILER_SAMPLES = [1.5, 4, 6.5];
const FINALE_SAMPLES = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];
const CREDITS_SAMPLES = [3, 9, 15];

export function screenOf(view: Pick<PopcornRoomView, 'width' | 'groundY'>): HallScreen {
  return { x: view.width * 0.18, y: 18, width: view.width * 0.64, height: view.groundY * 0.42 };
}

export function hallRoomOf(stage: number): PopcornRoom {
  return POPCORN_ROOMS[POPCORN_STAGES[stage]?.room ?? 0] ?? 'blue';
}

function stageIdOf(stage: number): PopcornStageId {
  return POPCORN_STAGES[stage]?.id ?? 'lobby';
}

function opensRoom(stage: number): boolean {
  return stage > 0 && POPCORN_STAGES[stage - 1]?.room !== POPCORN_STAGES[stage]?.room;
}

export function hallGeometry(view: Pick<PopcornRoomView, 'width' | 'groundY'>): HallGeometry {
  const screen = screenOf(view);
  const left = screen.x - WALL_INSET;
  const right = screen.x + screen.width + WALL_INSET;
  const floor = screen.y + screen.height + FLOOR_BELOW_SCREEN;
  const slope = (floor - VANISH_Y) / (view.width / 2 - left);
  return {
    screen,
    left,
    right,
    floor,
    vanishY: VANISH_Y,
    slope,
    frontTop: view.groundY - FRONT_ROW_RISE,
  };
}

export function hallWallX(geometry: HallGeometry, y: number, side: -1 | 1): number {
  const run = (y - geometry.floor) / geometry.slope;
  return side < 0 ? geometry.left - run : geometry.right + run;
}

export function hallSeamAtEdge(geometry: HallGeometry, width: number, side: -1 | 1): number {
  const run = side < 0 ? geometry.left : width - geometry.right;
  return geometry.floor + run * geometry.slope;
}

export function hallPerspectiveY(
  geometry: HallGeometry,
  width: number,
  x: number,
  yAtBack: number
): number {
  const centre = width / 2;
  const back = x < centre ? geometry.left : geometry.right;
  return geometry.vanishY + ((yAtBack - geometry.vanishY) * (x - centre)) / (back - centre);
}

function rowLimits(
  room: PopcornRoom,
  width: number,
  geometry: HallGeometry,
  top: number,
  scale: number
) {
  if (room === 'open') {
    const half =
      OPEN_HALF_WIDTH.base + OPEN_HALF_WIDTH.perScale * (scale - OPEN_HALF_WIDTH.fromScale);
    return { from: width / 2 - half, to: width / 2 + half };
  }
  const aisle = AISLE * scale;
  const level = top + FIRST_ROW_BELOW_FLOOR * scale;
  return {
    from: hallWallX(geometry, level, -1) + aisle,
    to: hallWallX(geometry, level, 1) - aisle,
  };
}

function rowAt(room: PopcornRoom, width: number, geometry: HallGeometry, top: number): HallRow {
  const scale = (top - geometry.vanishY) / (geometry.frontTop - geometry.vanishY);
  const seatWidth = HALL_SEAT.width * scale;
  const pitch = (room === 'open' ? HALL_SEAT.deckPitch : HALL_SEAT.pitch) * scale;
  const { from, to } = rowLimits(room, width, geometry, top, scale);
  const count = Math.max(0, Math.floor((to - from + pitch - seatWidth) / pitch));
  const start = width / 2 - ((count - 1) * pitch) / 2 - seatWidth / 2;
  const seats = Array.from({ length: count }, (_, index) => start + index * pitch);
  return { top, scale, seatWidth, seatHeight: HALL_SEAT.height * scale, seats };
}

export function hallRows(
  room: PopcornRoom,
  view: Pick<PopcornRoomView, 'width' | 'groundY'>
): HallRow[] {
  const geometry = hallGeometry(view);
  const first = geometry.floor + FIRST_ROW_BELOW_FLOOR;
  const middle = first + (geometry.frontTop - first) / 2;
  return [first, middle].map((top) => rowAt(room, view.width, geometry, top));
}

export function hallFrontRow(
  room: PopcornRoom,
  view: Pick<PopcornRoomView, 'width' | 'groundY'>
): HallRow {
  const geometry = hallGeometry(view);
  if (room === 'open') return rowAt(room, view.width, geometry, geometry.frontTop);
  const side = Math.ceil(view.width / HALL_SEAT.pitch / 2) + 1;
  const first = view.width / 2 - HALL_SEAT.width / 2 - side * HALL_SEAT.pitch;
  const seats = Array.from({ length: side * 2 + 1 }, (_, index) => first + index * HALL_SEAT.pitch);
  return {
    top: geometry.frontTop,
    scale: 1,
    seatWidth: HALL_SEAT.width,
    seatHeight: HALL_SEAT.height,
    seats,
  };
}

function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export function hallCurtainOpening(view: PopcornRoomView): number {
  const stage = view.stageTo;
  const closing = clamp01(1 - view.closing / CURTAIN_CLOSE_SECONDS);
  if (stageIdOf(stage) === 'lobby') return 0;
  let opening = 1;
  if (stageIdOf(stage) === 'trailers') opening = view.stageTime / CURTAIN_OPEN_SECONDS;
  else if (opensRoom(stage))
    opening = (view.stageTime - CURTAIN_WAIT_AFTER_ROOM) / CURTAIN_OPEN_SECONDS;
  return smooth(Math.min(opening, closing));
}

export function hallRoomFade(view: PopcornRoomView): number {
  if (!opensRoom(view.stageTo)) return 0;
  return clamp01(1 - view.stageTime / ROOM_FADE_SECONDS);
}

export function hallCrowd(stage: number): { fill: number; cheer: boolean } {
  const id = stageIdOf(stage);
  return { fill: AUDIENCE_FILL[id], cheer: id === 'finale' };
}

export function hallStartle(view: PopcornRoomView): number {
  const scary = view.genre === 'horror' || view.genre === 'dinosaurs';
  if (!scary || view.stageBlend < 1 || stageIdOf(view.stageTo) !== 'feature') return 0;
  const phase = (view.stageTime % STARTLE.every) - (STARTLE.every - STARTLE.length);
  return phase >= 0 ? Math.sin((phase / STARTLE.length) * Math.PI) * STARTLE.height : 0;
}

export function hallUsherProgress(view: PopcornRoomView): number | null {
  const id = stageIdOf(view.stageTo);
  if ((id !== 'feature' && id !== 'finale') || view.stageBlend < 1) return null;
  if (view.stageTime < USHER.after) return null;
  const cycle = view.stageTime % USHER.every;
  return cycle > USHER.walk ? null : cycle / USHER.walk;
}

function samplesAt(stageTimes: number[]) {
  return stageTimes.map((stageTime) => ({ stageTime, time: stageTime }));
}

export type HallTintAt = { stage: number; stageTime: number; genre: PopcornGenre };

export function hallTintMoment({ stage, stageTime, genre }: HallTintAt): HallTintMoment | null {
  switch (stageIdOf(stage)) {
    case 'lobby':
      return null;
    case 'feature':
      return { key: `feature:${genre}`, samples: samplesAt(FEATURE_SAMPLES) };
    case 'trailers': {
      const cut = Math.min(TRAILER_CUTS - 1, Math.floor(stageTime / TRAILER_CUT_SECONDS));
      return {
        key: `trailers:${cut}`,
        samples: samplesAt(TRAILER_SAMPLES.map((t) => cut * TRAILER_CUT_SECONDS + t)),
      };
    }
    case 'finale':
      return { key: 'finale', samples: samplesAt(FINALE_SAMPLES) };
    default:
      return { key: 'credits', samples: samplesAt(CREDITS_SAMPLES) };
  }
}
