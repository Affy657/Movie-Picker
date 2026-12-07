import { describe, expect, it } from 'vitest';
import {
  createPopcornRun,
  POPCORN_PLAYER,
  POPCORN_TUNING,
  POPCORN_UNLOCKS,
  popcornSpeed,
  spawnObstacleGroup,
  type PopcornObstacle,
} from './popcornRun';

const FRAME = 1 / 60;

function sequence(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

function startedRun(random: () => number = () => 0.5) {
  const run = createPopcornRun({ width: 600, height: 230, random });
  run.press();
  return run;
}

function stepFor(run: ReturnType<typeof createPopcornRun>, seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) run.step(FRAME);
}

function highestPoint(run: ReturnType<typeof createPopcornRun>, holdSeconds: number) {
  run.press();
  let apex = 0;
  let elapsed = 0;
  do {
    if (elapsed >= holdSeconds) run.release();
    run.step(FRAME);
    elapsed += FRAME;
    apex = Math.min(apex, run.state.y);
  } while (run.state.y < 0);
  return -apex;
}

function obstacleAt(x: number, overrides: Partial<PopcornObstacle> = {}): PopcornObstacle {
  return { kind: 'clap', x, width: 36, height: 30, lift: 0, ...overrides };
}

describe('createPopcornRun', () => {
  it('waits for a first press before anything moves', () => {
    const run = createPopcornRun({ width: 600, height: 230, random: () => 0.5 });
    run.step(1);
    expect(run.state.phase).toBe('ready');
    expect(run.state.distance).toBe(0);
    run.press();
    expect(run.state.phase).toBe('play');
    expect(run.state.y).toBe(0);
  });

  it('jumps on a press while on the ground and ignores a press in the air', () => {
    const run = startedRun();
    run.press();
    expect(run.state.vy).toBe(-POPCORN_TUNING.jumpSpeed);
    run.step(FRAME);
    const vyInTheAir = run.state.vy;
    run.press();
    expect(run.state.vy).toBe(vyInTheAir);
  });

  it('keeps a fresh jump through a frame that lasts no time', () => {
    const run = startedRun();
    run.press();
    run.step(0);
    expect(run.state.vy).toBe(-POPCORN_TUNING.jumpSpeed);
  });

  it('jumps higher when the press is held than when it is tapped', () => {
    const tapped = highestPoint(startedRun(), 0);
    const held = highestPoint(startedRun(), 0.4);
    expect(held).toBeGreaterThan(tapped + 50);
    expect(tapped).toBeGreaterThan(POPCORN_PLAYER.height * 0.4);
  });

  it('lands back on the ground and can jump again', () => {
    const run = startedRun();
    highestPoint(run, 0.1);
    expect(run.state.y).toBe(0);
    expect(run.state.vy).toBe(0);
    run.press();
    expect(run.state.vy).toBe(-POPCORN_TUNING.jumpSpeed);
  });

  it('scores the distance travelled', () => {
    const run = startedRun();
    run.step(1);
    expect(run.state.score).toBe(Math.floor(run.state.distance / POPCORN_TUNING.distancePerPoint));
    expect(run.state.score).toBeGreaterThan(20);
  });

  it('ends the run when the bucket hits an obstacle', () => {
    const run = startedRun();
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    expect(run.state.phase).toBe('over');
    const score = run.state.score;
    run.step(1);
    expect(run.state.score).toBe(score);
  });

  it('lets a grounded bucket pass under a flying ticket', () => {
    const run = startedRun();
    run.state.obstacles.push(
      obstacleAt(POPCORN_PLAYER.x, { kind: 'ticket', height: 16, lift: 58 })
    );
    run.step(FRAME);
    expect(run.state.phase).toBe('play');
  });

  it('ends the run when the bucket jumps into a flying ticket', () => {
    const run = startedRun();
    run.state.y = -60;
    run.state.vy = -100;
    run.state.obstacles.push(
      obstacleAt(POPCORN_PLAYER.x, { kind: 'ticket', height: 16, lift: 58 })
    );
    run.step(FRAME);
    expect(run.state.phase).toBe('over');
  });

  it('spawns obstacles ahead and drops them once they leave the screen', () => {
    const run = startedRun(() => 0.5);
    stepFor(run, 1.5);
    expect(run.state.obstacles.length).toBeGreaterThan(0);
    for (const obstacle of run.state.obstacles)
      expect(obstacle.x + obstacle.width).toBeGreaterThan(-20);
  });

  it('starts over from zero after a restart', () => {
    const run = startedRun();
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    run.restart();
    expect(run.state).toMatchObject({ phase: 'play', score: 0, distance: 0, elapsed: 0, y: 0 });
    expect(run.state.obstacles).toEqual([]);
  });

  it('places the ground near the bottom of the screen', () => {
    const run = createPopcornRun({ width: 600, height: 230, random: () => 0.5 });
    expect(run.state.groundY).toBeLessThan(230);
    expect(run.state.groundY).toBeGreaterThan(230 - 60);
  });
});

describe('popcornSpeed', () => {
  it('speeds up over time until it reaches the maximum', () => {
    expect(popcornSpeed(0, 600)).toBe(POPCORN_TUNING.startSpeed);
    expect(popcornSpeed(10, 600)).toBeGreaterThan(popcornSpeed(5, 600));
    expect(popcornSpeed(600, 600)).toBe(POPCORN_TUNING.maxSpeed);
  });

  it('runs slower on a narrow screen', () => {
    expect(popcornSpeed(0, 340)).toBeLessThan(POPCORN_TUNING.startSpeed);
    expect(popcornSpeed(600, 340)).toBeLessThan(POPCORN_TUNING.maxSpeed);
    expect(popcornSpeed(0, 900)).toBe(POPCORN_TUNING.startSpeed);
  });
});

describe('spawnObstacleGroup', () => {
  it('only throws claps and cups at the start', () => {
    expect(spawnObstacleGroup(0, () => 0, 600).map((o) => o.kind)).toEqual(['clap']);
    expect(spawnObstacleGroup(0, () => 0.99, 600).map((o) => o.kind)).toEqual(['cup']);
  });

  it('adds stacks of reels once the score unlocks them', () => {
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.reels - 1, () => 0.99, 600).at(0)?.kind).toBe('cup');
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.reels, () => 0.99, 600).at(0)?.kind).toBe('reels');
  });

  it('throws obstacles in pairs once the score unlocks doubles', () => {
    const before = spawnObstacleGroup(POPCORN_UNLOCKS.doubles - 1, () => 0, 600);
    const after = spawnObstacleGroup(POPCORN_UNLOCKS.doubles, () => 0, 600);
    expect(before).toHaveLength(1);
    expect(after).toHaveLength(2);
    const [first, second] = after as [PopcornObstacle, PopcornObstacle];
    expect(second.x).toBeGreaterThan(first.x + first.width);
  });

  it('throws flying tickets once the score unlocks them', () => {
    const [ticket] = spawnObstacleGroup(POPCORN_UNLOCKS.tickets, () => 0, 600) as [PopcornObstacle];
    expect(ticket.kind).toBe('ticket');
    expect(ticket.lift).toBeGreaterThan(POPCORN_PLAYER.height);
  });

  it('throws obstacles in threes once the score unlocks trios', () => {
    const group = spawnObstacleGroup(POPCORN_UNLOCKS.trios, sequence([0.5, 0, 0, 0]), 600);
    expect(group.map((o) => o.kind)).toEqual(['clap', 'clap', 'clap']);
  });

  it('starts every group just past the right edge', () => {
    for (const obstacle of spawnObstacleGroup(0, () => 0.5, 600))
      expect(obstacle.x).toBeGreaterThanOrEqual(600);
  });
});
