export type PopcornObstacleKind = 'rope' | 'cup' | 'reels' | 'plane' | 'viewer';

export const POPCORN_GENRES = [
  'adventure',
  'western',
  'horror',
  'scifi',
  'saga',
  'pirates',
  'dinosaurs',
  'noir',
  'romance',
] as const;

export type PopcornGenre = (typeof POPCORN_GENRES)[number];

export type PopcornBonusKind = 'vip' | 'magnet';

export type PopcornBonus = {
  kind: PopcornBonusKind;
  x: number;
  lift: number;
  seed: number;
  factor: number;
};

export type PopcornObstacle = {
  kind: PopcornObstacleKind;
  x: number;
  width: number;
  height: number;
  lift: number;
  factor: number;
  look?: number;
};

export type PopcornKernel = {
  x: number;
  lift: number;
  seed: number;
  factor: number;
  missed: boolean;
};

export type PopcornPhase = 'ready' | 'play' | 'pause' | 'resume' | 'over';

export type PopcornEvent =
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'pickup'; x: number; y: number; points: number }
  | { type: 'streakLost' }
  | { type: 'stage'; stage: number }
  | { type: 'milestone' }
  | { type: 'bonus'; kind: PopcornBonusKind; x: number; y: number }
  | { type: 'shieldUsed'; x: number; y: number }
  | { type: 'powerEnded' }
  | { type: 'over' };

export type PopcornRunState = {
  phase: PopcornPhase;
  width: number;
  height: number;
  groundY: number;
  elapsed: number;
  distance: number;
  score: number;
  bonus: number;
  speed: number;
  y: number;
  vy: number;
  holding: boolean;
  down: boolean;
  dropping: boolean;
  bufferedAt: number | null;
  resumeLeft: number;
  streak: number;
  bestStreak: number;
  kernelsCaught: number;
  stage: number;
  genres: PopcornGenre[];
  obstacles: PopcornObstacle[];
  kernels: PopcornKernel[];
  bonuses: PopcornBonus[];
  shieldLeft: number;
  magnetLeft: number;
  guardLeft: number;
  lastBonusAt: number;
  nextSpawnAt: number;
  events: PopcornEvent[];
};

export type PopcornRun = {
  readonly state: PopcornRunState;
  press: () => void;
  release: () => void;
  drop: () => void;
  pause: () => void;
  restart: () => void;
  step: (seconds: number) => void;
};

type Random = () => number;

export const POPCORN_TUNING = {
  gravity: 2600,
  riseGravity: 1700,
  dropGravity: 5600,
  dropKick: 420,
  jumpSpeed: 720,
  releaseSpeed: 320,
  jumpBuffer: 0.13,
  startSpeed: 300,
  boost: 780,
  boostSeconds: 110,
  creep: 1,
  maxSpeed: 950,
  distancePerPoint: 12,
  referenceWidth: 600,
  slowestPace: 0.7,
  groundOffset: 36,
  planeSpeedFactor: 1.12,
  firstGapSeconds: 1.2,
  resumeSeconds: 1.05,
  kernelPoints: 25,
  kernelReach: 22,
  kernelLowest: 24,
  kernelHighest: 128,
  kernelUnderPlane: 17,
  milestone: 1000,
} as const;

export const POPCORN_UNLOCKS = {
  kernels: 150,
  reels: 300,
  doubles: 800,
  planes: 1500,
  trios: 2500,
  viewers: 3500,
  pairs: 5000,
  viewerTrios: 5000,
  tightest: 15000,
} as const;

export const POPCORN_ROOMS = ['blue', 'palace', 'open'] as const;

export type PopcornRoom = (typeof POPCORN_ROOMS)[number];

const FIRST_SHOW = [
  { id: 'lobby', at: 0, light: 1 },
  { id: 'trailers', at: 600, light: 0.45 },
  { id: 'feature', at: 2000, light: 0.2 },
  { id: 'finale', at: 5000, light: 0.2 },
  { id: 'credits', at: 8000, light: 0.3 },
] as const;

export type PopcornStageId = (typeof FIRST_SHOW)[number]['id'];

export type PopcornStage = {
  id: PopcornStageId;
  at: number;
  light: number;
  film: number;
  room: number;
};

const NEXT_SHOWS = { first: 9500, every: 8000, count: 60 } as const;

const NEXT_SHOW_PARTS = [
  { id: 'feature', offset: 0, light: 0.2 },
  { id: 'finale', offset: 4000, light: 0.2 },
  { id: 'credits', offset: 6500, light: 0.3 },
] as const;

export const POPCORN_STAGES: readonly PopcornStage[] = [
  ...FIRST_SHOW.map((stage) => ({ ...stage, film: 0, room: 0 })),
  ...Array.from({ length: NEXT_SHOWS.count }, (_, index) => {
    const film = index + 1;
    const start = NEXT_SHOWS.first + index * NEXT_SHOWS.every;
    return NEXT_SHOW_PARTS.map((part) => ({
      id: part.id,
      at: start + part.offset,
      light: part.light,
      film,
      room: film % POPCORN_ROOMS.length,
    }));
  }).flat(),
];

export function popcornStagePart(stage: number): number {
  const id = POPCORN_STAGES[stage]?.id ?? 'lobby';
  return FIRST_SHOW.findIndex((part) => part.id === id);
}

export const POPCORN_PLAYER = { x: 56, width: 32, height: 38 } as const;

export const POPCORN_VIEWER = { width: 30, seated: 18, standing: 52 } as const;

export const POPCORN_OBSTACLE_SIZES: Record<
  Exclude<PopcornObstacleKind, 'viewer'>,
  { width: number; height: number }
> = {
  rope: { width: 36, height: 30 },
  cup: { width: 24, height: 40 },
  reels: { width: 30, height: 54 },
  plane: { width: 30, height: 16 },
};

const GROUP_SPACING = 4;
const PLANE_LIFT = { lowest: 58, range: 14 } as const;
const CHANCES = {
  plane: 0.2,
  viewer: 0.14,
  double: 0.35,
  trio: 0.3,
  pair: 0.3,
  kernel: 0.35,
  viewerGroup: 0.45,
  viewerTrio: 0.4,
} as const;

export const POPCORN_BONUS_TUNING = {
  from: 600,
  gap: 1200,
  chance: 0.18,
  shieldSeconds: 20,
  magnetSeconds: 10,
  magnetRange: 230,
  magnetPull: 520,
  guardSeconds: 0.9,
  reach: 24,
} as const;

export const POPCORN_VIEWER_LOOKS = 3;
const MAX_MULTIPLIER = 4;
const STREAK_STEP = 3;
const HITBOX_INSET = 5;
const OBSTACLE_INSET = 3;
const OFFSCREEN_MARGIN = 20;
const SPAWN_MARGIN = 10;
const BISECT_STEPS = 40;
const DRAWS_PER_GROUP = 10;
const KERNEL_MISS_MARGIN = 8;
const VIEWER_RISE = { from: 0.62, span: 0.32 } as const;

function pace(width: number): number {
  return Math.min(1, Math.max(POPCORN_TUNING.slowestPace, width / POPCORN_TUNING.referenceWidth));
}

function unscaledSpeed(elapsed: number): number {
  const { startSpeed, boost, boostSeconds, creep, maxSpeed } = POPCORN_TUNING;
  const climb = boost * (1 - Math.exp(-elapsed / boostSeconds)) + creep * elapsed;
  return Math.min(startSpeed + climb, maxSpeed);
}

function unscaledDistanceUncapped(elapsed: number): number {
  const { startSpeed, boost, boostSeconds, creep } = POPCORN_TUNING;
  const boosted = boost * (elapsed - boostSeconds * (1 - Math.exp(-elapsed / boostSeconds)));
  return startSpeed * elapsed + boosted + (creep * elapsed * elapsed) / 2;
}

function bisect(target: number, measure: (seconds: number) => number): number {
  let low = 0;
  let high = 1;
  while (measure(high) < target) high *= 2;
  for (let step = 0; step < BISECT_STEPS; step += 1) {
    const middle = (low + high) / 2;
    if (measure(middle) < target) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

const TOP_SPEED_AT = bisect(POPCORN_TUNING.maxSpeed, unscaledSpeed);
const TOP_SPEED_DISTANCE = unscaledDistanceUncapped(TOP_SPEED_AT);

function courseSpeedAt(courseDistance: number): number {
  if (courseDistance >= TOP_SPEED_DISTANCE) return POPCORN_TUNING.maxSpeed;
  return unscaledSpeed(bisect(courseDistance, unscaledDistanceUncapped));
}

export function popcornSpeed(elapsed: number, width: number): number {
  return unscaledSpeed(elapsed) * pace(width);
}

export function popcornStageAt(score: number): number {
  let stage = 0;
  POPCORN_STAGES.forEach((entry, index) => {
    if (score >= entry.at) stage = index;
  });
  return stage;
}

export function popcornMultiplier(streak: number): number {
  return Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / STREAK_STEP));
}

export function popcornViewerHeight(x: number, width: number): number {
  const progress = Math.min(
    1,
    Math.max(0, (width * VIEWER_RISE.from - x) / (width * VIEWER_RISE.span))
  );
  const eased = progress * progress * (3 - 2 * progress);
  return POPCORN_VIEWER.seated + (POPCORN_VIEWER.standing - POPCORN_VIEWER.seated) * eased;
}

function obstacle(
  kind: Exclude<PopcornObstacleKind, 'viewer'>,
  x: number,
  extra: Partial<PopcornObstacle> = {}
): PopcornObstacle {
  return { kind, x, ...POPCORN_OBSTACLE_SIZES[kind], lift: 0, factor: 1, ...extra };
}

function groundCount(score: number, random: Random): number {
  if (score < POPCORN_UNLOCKS.doubles || random() >= CHANCES.double) return 1;
  return score >= POPCORN_UNLOCKS.trios && random() < CHANCES.trio ? 3 : 2;
}

function groundKinds(score: number, count: number, random: Random): PopcornObstacleKind[] {
  if (count === 1)
    return score >= POPCORN_UNLOCKS.reels ? ['rope', 'cup', 'reels'] : ['rope', 'cup'];
  if (count === 2 && score >= POPCORN_UNLOCKS.pairs && random() < CHANCES.pair) return ['reels'];
  return ['rope', 'cup'];
}

function groundGroup(score: number, random: Random, startX: number): PopcornObstacle[] {
  const count = groundCount(score, random);
  const kinds = groundKinds(score, count, random);
  const picked = kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))];
  const kind = picked === 'cup' || picked === 'reels' ? picked : 'rope';
  const { width } = POPCORN_OBSTACLE_SIZES[kind];
  return Array.from({ length: count }, (_, index) =>
    obstacle(kind, startX + index * (width + GROUP_SPACING))
  );
}

function viewerCount(score: number, random: Random): number {
  if (random() >= CHANCES.viewerGroup) return 1;
  return score >= POPCORN_UNLOCKS.viewerTrios && random() < CHANCES.viewerTrio ? 3 : 2;
}

function viewerGroup(score: number, random: Random, startX: number): PopcornObstacle[] {
  const count = viewerCount(score, random);
  const firstLook = Math.floor(random() * POPCORN_VIEWER_LOOKS);
  return Array.from({ length: count }, (_, index) => ({
    kind: 'viewer' as const,
    x: startX + index * (POPCORN_VIEWER.width + GROUP_SPACING),
    width: POPCORN_VIEWER.width,
    height: POPCORN_VIEWER.seated,
    lift: 0,
    factor: 1,
    look: (firstLook + index) % POPCORN_VIEWER_LOOKS,
  }));
}

export function spawnObstacleGroup(
  score: number,
  random: Random,
  startX: number
): PopcornObstacle[] {
  const roll = random();
  if (roll < CHANCES.plane && score >= POPCORN_UNLOCKS.planes) {
    const lift = PLANE_LIFT.lowest + random() * PLANE_LIFT.range;
    return [obstacle('plane', startX, { lift, factor: POPCORN_TUNING.planeSpeedFactor })];
  }
  const viewerRoll = roll >= CHANCES.plane && roll < CHANCES.plane + CHANCES.viewer;
  if (viewerRoll && score >= POPCORN_UNLOCKS.viewers) return viewerGroup(score, random, startX);
  return groundGroup(score, random, startX);
}

export function placeKernel(group: PopcornObstacle[], random: Random): PopcornKernel | null {
  const first = group[0];
  const last = group.at(-1);
  if (!first || !last) return null;
  const x = (first.x + last.x + last.width) / 2;
  const seed = random() * Math.PI * 2;
  if (first.kind === 'plane')
    return { x, lift: POPCORN_TUNING.kernelUnderPlane, seed, factor: first.factor, missed: false };
  const top = first.kind === 'viewer' ? POPCORN_VIEWER.standing : first.height;
  const lowest = top + POPCORN_TUNING.kernelLowest;
  const lift = lowest + random() * Math.max(0, POPCORN_TUNING.kernelHighest - lowest);
  return { x, lift, seed, factor: first.factor, missed: false };
}

function gapAfterGroup(speed: number, score: number, random: Random): number {
  const tightening = Math.min(score / POPCORN_UNLOCKS.tightest, 1);
  return speed * (0.62 - 0.3 * tightening) + 120 + random() * speed * (0.75 - 0.45 * tightening);
}

function collides(state: PopcornRunState, target: PopcornObstacle): boolean {
  const left = POPCORN_PLAYER.x + HITBOX_INSET;
  const right = POPCORN_PLAYER.x + POPCORN_PLAYER.width - HITBOX_INSET;
  const top = state.groundY - POPCORN_PLAYER.height + state.y + HITBOX_INSET;
  const bottom = state.groundY + state.y - 2;
  const targetBottom = state.groundY - target.lift;
  const targetTop = targetBottom - target.height + OBSTACLE_INSET;
  return (
    left < target.x + target.width - OBSTACLE_INSET &&
    right > target.x + OBSTACLE_INSET &&
    bottom > targetTop &&
    top < targetBottom
  );
}

export function popcornKernelY(state: PopcornRunState, kernel: PopcornKernel): number {
  return state.groundY - kernel.lift + Math.sin(state.elapsed * 4 + kernel.seed) * 3;
}

function shuffledGenres(random: Random): PopcornGenre[] {
  let seed = Math.floor(random() * 2 ** 32) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 2 ** 32;
  };
  const genres: PopcornGenre[] = [...POPCORN_GENRES];
  for (let index = genres.length - 1; index > 0; index -= 1) {
    const other = Math.floor(next() * (index + 1));
    const swapped = genres[other] ?? 'adventure';
    genres[other] = genres[index] ?? 'adventure';
    genres[index] = swapped;
  }
  return genres;
}

export function popcornGenreOf(
  state: Pick<PopcornRunState, 'genres'>,
  stage: number
): PopcornGenre {
  const film = POPCORN_STAGES[stage]?.film ?? 0;
  return state.genres[film % state.genres.length] ?? 'adventure';
}

function freshState(
  width: number,
  height: number,
  phase: PopcornPhase,
  random: Random
): PopcornRunState {
  return {
    phase,
    width,
    height,
    groundY: height - POPCORN_TUNING.groundOffset,
    elapsed: 0,
    distance: 0,
    score: 0,
    bonus: 0,
    speed: popcornSpeed(0, width),
    y: 0,
    vy: 0,
    holding: false,
    down: false,
    dropping: false,
    bufferedAt: null,
    resumeLeft: 0,
    streak: 0,
    bestStreak: 0,
    kernelsCaught: 0,
    stage: 0,
    genres: shuffledGenres(random),
    obstacles: [],
    kernels: [],
    bonuses: [],
    shieldLeft: 0,
    magnetLeft: 0,
    guardLeft: 0,
    lastBonusAt: Number.NEGATIVE_INFINITY,
    nextSpawnAt: POPCORN_TUNING.startSpeed * POPCORN_TUNING.firstGapSeconds,
    events: [],
  };
}

function isAirborne(state: PopcornRunState): boolean {
  return state.y < 0 || state.vy !== 0;
}

function jump(state: PopcornRunState) {
  state.vy = -POPCORN_TUNING.jumpSpeed;
  state.holding = true;
  state.dropping = false;
  state.events.push({ type: 'jump' });
}

function land(state: PopcornRunState) {
  state.y = 0;
  state.vy = 0;
  state.dropping = false;
  state.events.push({ type: 'land' });
  const buffered =
    state.bufferedAt !== null && state.elapsed - state.bufferedAt <= POPCORN_TUNING.jumpBuffer;
  state.bufferedAt = null;
  if (!buffered) return;
  jump(state);
  if (state.down) return;
  state.holding = false;
  state.vy = -POPCORN_TUNING.releaseSpeed;
}

function gravityFor(state: PopcornRunState): number {
  if (state.dropping) return POPCORN_TUNING.dropGravity;
  return state.holding && state.vy < 0 ? POPCORN_TUNING.riseGravity : POPCORN_TUNING.gravity;
}

function moveBucket(state: PopcornRunState, seconds: number) {
  if (!isAirborne(state)) return;
  state.vy += gravityFor(state) * seconds;
  state.y += state.vy * seconds;
  if (state.y >= 0 && state.vy >= 0) land(state);
}

function updateScore(state: PopcornRunState, runPace: number) {
  const before = state.score;
  state.score =
    Math.floor(state.distance / runPace / POPCORN_TUNING.distancePerPoint) + state.bonus;
  const { milestone } = POPCORN_TUNING;
  if (Math.floor(state.score / milestone) > Math.floor(before / milestone))
    state.events.push({ type: 'milestone' });
  const stage = popcornStageAt(state.score);
  if (stage === state.stage) return;
  state.stage = stage;
  state.events.push({ type: 'stage', stage });
}

function drawsFor(random: Random): Random {
  const draws = Array.from({ length: DRAWS_PER_GROUP }, () => random());
  let index = 0;
  return () => {
    const value = draws[index % DRAWS_PER_GROUP] ?? 0;
    index += 1;
    return value;
  };
}

function spawnAhead(state: PopcornRunState, travelled: number, runPace: number, random: Random) {
  const course = state.distance / runPace;
  if (course < state.nextSpawnAt) return;
  const spawnAt = state.nextSpawnAt;
  const points = Math.floor(spawnAt / POPCORN_TUNING.distancePerPoint);
  const draw = drawsFor(random);
  const overshoot = (course - spawnAt) * runPace;
  const startX = state.width + SPAWN_MARGIN - overshoot + travelled;
  const group = spawnObstacleGroup(points, draw, startX);
  state.obstacles.push(...group);
  const first = group[0];
  const last = group.at(-1);
  const groupWidth = first && last ? last.x + last.width - first.x : 0;
  const gap = gapAfterGroup(courseSpeedAt(spawnAt), points, draw);
  state.nextSpawnAt = Math.max(spawnAt + groupWidth + gap, course);
  if (spawnBonus(state, group, points, draw)) return;
  if (points < POPCORN_UNLOCKS.kernels || draw() >= CHANCES.kernel) return;
  const kernel = placeKernel(group, draw);
  if (kernel) state.kernels.push(kernel);
}

function bonusKinds(state: PopcornRunState): PopcornBonusKind[] {
  const kinds: PopcornBonusKind[] = [];
  if (state.shieldLeft <= 0) kinds.push('vip');
  if (state.magnetLeft <= 0) kinds.push('magnet');
  return kinds;
}

function spawnBonus(
  state: PopcornRunState,
  group: PopcornObstacle[],
  points: number,
  draw: Random
): boolean {
  const { from, gap, chance } = POPCORN_BONUS_TUNING;
  if (points < from || points - state.lastBonusAt < gap || state.bonuses.length > 0) return false;
  if (draw() >= chance) return false;
  const kinds = bonusKinds(state);
  const kind = kinds[Math.min(kinds.length - 1, Math.floor(draw() * kinds.length))];
  const spot = placeKernel(group, draw);
  if (!kind || !spot) return false;
  state.bonuses.push({ kind, x: spot.x, lift: spot.lift, seed: spot.seed, factor: spot.factor });
  state.lastBonusAt = points;
  return true;
}

export function popcornBonusY(state: PopcornRunState, bonus: PopcornBonus): number {
  return state.groundY - bonus.lift + Math.sin(state.elapsed * 3 + bonus.seed) * 4;
}

function takeBonus(state: PopcornRunState, bonus: PopcornBonus, y: number) {
  if (bonus.kind === 'vip') state.shieldLeft = POPCORN_BONUS_TUNING.shieldSeconds;
  else state.magnetLeft = POPCORN_BONUS_TUNING.magnetSeconds;
  state.events.push({ type: 'bonus', kind: bonus.kind, x: bonus.x, y });
}

function moveBonuses(state: PopcornRunState, travelled: number) {
  const centreX = POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2;
  const centreY = state.groundY + state.y - POPCORN_PLAYER.height / 2;
  const kept: PopcornBonus[] = [];
  for (const bonus of state.bonuses) {
    bonus.x -= travelled * bonus.factor;
    const y = popcornBonusY(state, bonus);
    if (Math.hypot(bonus.x - centreX, y - centreY) < POPCORN_BONUS_TUNING.reach) {
      takeBonus(state, bonus, y);
      continue;
    }
    if (bonus.x > -OFFSCREEN_MARGIN) kept.push(bonus);
  }
  state.bonuses = kept;
}

function tickPowers(state: PopcornRunState, seconds: number) {
  state.guardLeft = Math.max(0, state.guardLeft - seconds);
  for (const key of ['shieldLeft', 'magnetLeft'] as const) {
    if (state[key] <= 0) continue;
    state[key] = Math.max(0, state[key] - seconds);
    if (state[key] === 0) state.events.push({ type: 'powerEnded' });
  }
}

function pullKernel(state: PopcornRunState, kernel: PopcornKernel, travelled: number) {
  const centreX = POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2;
  if (state.magnetLeft <= 0 || kernel.missed) return;
  if (kernel.x - centreX >= POPCORN_BONUS_TUNING.magnetRange) return;
  const pull = POPCORN_BONUS_TUNING.magnetPull * (travelled / Math.max(1, state.speed));
  const wantedLift = POPCORN_PLAYER.height / 2 - state.y;
  kernel.lift += Math.max(-pull, Math.min(pull, wantedLift - kernel.lift));
  kernel.x -= Math.min(pull, Math.max(0, kernel.x - centreX));
}

function hitObstacle(state: PopcornRunState): boolean {
  if (state.guardLeft > 0) return false;
  const hit = state.obstacles.find((target) => collides(state, target));
  if (!hit) return false;
  if (state.shieldLeft <= 0) return true;
  state.shieldLeft = 0;
  state.guardLeft = POPCORN_BONUS_TUNING.guardSeconds;
  state.obstacles = state.obstacles.filter((target) => target !== hit);
  state.events.push({
    type: 'shieldUsed',
    x: hit.x + hit.width / 2,
    y: state.groundY - hit.lift - hit.height / 2,
  });
  return false;
}

function moveObstacles(state: PopcornRunState, travelled: number) {
  for (const target of state.obstacles) {
    target.x -= travelled * target.factor;
    if (target.kind === 'viewer') target.height = popcornViewerHeight(target.x, state.width);
  }
  state.obstacles = state.obstacles.filter((target) => target.x + target.width > -OFFSCREEN_MARGIN);
}

function collectKernel(state: PopcornRunState, kernel: PopcornKernel, kernelY: number) {
  const points = POPCORN_TUNING.kernelPoints * popcornMultiplier(state.streak);
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.kernelsCaught += 1;
  state.bonus += points;
  state.score += points;
  state.events.push({ type: 'pickup', x: kernel.x, y: kernelY, points });
}

function missKernel(state: PopcornRunState, kernel: PopcornKernel) {
  kernel.missed = true;
  if (state.streak === 0) return;
  state.streak = 0;
  state.events.push({ type: 'streakLost' });
}

function moveKernels(state: PopcornRunState, travelled: number) {
  const centreX = POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2;
  const centreY = state.groundY + state.y - POPCORN_PLAYER.height / 2;
  const kept: PopcornKernel[] = [];
  for (const kernel of state.kernels) {
    kernel.x -= travelled * kernel.factor;
    pullKernel(state, kernel, travelled);
    const kernelY = popcornKernelY(state, kernel);
    if (Math.hypot(kernel.x - centreX, kernelY - centreY) < POPCORN_TUNING.kernelReach) {
      collectKernel(state, kernel, kernelY);
      continue;
    }
    if (!kernel.missed && kernel.x < POPCORN_PLAYER.x - KERNEL_MISS_MARGIN)
      missKernel(state, kernel);
    if (kernel.x > -OFFSCREEN_MARGIN) kept.push(kernel);
  }
  state.kernels = kept;
}

export function createPopcornRun({
  width,
  height,
  createRandom,
}: {
  width: number;
  height: number;
  createRandom: () => Random;
}): PopcornRun {
  const runPace = pace(width);
  let random = createRandom();
  const state = freshState(width, height, 'ready', random);

  const advance = (seconds: number) => {
    state.elapsed += seconds;
    state.speed = popcornSpeed(state.elapsed, width);
    const travelled = state.speed * seconds;
    state.distance += travelled;
    updateScore(state, runPace);
    moveBucket(state, seconds);
    tickPowers(state, seconds);
    spawnAhead(state, travelled, runPace, random);
    moveObstacles(state, travelled);
    moveKernels(state, travelled);
    moveBonuses(state, travelled);
    if (!hitObstacle(state)) return;
    state.phase = 'over';
    state.events.push({ type: 'over' });
  };

  return {
    state,
    press() {
      state.down = true;
      if (state.phase === 'ready') {
        state.phase = 'play';
        return;
      }
      if (state.phase === 'pause') {
        state.phase = 'resume';
        state.resumeLeft = POPCORN_TUNING.resumeSeconds;
        return;
      }
      if (state.phase !== 'play') return;
      if (isAirborne(state)) state.bufferedAt = state.elapsed;
      else jump(state);
    },
    release() {
      state.down = false;
      state.holding = false;
      state.vy = Math.max(state.vy, -POPCORN_TUNING.releaseSpeed);
    },
    drop() {
      if (state.phase !== 'play' || !isAirborne(state)) return;
      state.dropping = true;
      state.holding = false;
      state.vy = Math.max(state.vy, POPCORN_TUNING.dropKick);
    },
    pause() {
      if (state.phase !== 'play' && state.phase !== 'resume') return;
      state.phase = 'pause';
      state.down = false;
      state.holding = false;
    },
    restart() {
      random = createRandom();
      Object.assign(state, freshState(width, height, 'play', random));
    },
    step(seconds) {
      if (state.phase === 'resume') {
        state.resumeLeft -= seconds;
        if (state.resumeLeft <= 0) state.phase = 'play';
        return;
      }
      if (state.phase === 'play') advance(seconds);
    },
  };
}
