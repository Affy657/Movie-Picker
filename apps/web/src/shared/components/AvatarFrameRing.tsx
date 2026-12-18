import { useId, type ReactNode } from 'react';
import clsx from 'clsx';
import type { ApiSchemas } from '@/shared/api/contract';
import styles from './AvatarFrameRing.module.css';

export type AvatarFrameId = ApiSchemas['AvatarFrame'];

const KNOWN_FRAMES: Record<AvatarFrameId, true> = {
  flame: true,
  patron: true,
  filmBronze: true,
  filmSilver: true,
  filmGold: true,
  clap: true,
  wheel: true,
  critic: true,
  popcorn: true,
};

export function isKnownAvatarFrame(frame: string | null | undefined): frame is AvatarFrameId {
  return frame != null && Object.hasOwn(KNOWN_FRAMES, frame);
}

const RING_RADIUS = 45;
const RING_GAP_DEGREES = 44;
const GLYPH_TOP = 60 - RING_RADIUS;

function pointOnRing(degrees: number): string {
  const radians = (degrees * Math.PI) / 180;
  const x = 60 + RING_RADIUS * Math.cos(radians);
  const y = 60 + RING_RADIUS * Math.sin(radians);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

const RING_PATH = `M ${pointOnRing(-90 + RING_GAP_DEGREES / 2)} A ${RING_RADIUS} ${RING_RADIUS} 0 1 1 ${pointOnRing(-90 - RING_GAP_DEGREES / 2)}`;

const LEAF = 'M4 20C4 10 9.5 4 20 4c0 10.5-6 16-16 16z';

interface GlyphProps {
  extent: number;
  className?: string;
  children: ReactNode;
}

function Glyph({ extent, className, children }: Readonly<GlyphProps>) {
  const offset = 60 - extent / 2;
  return (
    <g transform={`translate(${offset} ${GLYPH_TOP - extent / 2}) scale(${extent / 24})`}>
      <g className={className}>{children}</g>
    </g>
  );
}

function FilmTier({ label, animated }: Readonly<{ label: string; animated: boolean }>) {
  return (
    <text
      x="60"
      y={GLYPH_TOP + 6}
      textAnchor="middle"
      fontSize={label.length > 1 ? 17 : 19}
      className={clsx(styles.glyph, styles.tier, animated && styles.popLate)}
    >
      {label}
    </text>
  );
}

function emblemOf(frame: AvatarFrameId, animated: boolean): ReactNode {
  const fx = (className: string | undefined) => clsx(styles.glyph, animated && className);
  switch (frame) {
    case 'flame':
      return (
        <Glyph extent={22} className={fx(styles.flicker)}>
          <path d="M12 1.5c1.3 3.6 6.5 6.3 6.5 12.2A6.5 6.5 0 0 1 5.5 13.7c0-2.6 1.2-4.5 2.6-5.8.2 2.2 1.2 3.5 2.6 3.7-.6-3.6.1-7.1 1.3-10.1z" />
        </Glyph>
      );
    case 'patron':
      return (
        <>
          <Glyph extent={20} className={fx(styles.pop)}>
            <path d={LEAF} />
          </Glyph>
          {animated && (
            <>
              <g transform="translate(44 18) scale(0.38)">
                <path d={LEAF} className={clsx(styles.glyph, styles.fall, styles.fallFirst)} />
              </g>
              <g transform="translate(74 20) scale(0.38)">
                <path d={LEAF} className={clsx(styles.glyph, styles.fall, styles.fallSecond)} />
              </g>
            </>
          )}
        </>
      );
    case 'filmBronze':
      return <FilmTier label="5" animated={animated} />;
    case 'filmSilver':
      return <FilmTier label="15" animated={animated} />;
    case 'filmGold':
      return <FilmTier label="30" animated={animated} />;
    case 'clap':
      return (
        <>
          <Glyph extent={21} className={styles.glyph}>
            <path d="M3.5 10.5h17v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
          </Glyph>
          <Glyph extent={21} className={fx(styles.clap)}>
            <path d="M3.2 8.6 19.4 4.2l.9 3.3L4.1 11.9z" />
          </Glyph>
        </>
      );
    case 'wheel':
      return (
        <Glyph extent={21} className={fx(styles.turn)}>
          <path
            fillRule="evenodd"
            d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zm0 3.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z"
          />
          <circle cx="12" cy="12" r="2" />
          <path d="M9.6 0h4.8L12 3.6z" />
        </Glyph>
      );
    case 'critic':
      return (
        <Glyph extent={22} className={fx(styles.twinkle)}>
          <path d="M12 2.2l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17l-5.9 3.3 1.3-6.6L2.5 9.1l6.6-.8z" />
        </Glyph>
      );
    case 'popcorn':
      return (
        <Glyph extent={21} className={fx(styles.bounce)}>
          <path d="M5.5 11h13l-1.7 10.2a1 1 0 0 1-1 .8H8.2a1 1 0 0 1-1-.8z" />
          <path d="M6 10.4a2.6 2.6 0 0 1 2.4-4.1 3.4 3.4 0 0 1 6.4-1.2 2.9 2.9 0 0 1 3.6 4.4 2 2 0 0 1-.3.9z" />
        </Glyph>
      );
  }
}

interface AvatarFrameRingProps {
  frame: AvatarFrameId;
  animated?: boolean;
}

export default function AvatarFrameRing({
  frame,
  animated = false,
}: Readonly<AvatarFrameRingProps>) {
  const gradientId = `avatar-frame-${useId().replaceAll(':', '')}`;
  return (
    <svg
      viewBox="0 0 120 120"
      className={styles.ring}
      data-frame={frame}
      data-animated={animated || undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className={styles.stopStart} />
          <stop offset="0.5" className={styles.stopMiddle} />
          <stop offset="1" className={styles.stopEnd} />
        </linearGradient>
      </defs>
      <path
        d={RING_PATH}
        pathLength={100}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={5}
        strokeLinecap="round"
        className={clsx(animated && styles.draw)}
      />
      {emblemOf(frame, animated)}
    </svg>
  );
}
