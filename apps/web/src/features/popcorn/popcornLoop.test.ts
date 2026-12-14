import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PopcornLabels } from './drawPopcornRun';
import { POPCORN_PLAYER } from './popcornRun';
import { passedRival, POPCORN_RESTART_DELAY_MS, startPopcornLoop } from './popcornLoop';
import { createPopcornSound } from './popcornSound';

const music = vi.hoisted(() => ({ update: vi.fn(), stop: vi.fn() }));
vi.mock('./popcornMusic', () => ({ createPopcornMusic: () => music }));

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
  stages: { lobby: 'a', trailers: 'b', feature: 'c', finale: 'd', credits: 'e' },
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

let frames: FrameRequestCallback[] = [];
let clock = 0;
const cancelAnimationFrameSpy = vi.fn();

function runFrame(advanceMs = 16) {
  clock += advanceMs;
  const pending = frames;
  frames = [];
  for (const callback of pending) callback(clock);
}

function resizeCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: height });
}

function silentContext() {
  const gradient = { addColorStop: () => undefined };
  return new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'createLinearGradient' || key === 'createRadialGradient'
          ? () => gradient
          : () => undefined,
      set: () => true,
    }
  ) as CanvasRenderingContext2D;
}

beforeEach(() => {
  frames = [];
  clock = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrameSpy);
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(silentContext());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cancelAnimationFrameSpy.mockReset();
});

function startLoop({
  best = 0,
  sound = createPopcornSound({ enabled: false, musicEnabled: false }),
}: {
  best?: number;
  sound?: ReturnType<typeof createPopcornSound>;
} = {}) {
  const canvas = document.createElement('canvas');
  resizeCanvas(canvas, 560, 230);
  const onOver = vi.fn();
  const loop = startPopcornLoop({
    canvas,
    labels,
    skin: 'classic',
    best,
    sound,
    onOver,
    random: () => 0.5,
    createCourseRandom: () => () => 0.5,
    now: () => clock,
  });
  return { canvas, loop, onOver };
}

function crash(loop: ReturnType<typeof startPopcornLoop>) {
  loop.state.obstacles.push({
    kind: 'rope',
    x: POPCORN_PLAYER.x + 4,
    width: 36,
    height: 30,
    lift: 0,
    factor: 1,
  });
  runFrame();
}

describe('startPopcornLoop', () => {
  it('sizes the canvas for the screen density', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const { canvas } = startLoop();
    runFrame();
    expect(canvas.width).toBe(1120);
    expect(canvas.height).toBe(460);
  });

  it('draws with fewer pixels when the phone cannot keep up', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const create = document.createElement.bind(document);
    const made: HTMLCanvasElement[] = [];
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const element = create(tag);
      if (element instanceof HTMLCanvasElement) made.push(element);
      return element;
    });
    const { canvas, loop } = startLoop();
    runFrame();
    loop.press();
    loop.release();
    for (let index = 0; index < 70; index++) {
      loop.state.obstacles.length = 0;
      runFrame(index % 2 ? 50 : 16);
    }
    expect(canvas.width).toBe(840);
    expect(canvas.height).toBe(345);
    expect(made.filter((layer) => layer.width === 0)).not.toHaveLength(0);
  });

  it('keeps the sharpness at a steady thirty frames per second', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { canvas, loop } = startLoop();
    runFrame();
    loop.press();
    loop.release();
    for (let index = 0; index < 200; index++) {
      loop.state.obstacles.length = 0;
      runFrame(33);
    }
    expect(canvas.width).toBe(1120);
  });

  it('keeps the run at its true pace when frames come late', () => {
    const { loop } = startLoop();
    runFrame();
    loop.press();
    loop.release();
    for (let index = 0; index < 5; index++) {
      loop.state.obstacles.length = 0;
      runFrame(100);
    }
    expect(loop.state.elapsed).toBeCloseTo(0.5, 5);
  });

  it('measures the screen on the first frame, once the window is open', () => {
    const { canvas, loop } = startLoop();
    resizeCanvas(canvas, 720, 240);
    runFrame();
    expect(loop.state.width).toBe(720);
    expect(loop.state.height).toBe(240);
  });

  it('plays a phone on the scene of a computer, drawn smaller', () => {
    const { canvas, loop } = startLoop();
    resizeCanvas(canvas, 390, 156);
    runFrame();
    expect(loop.state.width).toBe(600);
    expect(loop.state.height).toBe(240);
  });

  it('fits a waiting game to the new size of the window', () => {
    const { canvas, loop } = startLoop();
    runFrame();
    resizeCanvas(canvas, 680, 220);
    window.dispatchEvent(new Event('resize'));
    runFrame();
    expect(loop.state.width).toBe(680);
    loop.press();
    resizeCanvas(canvas, 760, 230);
    window.dispatchEvent(new Event('resize'));
    runFrame();
    expect(loop.state.width).toBe(680);
  });

  it('fits the next run to a window resized after a crash', () => {
    const { canvas, loop } = startLoop();
    loop.press();
    runFrame();
    crash(loop);
    resizeCanvas(canvas, 680, 220);
    window.dispatchEvent(new Event('resize'));
    runFrame(POPCORN_RESTART_DELAY_MS + 10);
    expect(loop.state.phase).toBe('over');
    loop.press();
    expect(loop.state.width).toBe(680);
    expect(loop.state.phase).toBe('play');
  });

  it('resumes with the key up, so the next jump stays short', () => {
    const { loop } = startLoop();
    loop.press();
    loop.release();
    runFrame();
    loop.togglePause();
    loop.togglePause();
    expect(loop.state.phase).toBe('resume');
    expect(loop.state.down).toBe(false);
  });

  it('keeps the game waiting until the first press', () => {
    const { loop } = startLoop();
    runFrame();
    runFrame();
    expect(loop.state.phase).toBe('ready');
    loop.press();
    runFrame();
    runFrame();
    expect(loop.state.phase).toBe('play');
    expect(loop.state.distance).toBeGreaterThan(0);
  });

  it('drops the bucket back down and pauses on demand', () => {
    const { loop } = startLoop();
    loop.press();
    runFrame();
    loop.press();
    runFrame();
    loop.drop();
    expect(loop.state.dropping).toBe(true);
    loop.togglePause();
    expect(loop.state.phase).toBe('pause');
    loop.togglePause();
    expect(loop.state.phase).toBe('resume');
  });

  it('pauses the run when the page is hidden', () => {
    const { loop } = startLoop();
    loop.press();
    runFrame();
    window.dispatchEvent(new Event('blur'));
    expect(loop.state.phase).toBe('pause');
  });

  it('reports a new record', () => {
    const { loop, onOver } = startLoop({ best: 40 });
    loop.press();
    runFrame();
    loop.state.distance = 1200;
    crash(loop);
    expect(onOver).toHaveBeenCalledWith(expect.objectContaining({ newBest: true, seconds: 1 }));
    expect(onOver.mock.calls[0]?.[0].score).toBeGreaterThan(40);
  });

  it('names the friend the run overtook', () => {
    const { loop, onOver } = startLoop({ best: 10 });
    loop.setRivals([
      { name: 'Hugo', best: 30 },
      { name: 'Inès', best: 60 },
      { name: 'Jules', best: 5000 },
    ]);
    loop.press();
    runFrame();
    loop.state.distance = 1200;
    crash(loop);
    expect(onOver).toHaveBeenCalledWith(expect.objectContaining({ newBest: true, passed: 'Inès' }));
  });

  it('reports a run that does not beat the record', () => {
    const { loop, onOver } = startLoop({ best: 5000 });
    loop.press();
    runFrame();
    crash(loop);
    expect(onOver).toHaveBeenCalledWith(expect.objectContaining({ newBest: false, passed: null }));
  });

  it('plays the sound of each event when the sound is on', () => {
    const sound = createPopcornSound({ enabled: true, musicEnabled: false }, () => null);
    const play = vi.spyOn(sound, 'play');
    const { loop } = startLoop({ sound });
    loop.press();
    runFrame();
    loop.press();
    runFrame();
    expect(play).toHaveBeenCalledWith({ type: 'jump' });
  });

  it('plays the music only while the bucket runs, and only when the music is on', () => {
    const sound = createPopcornSound({ enabled: false, musicEnabled: true }, () => null);
    const { loop } = startLoop({ sound });
    runFrame();
    expect(music.update).toHaveBeenLastCalledWith(false, 0, expect.any(Number));
    loop.press();
    runFrame();
    expect(music.update).toHaveBeenLastCalledWith(true, 0, expect.any(Number));
    sound.musicEnabled = false;
    runFrame();
    expect(music.update).toHaveBeenLastCalledWith(false, 0, expect.any(Number));
    loop.stop();
    expect(music.stop).toHaveBeenCalled();
  });

  it('plays the credits music at the end of every film, whatever the room', () => {
    const sound = createPopcornSound({ enabled: false, musicEnabled: true }, () => null);
    const { loop } = startLoop({ sound });
    loop.press();
    runFrame();
    loop.state.stage = 7;
    loop.state.bonus = 16000;
    runFrame();
    expect(music.update).toHaveBeenLastCalledWith(true, 4, expect.any(Number));
  });

  it('waits a moment after a crash before a press starts a new run', () => {
    const { loop } = startLoop();
    loop.press();
    runFrame();
    crash(loop);
    loop.press();
    expect(loop.state.phase).toBe('over');
    clock += POPCORN_RESTART_DELAY_MS + 1;
    loop.press();
    expect(loop.state.phase).toBe('play');
    expect(loop.state.score).toBe(0);
  });

  it('stops drawing and listening once stopped', () => {
    const { loop } = startLoop();
    loop.press();
    runFrame();
    loop.stop();
    window.dispatchEvent(new Event('blur'));
    expect(cancelAnimationFrameSpy).toHaveBeenCalled();
    expect(loop.state.phase).toBe('play');
  });

  it('does nothing when the canvas cannot draw', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { loop } = startLoop();
    loop.press();
    expect(frames).toHaveLength(0);
    expect(() => loop.stop()).not.toThrow();
  });
});

describe('passedRival', () => {
  const rivals = [
    { name: 'Hugo', best: 300 },
    { name: 'Inès', best: 800 },
  ];

  it('names the best friend between the old record and the new score', () => {
    expect(passedRival(rivals, 100, 900)).toBe('Inès');
    expect(passedRival(rivals, 0, 400)).toBe('Hugo');
    expect(passedRival(rivals, 900, 1000)).toBeNull();
  });
});
