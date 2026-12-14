import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPopcornRun,
  popcornStageAt,
  type PopcornObstacle,
  type PopcornRunState,
} from './popcornRun';
import { createPopcornTints } from './popcornTint';
import {
  drawPopcornRun,
  popcornCounter,
  type PopcornLabels,
  type PopcornScene,
} from './drawPopcornRun';
import { createPopcornEffects } from './popcornEffects';
import { cachedPopcornLayers, directPopcornLayers } from './popcornLayers';
import {
  POPCORN_HALL_TOKENS,
  POPCORN_PAINT_TOKENS,
  POPCORN_PALETTE_TOKENS,
  readPopcornPalette,
  readPopcornSkinPalette,
} from './popcornPalette';

type Call = { name: string; args: unknown[] };

type Box = { left: number; right: number; bottom: number };

const GLYPH_WIDTH = 8;

function recordingContext() {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {
    globalAlpha: 1,
    measureText: (text: string) => ({ width: text.length * GLYPH_WIDTH }),
  };
  const context = new Proxy(target, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient')
        return (...args: unknown[]) => {
          calls.push({ name: key, args });
          return gradient;
        };
      return (...args: unknown[]) => {
        calls.push({ name: key, args });
      };
    },
    set(store, key: string, value) {
      store[key] = value;
      if (key === 'fillStyle') calls.push({ name: 'fillStyle', args: [value] });
      return true;
    },
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

function texts(calls: Call[]): string[] {
  return calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
}

const labels: PopcornLabels = {
  best: 'Record',
  start: 'Espace pour commencer',
  replay: 'Espace pour rejouer',
  resume: 'Espace pour reprendre',
  pause: 'Pause',
  over: 'Fin de la séance',
  newBest: 'Nouveau record',
  behindBest: (points) => `À ${points} points de votre record`,
  equalBest: 'Égal à votre record',
  streak: (multiplier) => `Série x${multiplier}`,
  passed: (name) => `Vous passez devant ${name}`,
  stages: {
    lobby: 'Le hall',
    trailers: 'Les bandes-annonces',
    feature: 'Le film',
    finale: 'Le grand final',
    credits: 'Générique',
  },
  feature: (genre) => `Le film : ${genre}`,
  genres: {
    adventure: 'aventure',
    western: 'western',
    horror: 'horreur',
    scifi: 'science-fiction',
    saga: 'saga spatiale',
    pirates: 'pirates',
    dinosaurs: 'dinosaures',
    noir: 'film noir',
    romance: 'romance',
  },
  stats: {
    kernels: (count) => (count > 1 ? 'pop-corns' : 'pop-corn'),
    bestStreak: 'meilleure série',
    reached: 'partie atteinte',
  },
  bonuses: { vip: 'Ticket VIP', magnet: 'Aimant' },
  crawl: {
    intro: 'Il y a bien longtemps',
    episode: 'ÉPISODE XII',
    title: 'LE RETOUR',
    text: 'Un pot.',
  },
};

function scene(overrides: Partial<PopcornScene> = {}): PopcornScene {
  const root = document.documentElement;
  return {
    palette: readPopcornPalette(root),
    skin: readPopcornSkinPalette('classic', root),
    fonts: { body: 'Overpass', mono: 'Overpass Mono' },
    labels,
    best: 0,
    newBest: false,
    passed: null,
    effects: createPopcornEffects(),
    layers: directPopcornLayers(),
    rooms: directPopcornLayers(),
    tints: createPopcornTints(() => ({ getContext: () => null }) as unknown as HTMLCanvasElement),
    view: { width: 560, height: 230, scale: 1 },
    ...overrides,
  };
}

function stateWith(overrides: Partial<PopcornRunState>): PopcornRunState {
  const run = createPopcornRun({ width: 560, height: 230, createRandom: () => () => 0.5 });
  return Object.assign(run.state, overrides);
}

function overScene(overrides: Partial<PopcornScene> = {}): PopcornScene {
  return scene({ effects: { ...createPopcornEffects(), deathTime: 1 }, ...overrides });
}

function obstacle(
  kind: PopcornObstacle['kind'],
  x: number,
  height: number,
  lift = 0
): PopcornObstacle {
  return { kind, x, width: 30, height, lift, factor: 1 };
}

beforeEach(() => {
  vi.stubGlobal(
    'Path2D',
    class {
      constructor(public readonly path?: string) {}
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('drawPopcornRun', () => {
  it('invites to start before the first press', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({}), scene());
    expect(texts(calls)).toContain(labels.start);
  });

  it('shows the score on five digits and hides an empty record', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', score: 75 }), scene());
    expect(texts(calls)).toContain('00075');
    expect(texts(calls).some((text) => text.startsWith(labels.best))).toBe(false);
  });

  it('shows the record', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', score: 75 }), scene({ best: 1240 }));
    expect(texts(calls)).toContain(`${labels.best} 01240`);
  });

  it('waits for the bucket to fall before covering the room', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'over', score: 42 }), scene());
    expect(texts(calls)).not.toContain(labels.over);
  });

  it.each([
    [{ newBest: true, best: 1385 }, labels.newBest],
    [{ best: 1500 }, 'À 115 points de votre record'],
    [{ best: 1385 }, labels.equalBest],
  ])('sums up the run against the record once it is over (%o)', (flags, line) => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'over', score: 1385 }), overScene(flags));
    expect(texts(calls)).toEqual(
      expect.arrayContaining([labels.over, '01385', line, labels.replay])
    );
  });

  it('counts the popcorn caught, the best streak and the part of the show reached', () => {
    const { context, calls } = recordingContext();
    const state = stateWith({
      phase: 'over',
      score: 2600,
      kernelsCaught: 12,
      bestStreak: 7,
      genres: ['western'],
    });
    drawPopcornRun(context, state, overScene({ best: 3000 }));
    expect(texts(calls)).toEqual(
      expect.arrayContaining([
        '12',
        'pop-corns',
        '7',
        labels.stats.bestStreak,
        labels.stages.feature,
        labels.stats.reached,
      ])
    );
  });

  it('says pop-corn in the singular for a single one', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 40, kernelsCaught: 1 }),
      overScene({ best: 100 })
    );
    expect(texts(calls)).toContain('pop-corn');
  });

  it('names the bonus just caught, and hides the banner once the run is over', () => {
    const effects = { ...createPopcornEffects(), banner: { kind: 'vip' as const, life: 1 } };
    const playing = recordingContext();
    drawPopcornRun(playing.context, stateWith({ phase: 'play' }), scene({ effects }));
    expect(texts(playing.calls)).toContain(labels.bonuses.vip);
    const over = recordingContext();
    drawPopcornRun(over.context, stateWith({ phase: 'over' }), scene({ effects }));
    expect(texts(over.calls)).not.toContain(labels.bonuses.vip);
  });

  it('draws the bonuses, the halo of the VIP ticket and a ring for each running power', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({
        phase: 'play',
        shieldLeft: 10,
        magnetLeft: 5,
        bonuses: [{ kind: 'magnet', x: 300, lift: 60, seed: 0, factor: 1 }],
      }),
      scene()
    );
    const rings = calls.filter((call) => call.name === 'arc' && call.args[2] === 14);
    expect(rings).toHaveLength(2);
    expect(calls.filter((call) => call.name === 'ellipse').length).toBeGreaterThan(1);
  });

  it('names the friend the run just overtook', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 900 }),
      overScene({ passed: 'Hugo' })
    );
    expect(texts(calls)).toContain('Vous passez devant Hugo');
  });

  it('shortens a long friend name so it stays inside the screen', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 900 }),
      overScene({ passed: 'Marie-Charlotte de La Tour du Pin' })
    );
    expect(texts(calls)).toContain('Vous passez devant Marie-Charlotte de…');
  });

  it('shortens the friend name further on a narrow phone', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 900, width: 600 }),
      overScene({
        passed: 'Marie-Charlotte de La Tour du Pin',
        view: { width: 280, height: 112, scale: 280 / 600 },
      })
    );
    const line = texts(calls).find((text) => text.startsWith('Vous passez devant'));
    expect(line).toMatch(/^Vous passez devant Marie.*…$/);
    expect((line ?? '').length * GLYPH_WIDTH).toBeLessThanOrEqual(280 - 48);
  });

  it('shows the pause and then counts down before the run goes on', () => {
    const paused = recordingContext();
    drawPopcornRun(paused.context, stateWith({ phase: 'pause' }), scene());
    expect(texts(paused.calls)).toEqual(expect.arrayContaining([labels.pause, labels.resume]));
    const resuming = recordingContext();
    drawPopcornRun(resuming.context, stateWith({ phase: 'resume', resumeLeft: 0.9 }), scene());
    expect(texts(resuming.calls)).toContain('3');
  });

  it('shows the streak multiplier while the kernels keep coming', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', streak: 6 }), scene());
    expect(texts(calls)).toContain('Série x3');
  });

  it('outlines the counters so they stay readable over the light of a wall lamp', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'play', score: 120, streak: 6 }),
      scene({ best: 900 })
    );
    const outlined = calls.filter((call) => call.name === 'strokeText').map((call) => call.args[0]);
    expect(outlined).toEqual(expect.arrayContaining(['00120', 'Record 00900', 'Série x3']));
  });

  it('names the part of the show that just started', () => {
    const { context, calls } = recordingContext();
    const effects = { ...createPopcornEffects(), stageTo: 2, stageShownAt: 0, clock: 1 };
    drawPopcornRun(context, stateWith({ phase: 'play', genres: ['noir'] }), scene({ effects }));
    expect(texts(calls)).toContain('Le film : film noir');
  });

  it('shows the points of a kernel that was just caught', () => {
    const { context, calls } = recordingContext();
    const effects = {
      ...createPopcornEffects(),
      popups: [{ x: 100, y: 80, points: 50, life: 0.5 }],
    };
    drawPopcornRun(context, stateWith({ phase: 'play' }), scene({ effects }));
    expect(texts(calls)).toContain('+50');
  });

  it('draws the room smaller on a phone and keeps the counters at the size of the screen', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'play', score: 120, width: 600, height: 240 }),
      scene({ view: { width: 390, height: 156, scale: 0.65 } })
    );
    expect(calls).toContainEqual({ name: 'scale', args: [0.65, 0.65] });
    const counter = calls.find((call) => call.name === 'fillText' && call.args[0] === '00120');
    expect(counter?.args[1]).toBe(390 - 14);
  });

  it('shrinks the end of run summary to fit a short screen', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 900, width: 600, height: 300 }),
      overScene({ view: { width: 320, height: 160, scale: 320 / 600 } })
    );
    const fit = calls.filter((call) => call.name === 'scale').at(-1);
    expect(fit?.args[0]).toBeCloseTo(160 / 174);
    expect(texts(calls)).toContain(labels.replay);
  });

  it('shows the points of a kernel where the kernel was, on a phone too', () => {
    const { context, calls } = recordingContext();
    const effects = {
      ...createPopcornEffects(),
      popups: [{ x: 100, y: 80, points: 50, life: 0.5 }],
    };
    drawPopcornRun(
      context,
      stateWith({ phase: 'play', width: 600, height: 240 }),
      scene({ effects, view: { width: 300, height: 120, scale: 0.5 } })
    );
    expect(calls).toContainEqual({ name: 'fillText', args: ['+50', 50, 40] });
  });

  it('blinks the counter right after each thousand points', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', score: 1000, elapsed: 0 }), scene());
    expect(texts(calls)).not.toContain('01000');
  });

  it('draws every kind of obstacle, a kernel and a bucket in the air', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({
        phase: 'play',
        y: -40,
        obstacles: [
          obstacle('rope', 120, 30),
          obstacle('cup', 200, 40),
          obstacle('reels', 260, 54),
          obstacle('viewer', 320, 52),
          obstacle('plane', 400, 16, 60),
        ],
        kernels: [{ x: 330, lift: 90, seed: 0, factor: 1, missed: false }],
      }),
      scene()
    );
    expect(calls.filter((call) => call.name === 'arc').length).toBeGreaterThan(30);
    expect(calls.filter((call) => call.name === 'quadraticCurveTo').length).toBeGreaterThan(5);
    expect(calls.some((call) => call.name === 'setLineDash')).toBe(true);
  });

  it('copies the still parts of the room, the obstacles and the kernels from layers painted once', () => {
    const layerContexts: CanvasRenderingContext2D[] = [];
    const layers = cachedPopcornLayers(2, () => {
      const { context } = recordingContext();
      layerContexts.push(context);
      return { getContext: () => context } as unknown as HTMLCanvasElement;
    });
    const busy = () =>
      stateWith({
        phase: 'play',
        obstacles: [
          obstacle('rope', 120, 30),
          obstacle('cup', 200, 40),
          obstacle('reels', 260, 54),
        ],
        kernels: [{ x: 330, lift: 90, seed: 0, factor: 1, missed: false }],
      });
    const first = recordingContext();
    drawPopcornRun(first.context, busy(), scene({ layers, rooms: layers }));
    const painted = layerContexts.length;
    const second = recordingContext();
    drawPopcornRun(second.context, busy(), scene({ layers, rooms: layers }));
    const direct = recordingContext();
    drawPopcornRun(direct.context, busy(), scene());
    const arcs = (calls: Call[]) =>
      calls.filter((call) => call.name === 'arc' || call.name === 'ellipse').length;
    expect(painted).toBeGreaterThan(0);
    expect(layerContexts).toHaveLength(painted);
    expect(second.calls.filter((call) => call.name === 'drawImage').length).toBeGreaterThan(4);
    expect(arcs(second.calls)).toBeLessThan(arcs(direct.calls) - 20);
    expect(second.calls.some((call) => call.name === 'fill' && call.args[0] === 'evenodd')).toBe(
      false
    );
  });

  it('paints each look of the room once while the light changes between two parts of the show', () => {
    let painted = 0;
    const layers = cachedPopcornLayers(2, () => {
      painted += 1;
      return { getContext: () => recordingContext().context } as unknown as HTMLCanvasElement;
    });
    const blending = { ...createPopcornEffects(), stageFrom: 0, stageTo: 1 };
    const paintedAfter = [0.2, 0.4, 0.6, 0.8].map((stageBlend) => {
      const { context } = recordingContext();
      drawPopcornRun(
        context,
        stateWith({ phase: 'play' }),
        scene({ layers, rooms: layers, effects: { ...blending, stageBlend } })
      );
      return painted;
    });
    expect(paintedAfter[0]).toBeGreaterThan(0);
    expect(new Set(paintedAfter).size).toBe(1);
  });

  it('keeps the seated audience in the copy of the room until it moves', () => {
    const layers = cachedPopcornLayers(2, () => {
      return { getContext: () => recordingContext().context } as unknown as HTMLCanvasElement;
    });
    const wideCopies = (stage: number, stageTime: number) => {
      const effects = {
        ...createPopcornEffects(),
        stageFrom: stage,
        stageTo: stage,
        stageShownAt: 0,
        clock: stageTime,
      };
      const { context, calls } = recordingContext();
      drawPopcornRun(
        context,
        stateWith({ phase: 'play' }),
        scene({ layers, rooms: layers, effects })
      );
      return calls.filter((call) => call.name === 'drawImage' && Number(call.args[3]) > 280).length;
    };
    expect(wideCopies(2, 2)).toBe(1);
    expect(wideCopies(3, 2)).toBe(2);
  });

  it('draws every room and every change of room with real coordinates', () => {
    for (let stage = 0; stage < 9; stage++)
      for (const stageBlend of [0.5, 1]) {
        const effects = {
          ...createPopcornEffects(),
          stageFrom: Math.max(0, stage - 1),
          stageTo: stage,
          stageBlend,
          stageShownAt: 0,
          clock: 10,
        };
        const { context, calls } = recordingContext();
        drawPopcornRun(context, stateWith({ phase: 'play' }), scene({ effects }));
        const numbers = calls.flatMap((call) => call.args.filter((arg) => typeof arg === 'number'));
        expect(numbers.length).toBeGreaterThan(100);
        expect(numbers.every(Number.isFinite)).toBe(true);
      }
  });

  it('fades from one room to the next instead of cutting', () => {
    const layers = cachedPopcornLayers(2, () => {
      return { getContext: () => recordingContext().context } as unknown as HTMLCanvasElement;
    });
    const nextRoom = popcornStageAt(9500);
    const effects = {
      ...createPopcornEffects(),
      stageFrom: nextRoom - 1,
      stageTo: nextRoom,
      stageBlend: 0.5,
      stageShownAt: 0,
      clock: 0.75,
    };
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'play' }),
      scene({ layers, rooms: layers, effects })
    );
    const wholeRooms = calls.filter(
      (call) => call.name === 'drawImage' && call.args[3] === 560 && call.args[4] === 230
    );
    expect(wholeRooms).toHaveLength(2);
    expect(wholeRooms[0]?.args[0]).not.toBe(wholeRooms[1]?.args[0]);
  });

  it('keeps the popcorn of the bucket above its rim and within its width', () => {
    const root = document.documentElement;
    const tokens = {
      '--color-popcorn-corn': '#fde68a',
      '--color-popcorn-corn-shade': '#d97706',
      '--color-popcorn-rim': '#e2e8f0',
    };
    for (const [token, value] of Object.entries(tokens)) root.style.setProperty(token, value);
    const { context, calls } = recordingContext();
    const current = scene();
    for (const token of Object.keys(tokens)) root.style.removeProperty(token);
    drawPopcornRun(context, stateWith({ phase: 'play' }), current);
    const corn = new Set([current.skin.corn, current.skin.cornShade]);
    const numbers = (call: Call) => call.args.map(Number);
    let fill: unknown = null;
    const rims: Box[] = [];
    const kernels: Box[] = [];
    for (const call of calls) {
      if (call.name === 'fillStyle') fill = call.args[0];
      if (call.name === 'arc' && corn.has(String(fill))) {
        const [x = 0, y = 0, radius = 0] = numbers(call);
        kernels.push({ left: x - radius, right: x + radius, bottom: y + radius });
      }
      if (call.name === 'roundRect' && fill === current.skin.rim) {
        const [x = 0, y = 0, width = 0, height = 0] = numbers(call);
        rims.push({ left: x, right: x + width, bottom: y + height });
      }
    }
    const [rim] = rims;
    expect(kernels.length).toBeGreaterThan(0);
    expect(rim).toBeDefined();
    for (const kernel of kernels) {
      expect(kernel.left).toBeGreaterThanOrEqual(rim?.left ?? Infinity);
      expect(kernel.right).toBeLessThanOrEqual(rim?.right ?? -Infinity);
      expect(kernel.bottom).toBeLessThanOrEqual(rim?.bottom ?? -Infinity);
    }
  });

  it('leaves the projector beam free of drifting specks', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', distance: 900 }), scene());
    const specks = calls.filter(
      (call) => call.name === 'fillRect' && call.args[2] === 1.5 && call.args[3] === 1.5
    );
    expect(specks).toHaveLength(0);
  });

  it('crosses out the eyes of the bucket when the run is over', () => {
    const strokes = (phase: PopcornRunState['phase']) => {
      const { context, calls } = recordingContext();
      drawPopcornRun(context, stateWith({ phase }), scene());
      return calls.filter((call) => call.name === 'stroke').length;
    };
    expect(strokes('over') - strokes('play')).toBe(2);
  });

  it('puts the 3D glasses on the bucket that wears them', () => {
    const root = document.documentElement;
    root.style.setProperty('--color-popcorn-lens-left', '#ef4444');
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'play' }),
      scene({ skin: readPopcornSkinPalette('glasses', root) })
    );
    expect(calls.some((call) => call.name === 'fillStyle' && call.args[0] === '#ef4444')).toBe(
      true
    );
    root.style.removeProperty('--color-popcorn-lens-left');
  });
});

describe('popcornCounter', () => {
  it('pads the score to five digits', () => {
    expect(popcornCounter(42)).toBe('00042');
    expect(popcornCounter(123456)).toBe('123456');
  });
});

describe('readPopcornPalette', () => {
  it('reads every colour of the game from the foundation tokens', () => {
    const root = document.documentElement;
    root.style.setProperty('--color-popcorn-sky', '#0a0f1c');
    root.style.setProperty('--color-popcorn-caramel-stripe', '#b45309');
    expect(readPopcornPalette(root).sky).toBe('#0a0f1c');
    expect(Object.keys(readPopcornPalette(root))).toEqual([
      ...Object.keys(POPCORN_PALETTE_TOKENS),
      'paint',
      'hall',
    ]);
    expect(Object.keys(readPopcornPalette(root).paint)).toEqual(Object.keys(POPCORN_PAINT_TOKENS));
    expect(Object.keys(readPopcornPalette(root).hall)).toEqual(Object.keys(POPCORN_HALL_TOKENS));
    expect(readPopcornSkinPalette('caramel', root).stripe).toBe('#b45309');
    root.style.removeProperty('--color-popcorn-sky');
    root.style.removeProperty('--color-popcorn-caramel-stripe');
  });
});
