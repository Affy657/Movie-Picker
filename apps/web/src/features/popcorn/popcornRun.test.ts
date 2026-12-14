import { describe, expect, it } from 'vitest';
import {
  createPopcornRun,
  placeKernel,
  POPCORN_PLAYER,
  POPCORN_STAGES,
  POPCORN_TUNING,
  POPCORN_BONUS_TUNING,
  POPCORN_GENRES,
  POPCORN_UNLOCKS,
  popcornMultiplier,
  popcornSpeed,
  popcornStageAt,
  popcornBonusY,
  popcornGenreOf,
  popcornStagePart,
  POPCORN_ROOMS,
  popcornViewerHeight,
  spawnObstacleGroup,
  type PopcornKernel,
  type PopcornObstacle,
  type PopcornRun,
} from './popcornRun';

const FRAME = 1 / 60;
const TRAILERS_AT = 600;

function sequence(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

function startedRun(random: () => number = () => 0.5, width = 600) {
  const run = createPopcornRun({ width, height: 230, createRandom: () => random });
  run.press();
  run.release();
  return run;
}

function stepFor(run: PopcornRun, seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += FRAME) run.step(FRAME);
}

function highestPoint(run: PopcornRun, holdSeconds: number) {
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

function airTime(run: PopcornRun, dropAfter: number | null) {
  run.press();
  run.release();
  let elapsed = 0;
  do {
    if (dropAfter !== null && elapsed >= dropAfter) run.drop();
    run.step(FRAME);
    elapsed += FRAME;
  } while (run.state.y < 0);
  return elapsed;
}

function obstacleAt(x: number, overrides: Partial<PopcornObstacle> = {}): PopcornObstacle {
  return { kind: 'rope', x, width: 36, height: 30, lift: 0, factor: 1, ...overrides };
}

function kernelAt(x: number, lift: number): PopcornKernel {
  return { x, lift, seed: 0, factor: 1, missed: false };
}

function playerCentreLift() {
  return POPCORN_PLAYER.height / 2;
}

describe('createPopcornRun', () => {
  it('waits for a first press before anything moves', () => {
    const run = createPopcornRun({ width: 600, height: 230, createRandom: () => () => 0.5 });
    run.step(1);
    expect(run.state.phase).toBe('ready');
    expect(run.state.distance).toBe(0);
    run.press();
    expect(run.state.phase).toBe('play');
    expect(run.state.y).toBe(0);
  });

  it('jumps on a press while on the ground and ignores a press high in the air', () => {
    const run = startedRun();
    run.press();
    expect(run.state.vy).toBe(-POPCORN_TUNING.jumpSpeed);
    run.step(FRAME);
    const vyInTheAir = run.state.vy;
    run.press();
    expect(run.state.vy).toBe(vyInTheAir);
  });

  it('jumps higher when the press is held than when it is tapped', () => {
    const tapped = highestPoint(startedRun(), 0);
    const held = highestPoint(startedRun(), 0.4);
    expect(held).toBeGreaterThan(tapped + 50);
    expect(tapped).toBeGreaterThan(POPCORN_PLAYER.height * 0.4);
  });

  it('jumps again on landing when the press came just before touching the ground', () => {
    const run = startedRun();
    run.press();
    run.release();
    while (run.state.vy <= 0 || run.state.y < -8) run.step(FRAME);
    run.press();
    run.release();
    while (run.state.y < 0) run.step(FRAME);
    run.step(FRAME);
    expect(run.state.y).toBeLessThan(0);
    expect(run.state.events.filter((event) => event.type === 'jump')).toHaveLength(2);
  });

  it('ignores a press made long before landing', () => {
    const run = startedRun();
    run.press();
    stepFor(run, 0.2);
    run.release();
    run.press();
    run.release();
    while (run.state.y < 0) run.step(FRAME);
    stepFor(run, 0.1);
    expect(run.state.y).toBe(0);
  });

  it('falls back faster when the player drops mid-air', () => {
    const normal = airTime(startedRun(), null);
    const dropped = airTime(startedRun(), 0.1);
    expect(dropped).toBeLessThan(normal - 0.05);
  });

  it('scores the same points per second on a phone and on a computer', () => {
    const phone = startedRun(() => 0.5, 360);
    const computer = startedRun(() => 0.5, 800);
    phone.state.obstacles = [];
    computer.state.obstacles = [];
    phone.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    computer.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    stepFor(phone, 2);
    stepFor(computer, 2);
    expect(Math.abs(phone.state.score - computer.state.score)).toBeLessThanOrEqual(1);
    expect(phone.state.distance).toBeLessThan(computer.state.distance);
  });

  it('ends the run when the bucket hits an obstacle and freezes the score', () => {
    const run = startedRun();
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    expect(run.state.phase).toBe('over');
    expect(run.state.events.at(-1)?.type).toBe('over');
    const score = run.state.score;
    run.step(1);
    expect(run.state.score).toBe(score);
  });

  it('lets a grounded bucket pass under a paper plane', () => {
    const run = startedRun();
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x, { kind: 'plane', height: 16, lift: 58 }));
    run.step(FRAME);
    expect(run.state.phase).toBe('play');
  });

  it('ends the run when the bucket jumps into a paper plane', () => {
    const run = startedRun();
    run.state.y = -60;
    run.state.vy = -100;
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x, { kind: 'plane', height: 16, lift: 58 }));
    run.step(FRAME);
    expect(run.state.phase).toBe('over');
  });

  it('spawns obstacles ahead and drops them once they leave the screen', () => {
    const run = startedRun();
    stepFor(run, 1.5);
    expect(run.state.obstacles.length).toBeGreaterThan(0);
    for (const obstacle of run.state.obstacles)
      expect(obstacle.x + obstacle.width).toBeGreaterThan(-20);
  });

  it('starts over from zero with a fresh random sequence after a restart', () => {
    let created = 0;
    const run = createPopcornRun({
      width: 600,
      height: 230,
      createRandom: () => {
        created += 1;
        return () => 0.5;
      },
    });
    run.press();
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    run.restart();
    expect(run.state).toMatchObject({
      phase: 'play',
      score: 0,
      distance: 0,
      elapsed: 0,
      y: 0,
      streak: 0,
    });
    expect(run.state.obstacles).toEqual([]);
    expect(created).toBe(2);
  });

  it('plays the same obstacles for two runs that share a seed, whatever the screen', () => {
    const kinds = (width: number) => {
      let seed = 7;
      const seeded = () => () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const run = createPopcornRun({ width, height: 230, createRandom: seeded });
      run.press();
      run.release();
      const seen: string[] = [];
      for (let elapsed = 0; elapsed < 20; elapsed += FRAME) {
        const before = run.state.obstacles.length;
        run.step(FRAME);
        if (run.state.phase === 'over') run.state.phase = 'play';
        for (const obstacle of run.state.obstacles.slice(before)) seen.push(obstacle.kind);
      }
      return seen;
    };
    expect(kinds(360).slice(0, 12)).toEqual(kinds(800).slice(0, 12));
  });

  it('keeps the course identical whatever the kernels caught and the frame rate', () => {
    const groups = ({ bonus, frame }: { bonus: number; frame: number }) => {
      let seed = 11;
      const seeded = () => () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const run = createPopcornRun({ width: 600, height: 230, createRandom: seeded });
      run.press();
      run.release();
      const known = new Set<PopcornObstacle>();
      const seen: string[] = [];
      for (let elapsed = 0; elapsed < 60; elapsed += frame) {
        run.state.bonus = bonus;
        run.step(frame);
        if (run.state.phase === 'over') run.state.phase = 'play';
        for (const obstacle of run.state.obstacles) {
          if (known.has(obstacle)) continue;
          known.add(obstacle);
          const place = Math.round((obstacle.x + run.state.distance) / 2);
          seen.push(obstacle.factor === 1 ? `${obstacle.kind}@${place}` : obstacle.kind);
        }
      }
      return seen;
    };
    const plain = groups({ bonus: 0, frame: FRAME });
    expect(plain.length).toBeGreaterThan(20);
    expect(groups({ bonus: 3000, frame: FRAME }).slice(0, 20)).toEqual(plain.slice(0, 20));
    expect(groups({ bonus: 0, frame: 1 / 30 }).slice(0, 20)).toEqual(plain.slice(0, 20));
  });

  it('announces each stage of the screening as the score reaches it', () => {
    const run = startedRun();
    run.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    run.state.distance = TRAILERS_AT * POPCORN_TUNING.distancePerPoint - 1;
    run.step(FRAME);
    expect(run.state.stage).toBe(1);
    expect(run.state.events).toContainEqual({ type: 'stage', stage: 1 });
  });
});

describe('pause', () => {
  it('stops everything until the player presses, then counts down before going on', () => {
    const run = startedRun();
    stepFor(run, 0.5);
    run.pause();
    const distance = run.state.distance;
    stepFor(run, 1);
    expect(run.state.phase).toBe('pause');
    expect(run.state.distance).toBe(distance);
    run.press();
    expect(run.state.phase).toBe('resume');
    stepFor(run, 0.5);
    expect(run.state.distance).toBe(distance);
    stepFor(run, 0.7);
    expect(run.state.phase).toBe('play');
  });

  it('does nothing before the run starts or after it ends', () => {
    const ready = createPopcornRun({ width: 600, height: 230, createRandom: () => () => 0.5 });
    ready.pause();
    expect(ready.state.phase).toBe('ready');
    const over = startedRun();
    over.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    over.step(FRAME);
    over.pause();
    expect(over.state.phase).toBe('over');
  });
});

describe('golden kernels', () => {
  it('adds points with a multiplier that grows with the streak', () => {
    expect([0, 1, 2, 3, 5, 6, 9, 20].map(popcornMultiplier)).toEqual([1, 1, 1, 2, 2, 3, 4, 4]);
    const run = startedRun();
    run.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    run.state.streak = 3;
    run.state.kernels.push(
      kernelAt(POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2, playerCentreLift())
    );
    run.step(FRAME);
    expect(run.state.bonus).toBe(POPCORN_TUNING.kernelPoints * 2);
    expect(run.state.streak).toBe(4);
    expect(run.state.kernels).toEqual([]);
    expect(run.state.events).toContainEqual(
      expect.objectContaining({ type: 'pickup', points: POPCORN_TUNING.kernelPoints * 2 })
    );
  });

  it('breaks the streak when a kernel goes past the bucket', () => {
    const run = startedRun();
    run.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    run.state.streak = 5;
    run.state.kernels.push(kernelAt(POPCORN_PLAYER.x - 12, 140));
    run.step(FRAME);
    expect(run.state.streak).toBe(0);
    expect(run.state.events).toContainEqual({ type: 'streakLost' });
  });

  it('floats above a ground obstacle, never in an empty gap', () => {
    const group = [obstacleAt(600), obstacleAt(640)];
    for (const roll of [0, 0.5, 0.99]) {
      const kernel = placeKernel(group, () => roll) as PopcornKernel;
      expect(kernel.x).toBeCloseTo(600 + (36 * 2 + 4) / 2, 0);
      expect(kernel.lift).toBeGreaterThan(30 + 20);
      expect(kernel.lift).toBeLessThanOrEqual(POPCORN_TUNING.kernelHighest);
    }
  });

  it('sits low under a paper plane and travels with it', () => {
    const plane = obstacleAt(600, {
      kind: 'plane',
      width: 30,
      height: 16,
      lift: 58,
      factor: 1.12,
    });
    const kernel = placeKernel([plane], () => 0.5) as PopcornKernel;
    expect(kernel.x).toBe(615);
    expect(kernel.lift).toBeLessThan(plane.lift - 20);
    expect(kernel.factor).toBe(1.12);
  });
});

describe('popcornSpeed', () => {
  it('keeps speeding up for minutes before reaching the maximum', () => {
    expect(popcornSpeed(0, 600)).toBe(POPCORN_TUNING.startSpeed);
    expect(popcornSpeed(60, 600)).toBeGreaterThan(popcornSpeed(42, 600));
    expect(popcornSpeed(120, 600)).toBeGreaterThan(popcornSpeed(60, 600) + 100);
    expect(popcornSpeed(110, 600)).toBeLessThan(POPCORN_TUNING.maxSpeed);
    expect(popcornSpeed(150, 600)).toBe(POPCORN_TUNING.maxSpeed);
  });

  it('stops speeding up where a player can still hold on for minutes', () => {
    expect(POPCORN_TUNING.maxSpeed).toBeGreaterThanOrEqual(900);
    expect(POPCORN_TUNING.maxSpeed).toBeLessThanOrEqual(950);
  });

  it('runs slower on a narrow screen', () => {
    expect(popcornSpeed(0, 340)).toBeLessThan(POPCORN_TUNING.startSpeed);
    expect(popcornSpeed(600, 340)).toBeLessThan(POPCORN_TUNING.maxSpeed);
    expect(popcornSpeed(0, 900)).toBe(POPCORN_TUNING.startSpeed);
  });
});

describe('popcornStageAt', () => {
  it('follows the screening from the lobby to the credits', () => {
    expect(popcornStageAt(TRAILERS_AT)).toBe(1);
    expect([0, 599, 600, 1999, 2000, 4999, 5000, 8000, 9499].map(popcornStageAt)).toEqual([
      0, 0, 1, 1, 2, 2, 3, 4, 4,
    ]);
  });

  it('moves to the next room for a new film once the credits are over', () => {
    const placeAt = (points: number) => {
      const stage = POPCORN_STAGES[popcornStageAt(points)];
      return [stage?.id, POPCORN_ROOMS[stage?.room ?? -1], stage?.film];
    };
    expect(placeAt(0)).toEqual(['lobby', 'blue', 0]);
    expect(placeAt(8000)).toEqual(['credits', 'blue', 0]);
    expect(placeAt(9500)).toEqual(['feature', 'palace', 1]);
    expect(placeAt(13500)).toEqual(['finale', 'palace', 1]);
    expect(placeAt(16000)).toEqual(['credits', 'palace', 1]);
    expect(placeAt(17500)).toEqual(['feature', 'open', 2]);
    expect(placeAt(25500)).toEqual(['feature', 'blue', 3]);
    expect(placeAt(400000)[0]).toBeDefined();
  });

  it('names the part of the show the same way in every room', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(popcornStagePart)).toEqual([0, 1, 2, 3, 4, 2, 3, 4, 2]);
  });

  it('keeps the room softly lit while the film plays', () => {
    for (const stage of POPCORN_STAGES.filter(({ id }) => id === 'feature' || id === 'finale'))
      expect(stage.light).toBeGreaterThanOrEqual(0.2);
  });

  it('keeps the lobby short and gives the trailers time to play every cut', () => {
    const reachedAt = (points: number) => {
      let distance = 0;
      for (let step = 1; ; step++) {
        const elapsed = step / 100;
        distance += popcornSpeed(elapsed, POPCORN_TUNING.referenceWidth) / 100;
        if (distance / POPCORN_TUNING.distancePerPoint >= points) return elapsed;
      }
    };
    const trailersAt = POPCORN_STAGES[1]?.at ?? 0;
    const featureAt = POPCORN_STAGES[2]?.at ?? 0;
    expect(reachedAt(trailersAt)).toBeLessThan(21);
    expect(reachedAt(featureAt) - reachedAt(trailersAt)).toBeGreaterThan(28);
  });
});

describe('popcornViewerHeight', () => {
  it('stands up as the viewer gets closer', () => {
    const far = popcornViewerHeight(600, 600);
    const mid = popcornViewerHeight(300, 600);
    const near = popcornViewerHeight(100, 600);
    expect(far).toBeLessThan(mid);
    expect(mid).toBeLessThan(near);
    expect(near).toBe(popcornViewerHeight(-50, 600));
  });
});

describe('spawnObstacleGroup', () => {
  it('only throws rope barriers and cups at the start', () => {
    expect(spawnObstacleGroup(0, () => 0, 600).map((o) => o.kind)).toEqual(['rope']);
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

  it('throws paper planes once the score unlocks them', () => {
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.planes - 1, () => 0, 600).at(0)?.kind).not.toBe(
      'plane'
    );
    const [plane] = spawnObstacleGroup(POPCORN_UNLOCKS.planes, () => 0, 600) as [PopcornObstacle];
    expect(plane.kind).toBe('plane');
    expect(plane.lift).toBeGreaterThan(POPCORN_PLAYER.height);
    expect(plane.factor).toBeGreaterThan(1);
  });

  it('throws obstacles in threes once the score unlocks trios', () => {
    const group = spawnObstacleGroup(POPCORN_UNLOCKS.trios, sequence([0.5, 0, 0, 0]), 600);
    expect(group.map((o) => o.kind)).toEqual(['rope', 'rope', 'rope']);
  });

  it('sends a viewer who stands up once the score unlocks viewers', () => {
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.viewers - 1, () => 0.25, 600).at(0)?.kind).not.toBe(
      'viewer'
    );
    expect(
      spawnObstacleGroup(POPCORN_UNLOCKS.viewers, sequence([0.25, 0.9]), 600).map((o) => o.kind)
    ).toEqual(['viewer']);
  });

  it('sometimes sends two viewers who stand up together, each in another colour', () => {
    const group = spawnObstacleGroup(POPCORN_UNLOCKS.viewers, sequence([0.25, 0, 0.5]), 600);
    expect(group.map((o) => o.kind)).toEqual(['viewer', 'viewer']);
    const [first, second] = group as [PopcornObstacle, PopcornObstacle];
    expect(second.x).toBeGreaterThan(first.x + first.width);
    expect(second.look).not.toBe(first.look);
  });

  it('only sends three viewers in a row once the score unlocks them', () => {
    const roll = () => sequence([0.25, 0, 0, 0]);
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.viewerTrios - 1, roll(), 600)).toHaveLength(2);
    const trio = spawnObstacleGroup(POPCORN_UNLOCKS.viewerTrios, roll(), 600);
    expect(trio.map((o) => o.look)).toEqual([0, 1, 2]);
  });

  it('throws pairs of reels once the score unlocks them', () => {
    const roll = sequence([0.5, 0, 0.9, 0.1, 0]);
    expect(spawnObstacleGroup(POPCORN_UNLOCKS.pairs, roll, 600).map((o) => o.kind)).toEqual([
      'reels',
      'reels',
    ]);
  });

  it('starts every group just past the right edge', () => {
    for (const obstacle of spawnObstacleGroup(0, () => 0.5, 600))
      expect(obstacle.x).toBeGreaterThanOrEqual(600);
  });
});

describe('film genre', () => {
  it('draws a different first film from one run to the next', () => {
    const firsts = [0, 0.2, 0.4, 0.6, 0.8, 0.99].map((value) =>
      popcornGenreOf(startedRun(() => value).state, 0)
    );
    expect(new Set(firsts).size).toBeGreaterThan(2);
  });

  it('shows every film once before one comes back', () => {
    const { state } = startedRun(() => 0.37);
    const films = POPCORN_STAGES.filter((stage) => stage.id === 'feature')
      .slice(0, POPCORN_GENRES.length)
      .map((stage) => popcornGenreOf(state, POPCORN_STAGES.indexOf(stage)));
    expect(new Set(films).size).toBe(POPCORN_GENRES.length);
  });

  it('keeps the film on the screen from its start to its credits', () => {
    const { state } = startedRun(() => 0.37);
    const film = [9500, 13500, 16000].map((points) =>
      popcornGenreOf(state, popcornStageAt(points))
    );
    expect(new Set(film).size).toBe(1);
    expect(popcornGenreOf(state, popcornStageAt(17500))).not.toBe(film[0]);
  });
});

describe('kernel counters', () => {
  it('counts the kernels caught and remembers the longest streak', () => {
    const run = startedRun();
    run.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    run.state.streak = 4;
    run.state.bestStreak = 4;
    run.state.kernels.push(
      kernelAt(POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2, playerCentreLift())
    );
    run.step(FRAME);
    expect(run.state.kernelsCaught).toBe(1);
    expect(run.state.bestStreak).toBe(5);
  });
});

describe('bonuses', () => {
  function bonusAtBucket(run: PopcornRun, kind: 'vip' | 'magnet') {
    run.state.nextSpawnAt = Number.POSITIVE_INFINITY;
    const bonus = {
      kind,
      x: POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2,
      lift: 0,
      seed: 0,
      factor: 1,
    };
    bonus.lift = run.state.groundY - popcornBonusY(run.state, bonus) + playerCentreLift();
    run.state.bonuses.push(bonus);
  }

  it('never appears before the score reaches the first bonus', () => {
    const run = startedRun(() => 0);
    run.state.distance = (POPCORN_BONUS_TUNING.from - 50) * POPCORN_TUNING.distancePerPoint;
    run.state.nextSpawnAt = run.state.distance;
    run.step(FRAME);
    expect(run.state.bonuses).toEqual([]);
    expect(run.state.kernels).not.toEqual([]);
  });

  it('takes the place of a kernel, then waits a long while before the next one', () => {
    const run = startedRun(() => 0);
    run.state.distance = POPCORN_BONUS_TUNING.from * POPCORN_TUNING.distancePerPoint;
    run.state.nextSpawnAt = run.state.distance;
    run.step(FRAME);
    expect(run.state.bonuses).toHaveLength(1);
    expect(run.state.kernels).toEqual([]);
    run.state.bonuses = [];
    run.state.nextSpawnAt = run.state.distance;
    run.step(FRAME);
    expect(run.state.bonuses).toEqual([]);
  });

  it('lets the VIP ticket take one hit for the bucket, then wears off after a while', () => {
    const run = startedRun();
    bonusAtBucket(run, 'vip');
    run.step(FRAME);
    expect(run.state.shieldLeft).toBe(POPCORN_BONUS_TUNING.shieldSeconds);
    expect(run.state.events).toContainEqual(
      expect.objectContaining({ type: 'bonus', kind: 'vip' })
    );
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    expect(run.state.phase).toBe('play');
    expect(run.state.shieldLeft).toBe(0);
    expect(run.state.obstacles).toEqual([]);
    expect(run.state.events).toContainEqual(expect.objectContaining({ type: 'shieldUsed' }));
    stepFor(run, POPCORN_BONUS_TUNING.guardSeconds + 0.1);
    run.state.obstacles.push(obstacleAt(POPCORN_PLAYER.x + 4));
    run.step(FRAME);
    expect(run.state.phase).toBe('over');
  });

  it('lets an unused VIP ticket expire', () => {
    const run = startedRun();
    bonusAtBucket(run, 'vip');
    run.step(FRAME);
    stepFor(run, POPCORN_BONUS_TUNING.shieldSeconds + 0.1);
    expect(run.state.shieldLeft).toBe(0);
    expect(run.state.events).toContainEqual({ type: 'powerEnded' });
  });

  it('pulls the nearby kernels towards the bucket while the magnet lasts', () => {
    const run = startedRun();
    bonusAtBucket(run, 'magnet');
    run.step(FRAME);
    expect(run.state.magnetLeft).toBe(POPCORN_BONUS_TUNING.magnetSeconds);
    run.state.kernels.push(kernelAt(POPCORN_PLAYER.x + 150, 120));
    stepFor(run, 0.4);
    expect(run.state.kernelsCaught).toBe(1);
  });
});
