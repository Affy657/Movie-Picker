import { useEffect, useRef } from 'react';
import { readCssToken } from '@/shared/utils/cssToken';
import { useDocumentVisible } from '@/shared/hooks/useDocumentVisible';
import { readPopcornBest } from './popcornBest';
import { readPopcornPalette, readPopcornSkinPalette } from './popcornPalette';
import { drawPopcornRunner, POPCORN_RUNNER } from './drawPopcornRunner';
import { readPopcornSkin, wornPopcornSkin } from './popcornSkins';
import styles from './PopcornRunner.module.css';

const STILL_FRAME_SECONDS = 0.6;
const MAX_DENSITY = 2;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export default function PopcornRunner() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageVisible = useDocumentVisible();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const density = Math.min(MAX_DENSITY, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(POPCORN_RUNNER.width * density);
    canvas.height = Math.round(POPCORN_RUNNER.height * density);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const root = document.documentElement;
    const palette = readPopcornPalette(root);
    const skin = readPopcornSkinPalette(
      wornPopcornSkin(readPopcornSkin(), readPopcornBest()),
      root
    );
    const draw = (time: number) =>
      drawPopcornRunner(
        ctx,
        { palette, skin, ground: readCssToken('--color-border', canvas) },
        time
      );

    draw(STILL_FRAME_SECONDS);
    if (!pageVisible || prefersReducedMotion() || typeof IntersectionObserver === 'undefined')
      return;

    let frame = 0;
    let onScreen = false;
    const tick = (now: number) => {
      frame = 0;
      if (!onScreen) return;
      draw(now / 1000);
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      if (onScreen && !frame) frame = requestAnimationFrame(tick);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [pageVisible]);

  return <canvas ref={canvasRef} className={styles.canvas} />;
}
