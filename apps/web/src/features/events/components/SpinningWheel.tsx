import { useEffect, useRef } from 'react';
import type { MovieData } from '@/shared/types/movie';
import { WHEEL_SPIN_DURATION_MS } from '@/shared/utils/wheelSpin';
import { randomCenteredUnit } from '@/shared/utils/random';
import {
  sliceIndexAt,
  wheelSlices,
  wheelTargetRotation,
  wheelTimeline,
  type WheelSlice,
} from '@/features/events/lib/wheelGeometry';
import {
  createWheelSprites,
  drawDisc,
  drawHubAndPin,
  drawRim,
  readWheelPalette,
  WHEEL_SIZE,
  type WheelPalette,
  type WheelSprites,
} from './wheelPainter';
import styles from './SpinningWheel.module.css';

export { WHEEL_SEGMENT_TOKENS } from './wheelPainter';

const PIN_KICK = -0.42;
const PIN_SETTLE_PER_FRAME = 0.82;
const FRAME_MS = 1000 / 60;
const HIGHLIGHT_FADE_MS = 350;
const CHASE_STEP_FAST_MS = 90;
const CHASE_STEP_SLOWDOWN_MS = 400;
const CHASE_EVERY = 3;
const BLINK_MS = 80;
const LIT_DISC_PREPARED_AT = 0.2;

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

type WheelScene = {
  movies: readonly MovieData[];
  slices: readonly WheelSlice[];
  winnerIndex: number;
  restRotation: number;
  dpr: number;
  palette: WheelPalette;
  sprites: WheelSprites;
  disc: HTMLCanvasElement;
  litDisc: HTMLCanvasElement | null;
};

function createLayer(dpr: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const layer = document.createElement('canvas');
  layer.width = WHEEL_SIZE * dpr;
  layer.height = WHEEL_SIZE * dpr;
  const ctx = layer.getContext('2d');
  ctx?.scale(dpr, dpr);
  return [layer, ctx];
}

function renderDisc(
  scene: Omit<WheelScene, 'disc' | 'litDisc' | 'sprites'>,
  lit: boolean
): HTMLCanvasElement {
  const [layer, ctx] = createLayer(scene.dpr);
  if (ctx) {
    drawDisc(ctx, scene.movies, scene.slices, scene.restRotation, scene.palette, {
      winnerIndex: scene.winnerIndex,
      lit,
    });
  }
  return layer;
}

type FrameState = Readonly<{
  rotation: number;
  highlight: number;
  kick: number;
  isBulbLit: (bulb: number) => boolean;
}>;

function drawFrame(ctx: CanvasRenderingContext2D, scene: WheelScene, frame: FrameState): void {
  const center = WHEEL_SIZE / 2;
  ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
  ctx.save();
  ctx.translate(center, center);
  ctx.rotate(frame.rotation - scene.restRotation);
  ctx.drawImage(scene.disc, -center, -center, WHEEL_SIZE, WHEEL_SIZE);
  if (frame.highlight > 0 && scene.litDisc) {
    ctx.globalAlpha = frame.highlight;
    ctx.drawImage(scene.litDisc, -center, -center, WHEEL_SIZE, WHEEL_SIZE);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawRim(ctx, frame.rotation, scene.palette, scene.sprites, frame.isBulbLit);
  drawHubAndPin(ctx, scene.palette, scene.sprites, frame.kick);
}

const allBulbsLit = () => true;

interface SpinningWheelProps {
  movies: MovieData[];
  weights?: readonly number[];
  winnerIndex: number;
  durationMs?: number;
  onSliceChange?: (speed: number) => void;
  onStop?: () => void;
  onDone: () => void;
}

export default function SpinningWheel({
  movies,
  weights,
  winnerIndex,
  durationMs = WHEEL_SPIN_DURATION_MS,
  onSliceChange,
  onStop,
  onDone,
}: Readonly<SpinningWheelProps>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const callbacksRef = useRef({ onSliceChange, onStop, onDone });
  callbacksRef.current = { onSliceChange, onStop, onDone };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = WHEEL_SIZE * dpr;
    canvas.height = WHEEL_SIZE * dpr;
    ctx.scale(dpr, dpr);

    if (movies.length === 0) return;
    const slices = wheelSlices(movies.length, weights);
    const restRotation = wheelTargetRotation(slices, winnerIndex, randomCenteredUnit());
    const base = {
      movies,
      slices,
      winnerIndex,
      restRotation,
      dpr,
      palette: readWheelPalette(canvas),
    };
    const scene: WheelScene = {
      ...base,
      sprites: createWheelSprites(base.palette, dpr),
      disc: renderDisc(base, false),
      litDisc: null,
    };
    const prepareLitDisc = () => {
      scene.litDisc ??= renderDisc(base, true);
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      prepareLitDisc();
      drawFrame(ctx, scene, {
        rotation: restRotation,
        highlight: 1,
        kick: 0,
        isBulbLit: allBulbsLit,
      });
      const timeoutId = setTimeout(() => {
        callbacksRef.current.onStop?.();
        callbacksRef.current.onDone();
      }, 0);
      return () => clearTimeout(timeoutId);
    }

    const { spinMs } = wheelTimeline(durationMs);
    let startTime: number | null = null;
    let previousTime = 0;
    let lastSlice = sliceIndexAt(0, slices);
    let kick = 0;
    let stopped = false;

    function spinFrame(elapsed: number): void {
      const t = elapsed / spinMs;
      if (t >= LIT_DISC_PREPARED_AT) prepareLitDisc();
      const rotation = easeOutQuint(t) * restRotation;
      const slice = sliceIndexAt(rotation, slices);
      if (slice !== lastSlice) {
        lastSlice = slice;
        kick = PIN_KICK;
        callbacksRef.current.onSliceChange?.(1 - t);
      }
      const chaseStep = Math.floor(elapsed / (CHASE_STEP_FAST_MS + CHASE_STEP_SLOWDOWN_MS * t));
      drawFrame(ctx!, scene, {
        rotation,
        highlight: 0,
        kick,
        isBulbLit: (bulb) => (bulb + chaseStep) % CHASE_EVERY === 0,
      });
    }

    function beatFrame(beat: number): void {
      if (!stopped) {
        stopped = true;
        prepareLitDisc();
        callbacksRef.current.onStop?.();
      }
      const blinkOn = Math.floor(beat / BLINK_MS) % 2 === 0;
      drawFrame(ctx!, scene, {
        rotation: restRotation,
        highlight: Math.min(1, beat / HIGHLIGHT_FADE_MS),
        kick,
        isBulbLit: () => blinkOn,
      });
    }

    function animate(ts: number): void {
      startTime ??= ts;
      const elapsed = ts - startTime;
      kick *= Math.pow(PIN_SETTLE_PER_FRAME, Math.max(0, ts - previousTime) / FRAME_MS);
      previousTime = ts;
      if (elapsed < spinMs) {
        spinFrame(elapsed);
      } else {
        beatFrame(elapsed - spinMs);
      }
      if (elapsed < durationMs) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        callbacksRef.current.onDone();
      }
    }

    drawFrame(ctx, scene, { rotation: 0, highlight: 0, kick: 0, isBulbLit: allBulbsLit });
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    };
  }, [movies, weights, winnerIndex, durationMs]);

  return (
    <div className={styles.wrapper} aria-hidden>
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}
