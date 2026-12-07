export type PopcornObstacleKind = 'clap' | 'cup' | 'reels' | 'ticket';

export type PopcornObstacle = {
  kind: PopcornObstacleKind;
  x: number;
  width: number;
  height: number;
  lift: number;
};

export type PopcornPhase = 'ready' | 'play' | 'over';

export type PopcornRunState = {
  phase: PopcornPhase;
  width: number;
  height: number;
  groundY: number;
  elapsed: number;
  distance: number;
  score: number;
  speed: number;
  y: number;
  vy: number;
  holding: boolean;
  obstacles: PopcornObstacle[];
  nextGap: number;
};

export type PopcornRun = {
  readonly state: PopcornRunState;
  press: () => void;
  release: () => void;
  restart: () => void;
  step: (seconds: number) => void;
};

type Random = () => number;

export const POPCORN_TUNING = {
  gravity: 2600,
  riseGravity: 1700,
  jumpSpeed: 720,
  releaseSpeed: 320,
  startSpeed: 300,
  acceleration: 10,
  maxSpeed: 720,
  distancePerPoint: 12,
  referenceWidth: 600,
  slowestPace: 0.7,
  groundOffset: 36,
  ticketSpeedFactor: 1.12,
} as const;

export const POPCORN_UNLOCKS = { reels: 250, doubles: 500, tickets: 800, trios: 1200 } as const;

export const POPCORN_PLAYER = { x: 56, width: 32, height: 38 } as const;

export const POPCORN_OBSTACLE_SIZES: Record<
  PopcornObstacleKind,
  { width: number; height: number }
> = {
  clap: { width: 36, height: 30 },
  cup: { width: 24, height: 40 },
  reels: { width: 30, height: 54 },
  ticket: { width: 30, height: 16 },
};

const GROUP_SPACING = 4;
const TICKET_LIFT = { lowest: 58, range: 14 } as const;
const CHANCES = { ticket: 0.25, double: 0.35, trio: 0.2 } as const;
const HITBOX_INSET = 5;
const OBSTACLE_INSET = 3;
const OFFSCREEN_MARGIN = 20;
const FIRST_GAP_RATIO = 0.6;

function pace(width: number): number {
  return Math.min(1, Math.max(POPCORN_TUNING.slowestPace, width / POPCORN_TUNING.referenceWidth));
}

export function popcornSpeed(elapsed: number, width: number): number {
  const unscaled = Math.min(
    POPCORN_TUNING.startSpeed + POPCORN_TUNING.acceleration * elapsed,
    POPCORN_TUNING.maxSpeed
  );
  return unscaled * pace(width);
}

function groupSize(score: number, random: Random): number {
  if (score < POPCORN_UNLOCKS.doubles || random() >= CHANCES.double) return 1;
  if (score >= POPCORN_UNLOCKS.trios && random() < CHANCES.trio) return 3;
  return 2;
}

function groundKinds(score: number, count: number): PopcornObstacleKind[] {
  if (count > 1 || score < POPCORN_UNLOCKS.reels) return ['clap', 'cup'];
  return ['clap', 'cup', 'reels'];
}

export function spawnObstacleGroup(
  score: number,
  random: Random,
  startX: number
): PopcornObstacle[] {
  if (score >= POPCORN_UNLOCKS.tickets && random() < CHANCES.ticket) {
    const size = POPCORN_OBSTACLE_SIZES.ticket;
    const lift = TICKET_LIFT.lowest + random() * TICKET_LIFT.range;
    return [{ kind: 'ticket', x: startX, ...size, lift }];
  }
  const count = groupSize(score, random);
  const kinds = groundKinds(score, count);
  const kind = kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))] ?? 'clap';
  const size = POPCORN_OBSTACLE_SIZES[kind];
  return Array.from({ length: count }, (_, index) => ({
    kind,
    x: startX + index * (size.width + GROUP_SPACING),
    ...size,
    lift: 0,
  }));
}

function gapAfterGroup(speed: number, score: number, random: Random): number {
  const tightening = Math.min(score / 3000, 0.35);
  return speed * (0.55 - tightening * 0.3) + 110 + random() * speed * (0.7 - tightening);
}

function collides(state: PopcornRunState, obstacle: PopcornObstacle): boolean {
  const left = POPCORN_PLAYER.x + HITBOX_INSET;
  const right = POPCORN_PLAYER.x + POPCORN_PLAYER.width - HITBOX_INSET;
  const top = state.groundY - POPCORN_PLAYER.height + state.y + HITBOX_INSET;
  const bottom = state.groundY + state.y - 2;
  const obstacleBottom = state.groundY - obstacle.lift;
  const obstacleTop = obstacleBottom - obstacle.height + OBSTACLE_INSET;
  return (
    left < obstacle.x + obstacle.width - OBSTACLE_INSET &&
    right > obstacle.x + OBSTACLE_INSET &&
    bottom > obstacleTop &&
    top < obstacleBottom
  );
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
    speed: popcornSpeed(0, width),
    y: 0,
    vy: 0,
    holding: false,
    obstacles: [],
    nextGap: width * FIRST_GAP_RATIO,
  };
}

function moveBucket(state: PopcornRunState, seconds: number) {
  if (state.y === 0 && state.vy === 0) return;
  const rising = state.holding && state.vy < 0;
  state.vy += (rising ? POPCORN_TUNING.riseGravity : POPCORN_TUNING.gravity) * seconds;
  state.y += state.vy * seconds;
  if (state.y >= 0 && state.vy >= 0) {
    state.y = 0;
    state.vy = 0;
  }
}

function moveObstacles(state: PopcornRunState, travelled: number, random: Random) {
  state.nextGap -= travelled;
  if (state.nextGap <= 0) {
    state.obstacles.push(...spawnObstacleGroup(state.score, random, state.width + 10));
    state.nextGap = gapAfterGroup(state.speed, state.score, random);
  }
  for (const obstacle of state.obstacles)
    obstacle.x -=
      obstacle.kind === 'ticket' ? travelled * POPCORN_TUNING.ticketSpeedFactor : travelled;
  state.obstacles = state.obstacles.filter(
    (obstacle) => obstacle.x + obstacle.width > -OFFSCREEN_MARGIN
  );
}

export function createPopcornRun({
  width,
  height,
  random,
}: {
  width: number;
  height: number;
  random: Random;
}): PopcornRun {
  const state = freshState(width, height, 'ready');
  return {
    state,
    press() {
      if (state.phase === 'ready') {
        state.phase = 'play';
        return;
      }
      if (state.phase !== 'play' || state.y !== 0 || state.vy !== 0) return;
      state.vy = -POPCORN_TUNING.jumpSpeed;
      state.holding = true;
    },
    release() {
      state.holding = false;
      state.vy = Math.max(state.vy, -POPCORN_TUNING.releaseSpeed);
    },
    restart() {
      Object.assign(state, freshState(width, height, 'play'));
    },
    step(seconds) {
      if (state.phase !== 'play') return;
      state.elapsed += seconds;
      state.speed = popcornSpeed(state.elapsed, width);
      const travelled = state.speed * seconds;
      state.distance += travelled;
      state.score = Math.floor(state.distance / POPCORN_TUNING.distancePerPoint);
      moveBucket(state, seconds);
      moveObstacles(state, travelled, random);
      if (state.obstacles.some((obstacle) => collides(state, obstacle))) state.phase = 'over';
    },
  };
}
