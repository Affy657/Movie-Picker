import { useState } from 'react';
import clsx from 'clsx';
import { avatarPaletteIndex, avatarUrl } from '@/shared/utils/avatar';
import { initialsOf } from '@/shared/utils/initials';
import AvatarFrameRing, { isKnownAvatarFrame, type AvatarFrameId } from './AvatarFrameRing';
import styles from './Avatar.module.css';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  avatarId: string | null | undefined;
  pseudo?: string;
  size?: AvatarSize;
  className?: string;
  priority?: boolean;
  halo?: boolean;
  frame?: AvatarFrameId | null;
  animateFrame?: boolean;
}

const SIZE_PX: Record<AvatarSize, number> = {
  xs: 20,
  sm: 28,
  md: 36,
  lg: 56,
  xl: 96,
};

const INITIALS_FONT_SIZE = 36;
const INITIALS_BASELINE = 62.7;

export default function Avatar({
  avatarId,
  pseudo,
  size = 'md',
  className,
  priority = false,
  halo = false,
  frame = null,
  animateFrame = false,
}: Readonly<AvatarProps>) {
  const px = SIZE_PX[size];
  const [failedAvatarId, setFailedAvatarId] = useState<string | null>(null);
  const drawnFrame = isKnownAvatarFrame(frame) ? frame : null;
  const ring = halo && !drawnFrame ? styles.halo : undefined;
  const faceClassName = drawnFrame ? undefined : className;

  let face;
  if (avatarId && failedAvatarId !== avatarId) {
    face = (
      <img
        src={avatarUrl(avatarId)}
        alt=""
        aria-hidden="true"
        width={px}
        height={px}
        className={clsx(styles.avatar, styles[size], ring, faceClassName)}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        onError={() => setFailedAvatarId(avatarId)}
      />
    );
  } else if (pseudo) {
    face = (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
        className={clsx(styles.avatar, styles.initials, styles[size], ring, faceClassName)}
        data-palette={avatarPaletteIndex(pseudo)}
      >
        <text
          x="50"
          y={INITIALS_BASELINE}
          textAnchor="middle"
          fontSize={INITIALS_FONT_SIZE}
          className={styles.initialsText}
        >
          {initialsOf(pseudo)}
        </text>
      </svg>
    );
  } else {
    face = (
      <span
        aria-hidden="true"
        className={clsx(styles.avatar, styles[size], styles.placeholder, ring, faceClassName)}
      />
    );
  }

  if (!drawnFrame) return face;

  return (
    <span className={clsx(styles.framed, styles[size], className)}>
      {face}
      <AvatarFrameRing frame={drawnFrame} animated={animateFrame} />
      {halo && <span aria-hidden="true" className={styles.frameHalo} />}
    </span>
  );
}
