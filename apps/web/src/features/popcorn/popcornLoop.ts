import { readCssToken } from '@/shared/utils/cssToken';
import {
  drawPopcornRun,
  type PopcornLabels,
  type PopcornMode,
  type PopcornScene,
} from './drawPopcornRun';
import {
  applyPopcornEvent,
  createPopcornEffects,
  resetPopcornEffects,
  stepPopcornEffects,
} from './popcornEffects';
import { cachedPopcornLayers } from './popcornLayers';
import { readPopcornPalette, readPopcornSkinPalette } from './popcornPalette';
import { createPopcornFrameWatch, nextPopcornDensity, popcornStartDensity } from './popcornQuality';
import { createPopcornRun, type PopcornRun, type PopcornRunState } from './popcornRun';
import type { PopcornSkinId } from './popcornSkins';
import type { PopcornSound } from './popcornSound';

export const POPCORN_RESTART_DELAY_MS = 600;

const FALLBACK_SIZE = { width: 560, height: 230 } as const;
const MAX_FRAME_SECONDS = 1 / 10;
const STEP_SECONDS = 1 / 60;

type Random = () => number;

export type PopcornRecords = { best: number; weekBest: number };

export type PopcornRival = { name: string; best: number; weekBest: number };

export type PopcornResult = {
  score: number;
  seconds: number;
  mode: PopcornMode;
  newBest: boolean;
  newWeekBest: boolean;
  passed: string | null;
};

export type PopcornLoop = {
  readonly state: PopcornRunState;
  press: () => void;
  release: () => void;
  drop: () => void;
  togglePause: () => void;
  pause: () => void;
  setRecords: (records: PopcornRecords) => void;
  setRivals: (rivals: ReadonlyArray<PopcornRival>) => void;
  setSkin: (skin: PopcornSkinId) => void;
  setLabels: (labels: PopcornLabels) => void;
  stop: () => void;
};

type LoopOptions = {
  canvas: HTMLCanvasElement;
  labels: PopcornLabels;
  mode: PopcornMode;
  skin: PopcornSkinId;
  records: PopcornRecords;
  sound: PopcornSound;
  onOver: (result: PopcornResult) => void;
  createCourseRandom?: () => Random;
  random?: Random;
  now?: () => number;
  reducedMotion?: boolean;
};

export function passedRival(
  rivals: ReadonlyArray<PopcornRival>,
  mode: PopcornMode,
  previous: number,
  score: number
): string | null {
  const scoreOf = (rival: PopcornRival) => (mode === 'week' ? rival.weekBest : rival.best);
  const overtaken = rivals
    .filter((rival) => scoreOf(rival) > 0 && scoreOf(rival) >= previous && scoreOf(rival) < score)
    .sort((left, right) => scoreOf(right) - scoreOf(left));
  return overtaken[0]?.name ?? null;
}

function canvasSize(canvas: HTMLCanvasElement) {
  return {
    width: canvas.clientWidth || FALLBACK_SIZE.width,
    height: canvas.clientHeight || FALLBACK_SIZE.height,
  };
}

function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, density: number) {
  const size = canvasSize(canvas);
  canvas.width = Math.round(size.width * density);
  canvas.height = Math.round(size.height * density);
  ctx.setTransform(density, 0, 0, density, 0, 0);
  return size;
}

function idleLoop(state: PopcornRunState): PopcornLoop {
  const nothing = () => undefined;
  return {
    state,
    press: nothing,
    release: nothing,
    drop: nothing,
    togglePause: nothing,
    pause: nothing,
    setRecords: nothing,
    setRivals: nothing,
    setSkin: nothing,
    setLabels: nothing,
    stop: nothing,
  };
}

export function startPopcornLoop({
  canvas,
  labels,
  mode,
  skin,
  records,
  sound,
  onOver,
  createCourseRandom = () => Math.random,
  random = Math.random,
  now = () => performance.now(),
  reducedMotion = false,
}: LoopOptions): PopcornLoop {
  let run: PopcornRun = createPopcornRun({
    ...canvasSize(canvas),
    createRandom: createCourseRandom,
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) return idleLoop(run.state);

  let density = popcornStartDensity(window.devicePixelRatio);
  const frameWatch = createPopcornFrameWatch();
  fitCanvas(canvas, ctx, density);
  const scene: PopcornScene = {
    palette: readPopcornPalette(canvas),
    skin: readPopcornSkinPalette(skin, canvas),
    fonts: {
      body: readCssToken('--font-body', canvas) || 'sans-serif',
      mono: readCssToken('--font-mono', canvas) || 'monospace',
    },
    labels,
    mode,
    best: records.best,
    weekBest: records.weekBest,
    newBest: false,
    newWeekBest: false,
    passed: null,
    effects: createPopcornEffects(),
    layers: cachedPopcornLayers(density),
  };
  let rivals: ReadonlyArray<PopcornRival> = [];
  let frame = 0;
  let lastFrame: number | null = null;
  let overAt = 0;
  let sized = false;
  let resized = false;

  const endRun = () => {
    const { score, elapsed } = run.state;
    overAt = now();
    const previous = mode === 'week' ? scene.weekBest : scene.best;
    scene.newBest = score > scene.best;
    scene.newWeekBest = mode === 'week' && score > scene.weekBest;
    scene.passed = passedRival(rivals, mode, previous, score);
    if (scene.newBest) scene.best = score;
    if (scene.newWeekBest) scene.weekBest = score;
    onOver({
      score,
      seconds: Math.max(1, Math.ceil(elapsed)),
      mode,
      newBest: scene.newBest,
      newWeekBest: scene.newWeekBest,
      passed: scene.passed,
    });
  };

  const drainEvents = () => {
    const events = run.state.events.splice(0);
    for (const event of events) {
      applyPopcornEvent(scene.effects, event, run.state, random, reducedMotion);
      sound.play(event);
      if (event.type === 'over') endRun();
    }
  };

  const sizeRun = (): boolean => {
    sized = true;
    resized = false;
    const { width, height } = fitCanvas(canvas, ctx, density);
    if (width === run.state.width && height === run.state.height) return false;
    run = createPopcornRun({ width, height, createRandom: createCourseRandom });
    return true;
  };

  const lighten = () => {
    const lighter = nextPopcornDensity(density);
    if (lighter === density) return;
    density = lighter;
    fitCanvas(canvas, ctx, density);
    scene.layers.release();
    scene.layers = cachedPopcornLayers(density);
  };

  const watchFrame = (intervalMs: number) => {
    if (run.state.phase === 'play' && frameWatch.record(intervalMs)) lighten();
  };

  const advance = (seconds: number) => {
    let left = seconds;
    while (left > 0) {
      const step = Math.min(left, STEP_SECONDS);
      run.step(step);
      left -= step;
    }
  };

  const tick = (timestamp: number) => {
    if (!sized) sizeRun();
    const interval = lastFrame === null ? 0 : timestamp - lastFrame;
    const seconds = Math.min(interval / 1000, MAX_FRAME_SECONDS);
    lastFrame = timestamp;
    if (interval > 0) watchFrame(interval);
    advance(seconds);
    drainEvents();
    stepPopcornEffects(scene.effects, run.state, seconds, random);
    drawPopcornRun(ctx, run.state, scene);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  const pause = () => run.pause();
  const pauseWhenHidden = () => {
    if (document.visibilityState === 'hidden') pause();
  };
  document.addEventListener('visibilitychange', pauseWhenHidden);
  window.addEventListener('blur', pause);
  const refitWhileWaiting = () => {
    resized = true;
    if (run.state.phase === 'ready') sized = false;
  };
  window.addEventListener('resize', refitWhileWaiting);

  return {
    get state() {
      return run.state;
    },
    press() {
      sound.unlock();
      if (run.state.phase !== 'over') {
        run.press();
        return;
      }
      if (now() - overAt <= POPCORN_RESTART_DELAY_MS) return;
      scene.newBest = false;
      scene.newWeekBest = false;
      scene.passed = null;
      resetPopcornEffects(scene.effects);
      if (!resized) {
        run.restart();
        return;
      }
      if (sizeRun()) run.press();
      else run.restart();
    },
    release: () => run.release(),
    drop: () => run.drop(),
    togglePause() {
      if (run.state.phase !== 'pause') {
        run.pause();
        return;
      }
      run.press();
      run.release();
    },
    pause,
    setRecords(next) {
      scene.best = next.best;
      scene.weekBest = next.weekBest;
    },
    setRivals(next) {
      rivals = next;
    },
    setSkin(next) {
      scene.skin = readPopcornSkinPalette(next, canvas);
    },
    setLabels(next) {
      scene.labels = next;
    },
    stop() {
      cancelAnimationFrame(frame);
      scene.layers.release();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      window.removeEventListener('blur', pause);
      window.removeEventListener('resize', refitWhileWaiting);
    },
  };
}
