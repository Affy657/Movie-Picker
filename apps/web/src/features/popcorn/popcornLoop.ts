import { readCssToken } from '@/shared/utils/cssToken';
import {
  drawPopcornRun,
  readPopcornPalette,
  type PopcornLabels,
  type PopcornScene,
} from './drawPopcornRun';
import { readPopcornBest, recordPopcornScore } from './popcornBest';
import { createPopcornRun, type PopcornRunState } from './popcornRun';

export const POPCORN_RESTART_DELAY_MS = 400;

const FALLBACK_SIZE = { width: 560, height: 230 } as const;
const MAX_STEP_SECONDS = 1 / 30;
const MAX_DENSITY = 2;

export type PopcornResult = { score: number; newBest: boolean };

export type PopcornLoop = {
  readonly state: PopcornRunState;
  press: () => void;
  release: () => void;
  stop: () => void;
};

type LoopOptions = {
  canvas: HTMLCanvasElement;
  labels: PopcornLabels;
  onOver: (result: PopcornResult) => void;
  random?: () => number;
  now?: () => number;
};

function isOver(state: PopcornRunState) {
  return state.phase === 'over';
}

function canvasSize(canvas: HTMLCanvasElement) {
  return {
    width: canvas.clientWidth || FALLBACK_SIZE.width,
    height: canvas.clientHeight || FALLBACK_SIZE.height,
  };
}

function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const size = canvasSize(canvas);
  const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY);
  canvas.width = size.width * density;
  canvas.height = size.height * density;
  ctx.setTransform(density, 0, 0, density, 0, 0);
  return size;
}

function sceneFor(canvas: HTMLCanvasElement, labels: PopcornLabels): PopcornScene {
  return {
    palette: readPopcornPalette(canvas),
    fonts: {
      body: readCssToken('--font-body', canvas) || 'sans-serif',
      mono: readCssToken('--font-mono', canvas) || 'monospace',
    },
    idle: 0,
    best: readPopcornBest(),
    newBest: false,
    labels,
  };
}

export function startPopcornLoop({
  canvas,
  labels,
  onOver,
  random = Math.random,
  now = () => performance.now(),
}: LoopOptions): PopcornLoop {
  let run = createPopcornRun({ ...canvasSize(canvas), random });
  const ctx = canvas.getContext('2d');
  if (!ctx)
    return {
      state: run.state,
      press: () => undefined,
      release: () => undefined,
      stop: () => undefined,
    };

  fitCanvas(canvas, ctx);
  const scene = sceneFor(canvas, labels);
  let frame = 0;
  let lastFrame: number | null = null;
  let overAt = 0;

  const endRun = () => {
    overAt = now();
    scene.newBest = recordPopcornScore(run.state.score);
    if (scene.newBest) scene.best = run.state.score;
    onOver({ score: run.state.score, newBest: scene.newBest });
  };

  const resizeRun = () => {
    const { width, height } = fitCanvas(canvas, ctx);
    if (width === run.state.width && height === run.state.height) return;
    const started = run.state.phase === 'play';
    run = createPopcornRun({ width, height, random });
    if (started) run.press();
  };

  const tick = (timestamp: number) => {
    if (lastFrame === null) resizeRun();
    const seconds =
      lastFrame === null ? 0 : Math.min((timestamp - lastFrame) / 1000, MAX_STEP_SECONDS);
    lastFrame = timestamp;
    if (run.state.phase === 'play') {
      run.step(seconds);
      if (isOver(run.state)) endRun();
    } else {
      scene.idle += seconds;
    }
    drawPopcornRun(ctx, run.state, scene);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    get state() {
      return run.state;
    },
    press() {
      if (run.state.phase !== 'over') {
        run.press();
        return;
      }
      if (now() - overAt <= POPCORN_RESTART_DELAY_MS) return;
      scene.newBest = false;
      run.restart();
    },
    release: () => run.release(),
    stop: () => cancelAnimationFrame(frame),
  };
}
