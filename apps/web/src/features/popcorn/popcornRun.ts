export type PopcornObstacleKind = 'clap' | 'cup' | 'reels' | 'ticket' | 'viewer';

export type PopcornObstacle = {
  kind: PopcornObstacleKind;
  x: number;
  width: number;
  height: number;
  lift: number;
  factor: number;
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
  stage: number;
  obstacles: PopcornObstacle[];
  kernels: PopcornKernel[];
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
  boost: 650,
  boostSeconds: 75,
  creep: 0.8,
  maxSpeed: 1050,
  distancePerPoint: 12,
  referenceWidth: 600,
  slowestPace: 0.7,
  groundOffset: 36,
  ticketSpeedFactor: 1.12,
  firstGapSeconds: 1.2,
  resumeSeconds: 1.05,
  kernelPoints: 25,
  kernelReach: 22,
  kernelLowest: 24,
  kernelHighest: 128,
  kernelUnderTicket: 17,
  milestone: 1000,
} as const;

export const POPCORN_UNLOCKS = {
  kernels: 150,
  reels: 300,
  doubles: 800,
  tickets: 1500,
  trios: 2500,
  viewers: 3500,
  pairs: 5000,
  tightest: 9000,
} as const;

export const POPCORN_STAGES = [
  { id: 'lobby', at: 0, light: 1 },
  { id: 'trailers', at: 1000, light: 0.45 },
  { id: 'feature', at: 2500, light: 0.06 },
  { id: 'finale', at: 5000, light: 0.06 },
  { id: 'credits', at: 8000, light: 0.3 },
] as const;

export type PopcornStageId = (typeof POPCORN_STAGES)[number]['id'];

export const POPCORN_PLAYER = { x: 56, width: 32, height: 38 } as const;

export const POPCORN_VIEWER = { width: 30, seated: 18, standing: 52 } as const;

export const POPCORN_OBSTACLE_SIZES: Record<
  Exclude<PopcornObstacleKind, 'viewer'>,
  { width: number; height: number }
> = {
  clap: { width: 36, height: 30 },
  cup: { width: 24, height: 40 },
  reels: { width: 30, height: 54 },
  ticket: { width: 30, height: 16 },
};

const GROUP_SPACING = 4;
const TICKET_LIFT = { lowest: 58, range: 14 } as const;
const CHANCES = {
  ticket: 0.2,
  viewer: 0.14,
  double: 0.35,
  trio: 0.3,
  pair: 0.3,
  kernel: 0.35,
} as const;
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
    return score >= POPCORN_UNLOCKS.reels ? ['clap', 'cup', 'reels'] : ['clap', 'cup'];
  if (count === 2 && score >= POPCORN_UNLOCKS.pairs && random() < CHANCES.pair) return ['reels'];
  return ['clap', 'cup'];
}

function groundGroup(score: number, random: Random, startX: number): PopcornObstacle[] {
  const count = groundCount(score, random);
  const kinds = groundKinds(score, count, random);
  const picked = kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))];
  const kind = picked === 'cup' || picked === 'reels' ? picked : 'clap';
  const { width } = POPCORN_OBSTACLE_SIZES[kind];
  return Array.from({ length: count }, (_, index) =>
    obstacle(kind, startX + index * (width + GROUP_SPACING))
  );
}

export function spawnObstacleGroup(
  score: number,
  random: Random,
  startX: number
): PopcornObstacle[] {
  const roll = random();
  if (roll < CHANCES.ticket && score >= POPCORN_UNLOCKS.tickets) {
    const lift = TICKET_LIFT.lowest + random() * TICKET_LIFT.range;
    return [obstacle('ticket', startX, { lift, factor: POPCORN_TUNING.ticketSpeedFactor })];
  }
  const viewerRoll = roll >= CHANCES.ticket && roll < CHANCES.ticket + CHANCES.viewer;
  if (viewerRoll && score >= POPCORN_UNLOCKS.viewers) {
    return [
      {
        kind: 'viewer',
        x: startX,
        width: POPCORN_VIEWER.width,
        height: POPCORN_VIEWER.seated,
        lift: 0,
        factor: 1,
      },
    ];
  }
  return groundGroup(score, random, startX);
}

export function placeKernel(group: PopcornObstacle[], random: Random): PopcornKernel | null {
  const first = group[0];
  const last = group.at(-1);
  if (!first || !last) return null;
  const x = (first.x + last.x + last.width) / 2;
  const seed = random() * Math.PI * 2;
  if (first.kind === 'ticket')
    return { x, lift: POPCORN_TUNING.kernelUnderTicket, seed, factor: first.factor, missed: false };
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

function freshState(width: number, height: number, phase: PopcornPhase): PopcornRunState {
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
    stage: 0,
    obstacles: [],
    kernels: [],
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
  if (points < POPCORN_UNLOCKS.kernels || draw() >= CHANCES.kernel) return;
  const kernel = placeKernel(group, draw);
  if (kernel) state.kernels.push(kernel);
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
  const state = freshState(width, height, 'ready');
  let random = createRandom();

  const advance = (seconds: number) => {
    state.elapsed += seconds;
    state.speed = popcornSpeed(state.elapsed, width);
    const travelled = state.speed * seconds;
    state.distance += travelled;
    updateScore(state, runPace);
    moveBucket(state, seconds);
    spawnAhead(state, travelled, runPace, random);
    moveObstacles(state, travelled);
    moveKernels(state, travelled);
    if (!state.obstacles.some((target) => collides(state, target))) return;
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
      Object.assign(state, freshState(width, height, 'play'));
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
