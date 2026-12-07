import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPopcornRun, type PopcornRunState } from './popcornRun';
import {
  drawPopcornRun,
  POPCORN_PALETTE_TOKENS,
  readPopcornPalette,
  type PopcornScene,
} from './drawPopcornRun';

type Call = { name: string; args: unknown[] };

function recordingContext() {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {};
  const context = new Proxy(target, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key === 'createLinearGradient') return () => gradient;
      return (...args: unknown[]) => {
        calls.push({ name: key, args });
      };
    },
    set(store, key: string, value) {
      store[key] = value;
      return true;
    },
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

function texts(calls: Call[]): string[] {
  return calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
}

const labels = {
  best: 'Record',
  start: 'Espace pour commencer',
  over: 'Fin de la séance',
  newBest: 'Nouveau record',
  replay: 'Espace pour rejouer',
};

function scene(overrides: Partial<PopcornScene> = {}): PopcornScene {
  return {
    palette: readPopcornPalette(document.documentElement),
    fonts: { body: 'Overpass', mono: 'Overpass Mono' },
    idle: 0,
    best: 0,
    newBest: false,
    labels,
    ...overrides,
  };
}

function stateWith(overrides: Partial<PopcornRunState>): PopcornRunState {
  const run = createPopcornRun({ width: 560, height: 230, random: () => 0.5 });
  return Object.assign(run.state, overrides);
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

  it('shows the record of the device once there is one', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', score: 75 }), scene({ best: 1240 }));
    expect(texts(calls)).toContain(`${labels.best} 01240`);
  });

  it('announces a new record at the end of the run', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({ phase: 'over', score: 1385 }),
      scene({ best: 1385, newBest: true })
    );
    expect(texts(calls)).toEqual(
      expect.arrayContaining([labels.over, `${labels.newBest} 01385`, labels.replay])
    );
  });

  it('shows the plain score when the run did not beat the record', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'over', score: 42 }), scene({ best: 900 }));
    expect(texts(calls)).toContain('00042');
    expect(texts(calls).some((text) => text.startsWith(labels.newBest))).toBe(false);
  });

  it('blinks the counter right after each 500 points', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'play', score: 500, elapsed: 0 }), scene());
    expect(texts(calls)).not.toContain('00500');
  });

  it('draws every kind of obstacle and a bucket in the air', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(
      context,
      stateWith({
        phase: 'play',
        y: -40,
        obstacles: [
          { kind: 'clap', x: 120, width: 36, height: 30, lift: 0 },
          { kind: 'cup', x: 200, width: 24, height: 40, lift: 0 },
          { kind: 'reels', x: 300, width: 30, height: 54, lift: 0 },
          { kind: 'ticket', x: 400, width: 30, height: 16, lift: 60 },
        ],
      }),
      scene()
    );
    expect(calls.filter((call) => call.name === 'arc').length).toBeGreaterThan(20);
    expect(calls.some((call) => call.name === 'fill' && call.args.length === 1)).toBe(true);
  });

  it('crosses out the eyes of the bucket when the run is over', () => {
    const { context, calls } = recordingContext();
    drawPopcornRun(context, stateWith({ phase: 'over' }), scene());
    expect(calls.filter((call) => call.name === 'stroke')).toHaveLength(2);
  });
});

describe('readPopcornPalette', () => {
  it('reads every colour of the game from the foundation tokens', () => {
    const root = document.documentElement;
    root.style.setProperty('--color-popcorn-sky', '#0a0f1c');
    root.style.setProperty('--color-popcorn-stripe', '#3b82f6');
    const palette = readPopcornPalette(root);
    expect(palette.sky).toBe('#0a0f1c');
    expect(palette.stripe).toBe('#3b82f6');
    expect(Object.keys(palette)).toEqual(Object.keys(POPCORN_PALETTE_TOKENS));
    root.style.removeProperty('--color-popcorn-sky');
    root.style.removeProperty('--color-popcorn-stripe');
  });
});
