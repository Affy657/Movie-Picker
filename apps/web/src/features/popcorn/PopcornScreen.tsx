import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronUp } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import type { PopcornLabels, PopcornMode } from './drawPopcornRun';
import { popcornWeeklyRandom, popcornWeekKey } from './popcornWeekly';
import {
  startPopcornLoop,
  type PopcornLoop,
  type PopcornRecords,
  type PopcornResult,
  type PopcornRival,
} from './popcornLoop';
import type { PopcornSkinId } from './popcornSkins';
import type { PopcornSound } from './popcornSound';
import styles from './PopcornGame.module.css';

const JUMP_KEYS = new Set([' ', 'ArrowUp', 'Enter']);
const DROP_KEYS = new Set(['ArrowDown', 's', 'S']);
const PAUSE_KEYS = new Set(['p', 'P']);
const SWIPE_DROP_PX = 24;

type PopcornScreenProps = {
  mode: PopcornMode;
  labels: PopcornLabels;
  skin: PopcornSkinId;
  records: PopcornRecords;
  rivals: ReadonlyArray<PopcornRival>;
  sound: PopcornSound;
  hintId: string;
  reducedMotion: boolean;
  touchPad: boolean;
  onOver: (result: PopcornResult) => void;
};

function courseRandom(mode: PopcornMode) {
  if (mode === 'free') return () => Math.random;
  return () => popcornWeeklyRandom(popcornWeekKey(new Date()));
}

export default function PopcornScreen({
  mode,
  labels,
  skin,
  records,
  rivals,
  sound,
  hintId,
  reducedMotion,
  touchPad,
  onOver,
}: Readonly<PopcornScreenProps>) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<PopcornLoop | null>(null);
  const swipeRef = useRef<{ startY: number; dropped: boolean } | null>(null);
  const latest = useRef({ labels, skin, records, rivals, onOver });
  latest.current = { labels, skin, records, rivals, onOver };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loop = startPopcornLoop({
      canvas,
      labels: latest.current.labels,
      mode,
      skin: latest.current.skin,
      records: latest.current.records,
      sound,
      reducedMotion,
      createCourseRandom: courseRandom(mode),
      onOver: (result) => latest.current.onOver(result),
    });
    loop.setRivals(latest.current.rivals);
    loopRef.current = loop;
    return () => {
      loop.stop();
      loopRef.current = null;
    };
  }, [mode, reducedMotion, sound]);

  useEffect(() => loopRef.current?.setLabels(labels), [labels]);

  useEffect(() => loopRef.current?.setSkin(skin), [skin]);
  useEffect(() => loopRef.current?.setRecords(records), [records]);
  useEffect(() => loopRef.current?.setRivals(rivals), [rivals]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const loop = loopRef.current;
    if (JUMP_KEYS.has(event.key)) {
      event.preventDefault();
      if (!event.repeat) loop?.press();
      return;
    }
    if (DROP_KEYS.has(event.key)) {
      event.preventDefault();
      loop?.drop();
      return;
    }
    if (PAUSE_KEYS.has(event.key)) {
      event.preventDefault();
      if (!event.repeat) loop?.togglePause();
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!JUMP_KEYS.has(event.key)) return;
    event.preventDefault();
    loopRef.current?.release();
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.focus({ preventScroll: true });
    swipeRef.current = { startY: event.clientY, dropped: false };
    loopRef.current?.press();
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.dropped || event.clientY - swipe.startY <= SWIPE_DROP_PX) return;
    swipe.dropped = true;
    loopRef.current?.drop();
  };

  const release = () => {
    swipeRef.current = null;
    loopRef.current?.release();
  };

  return (
    <button
      type="button"
      className={styles.screen}
      aria-label={t('popcorn.screenLabel')}
      aria-describedby={hintId}
      data-autofocus
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
    >
      <span className={styles.view}>
        <canvas ref={canvasRef} className={styles.canvas} />
      </span>
      {touchPad ? (
        <span className={styles.pad} data-testid="popcorn-pad">
          <ChevronUp size={ICON_SIZE['3xl']} aria-hidden="true" />
        </span>
      ) : null}
    </button>
  );
}
