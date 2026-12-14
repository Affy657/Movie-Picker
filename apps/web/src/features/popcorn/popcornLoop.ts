import { readCssToken } from '@/shared/utils/cssToken';
import { drawPopcornRun, type PopcornLabels, type PopcornScene } from './drawPopcornRun';
import {
  applyPopcornEvent,
  createPopcornEffects,
  resetPopcornEffects,
  stepPopcornEffects,
} from './popcornEffects';
import { cachedPopcornLayers, cachedPopcornRoomLayers } from './popcornLayers';
import { createPopcornMusic } from './popcornMusic';
import { readPopcornPalette, readPopcornSkinPalette } from './popcornPalette';
import { createPopcornFrameWatch, nextPopcornDensity, popcornStartDensity } from './popcornQuality';
import {
  createPopcornRun,
  popcornStagePart,
  type PopcornRun,
  type PopcornRunState,
} from './popcornRun';
import type { PopcornSkinId } from './popcornSkins';
import { popcornView, popcornWorldSize } from './popcornView';
import type { PopcornSound } from './popcornSound';
import { createPopcornTints } from './popcornTint';

export const POPCORN_RESTART_DELAY_MS = 600;

const FALLBACK_SIZE = { width: 560, height: 230 } as const;
const MAX_FRAME_SECONDS = 1 / 10;
const STEP_SECONDS = 1 / 60;

type Random = () => number;

export type PopcornRival = { name: string; best: number };

export type PopcornResult = {
  score: number;
  seconds: number;
  newBest: boolean;
  passed: string | null;
};

export type PopcornLoop = {
  readonly state: PopcornRunState;
  press: () => void;
  release: () => void;
  drop: () => void;
  togglePause: () => void;
  pause: () => void;
  setBest: (best: number) => void;
  setRivals: (rivals: ReadonlyArray<PopcornRival>) => void;
  setSkin: (skin: PopcornSkinId) => void;
  setLabels: (labels: PopcornLabels) => void;
  stop: () => void;
};

type LoopOptions = {
  canvas: HTMLCanvasElement;
  labels: PopcornLabels;
  skin: PopcornSkinId;
  best: number;
  sound: PopcornSound;
  onOver: (result: PopcornResult) => void;
  createCourseRandom?: () => Random;
  random?: Random;
  now?: () => number;
  reducedMotion?: boolean;
};

export function passedRival(
  rivals: ReadonlyArray<PopcornRival>,
  previous: number,
  score: number
): string | null {
  const overtaken = rivals
    .filter((rival) => rival.best > 0 && rival.best >= previous && rival.best < score)
    .sort((left, right) => right.best - left.best);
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
  return popcornView(size.width, size.height);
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
    setBest: nothing,
    setRivals: nothing,
    setSkin: nothing,
    setLabels: nothing,
    stop: nothing,
  };
}

export function startPopcornLoop({
  canvas,
  labels,
  skin,
  best,
  sound,
  onOver,
  createCourseRandom = () => Math.random,
  random = Math.random,
  now = () => performance.now(),
  reducedMotion = false,
}: LoopOptions): PopcornLoop {
  const startSize = canvasSize(canvas);
  let run: PopcornRun = createPopcornRun({
    ...popcornWorldSize(popcornView(startSize.width, startSize.height)),
    createRandom: createCourseRandom,
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) return idleLoop(run.state);

  let density = popcornStartDensity(window.devicePixelRatio);
  const frameWatch = createPopcornFrameWatch();
  const startView = fitCanvas(canvas, ctx, density);
  const scene: PopcornScene = {
    palette: readPopcornPalette(canvas),
    skin: readPopcornSkinPalette(skin, canvas),
    fonts: {
      body: readCssToken('--font-body', canvas) || 'sans-serif',
      mono: readCssToken('--font-mono', canvas) || 'monospace',
    },
    labels,
    best,
    newBest: false,
    passed: null,
    effects: createPopcornEffects(),
    layers: cachedPopcornLayers(density * startView.scale),
    rooms: cachedPopcornRoomLayers(density * startView.scale),
    tints: createPopcornTints(),
    view: startView,
  };
  let rivals: ReadonlyArray<PopcornRival> = [];
  const music = createPopcornMusic(() => sound.context());
  let frame = 0;
  let lastFrame: number | null = null;
  let overAt = 0;
  let sized = false;
  let resized = false;

  const endRun = () => {
    const { score, elapsed } = run.state;
    overAt = now();
    const previous = scene.best;
    scene.newBest = score > previous;
    scene.passed = passedRival(rivals, previous, score);
    if (scene.newBest) scene.best = score;
    onOver({
      score,
      seconds: Math.max(1, Math.ceil(elapsed)),
      newBest: scene.newBest,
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

  const renewLayers = (layerDensity: number) => {
    scene.layers.release();
    scene.rooms.release();
    scene.layers = cachedPopcornLayers(layerDensity);
    scene.rooms = cachedPopcornRoomLayers(layerDensity);
  };

  const sizeRun = (): boolean => {
    sized = true;
    resized = false;
    const view = fitCanvas(canvas, ctx, density);
    const world = popcornWorldSize(view);
    if (view.scale !== scene.view.scale) {
      renewLayers(density * view.scale);
    }
    scene.view = view;
    if (world.width === run.state.width && world.height === run.state.height) return false;
    run = createPopcornRun({ ...world, createRandom: createCourseRandom });
    return true;
  };

  const lighten = () => {
    const lighter = nextPopcornDensity(density);
    if (lighter === density) return;
    density = lighter;
    scene.view = fitCanvas(canvas, ctx, density);
    renewLayers(density * scene.view.scale);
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
    const { phase, stage, speed } = run.state;
    const playing = sound.musicEnabled && (phase === 'play' || phase === 'resume');
    music.update(playing, popcornStagePart(stage), speed);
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
    setBest(next) {
      scene.best = next;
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
      music.stop();
      scene.layers.release();
      scene.rooms.release();
      scene.tints.release();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      window.removeEventListener('blur', pause);
      window.removeEventListener('resize', refitWhileWaiting);
    },
  };
}
