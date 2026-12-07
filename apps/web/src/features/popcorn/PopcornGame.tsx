import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from '@/shared/i18n';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import type { PopcornLabels } from './drawPopcornRun';
import { startPopcornLoop, type PopcornLoop } from './popcornLoop';
import styles from './PopcornGame.module.css';

const JUMP_KEYS = new Set([' ', 'ArrowUp', 'Enter']);

export default function PopcornGame() {
  const { t } = useTranslation();
  const keyboard = useHasHoverCapability();
  const hintId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<PopcornLoop | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const labels = useMemo<PopcornLabels>(
    () => ({
      best: t('popcorn.best'),
      start: t(keyboard ? 'popcorn.startKeyboard' : 'popcorn.startTouch'),
      over: t('popcorn.over'),
      newBest: t('popcorn.newBest'),
      replay: t(keyboard ? 'popcorn.replayKeyboard' : 'popcorn.replayTouch'),
    }),
    [keyboard, t]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loop = startPopcornLoop({
      canvas,
      labels,
      onOver: ({ score, newBest }) =>
        setAnnouncement(t(newBest ? 'popcorn.announceNewBest' : 'popcorn.announceOver', { score })),
    });
    loopRef.current = loop;
    return () => {
      loop.stop();
      loopRef.current = null;
    };
  }, [labels, t]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!JUMP_KEYS.has(event.key)) return;
    event.preventDefault();
    if (!event.repeat) loopRef.current?.press();
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!JUMP_KEYS.has(event.key)) return;
    event.preventDefault();
    loopRef.current?.release();
  };

  const release = () => loopRef.current?.release();

  return (
    <div className={styles.game}>
      <button
        type="button"
        className={styles.screen}
        aria-label={t('popcorn.screenLabel')}
        aria-describedby={hintId}
        data-autofocus
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onPointerDown={(event) => {
          event.currentTarget.focus();
          loopRef.current?.press();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden />
      </button>
      <p id={hintId} className={styles.hint}>
        {t(keyboard ? 'popcorn.hintKeyboard' : 'popcorn.hintTouch')}
      </p>
      <output className="visually-hidden">{announcement}</output>
    </div>
  );
}
