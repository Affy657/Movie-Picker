import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { motionAllowed } from '@/shared/utils/motion';
import { CLAP, CLAP_MOTION, type ClapTrack } from './brandArt';
import styles from './Brand.module.css';

type BrandAnimation = 'loop' | 'once';

type BrandMarkProps = {
  readonly animation?: BrandAnimation;
  readonly onAnimationEnd?: () => void;
  readonly className?: string;
};

const CLAP_TRACK_SELECTOR = 'animate, animateTransform';

function ClapTracks({
  tracks,
  animation,
}: Readonly<{ tracks: readonly ClapTrack[]; animation: BrandAnimation | undefined }>) {
  if (!animation) return null;
  return tracks.map((track) => {
    const timing = {
      dur: CLAP_MOTION.duration,
      begin: 'indefinite',
      repeatCount: animation === 'loop' ? 'indefinite' : undefined,
      calcMode: 'spline',
      values: track.values.join(';'),
      keyTimes: track.keyTimes.join(';'),
      keySplines: track.keySplines.join(';'),
    };
    return track.attribute === 'opacity' ? (
      <animate key="opacity" attributeName="opacity" {...timing} />
    ) : (
      <animateTransform
        key={track.type}
        attributeName="transform"
        type={track.type}
        additive={track.additive}
        {...timing}
      />
    );
  });
}

function useClapClock(animation: BrandAnimation | undefined, onAnimationEnd?: () => void) {
  const markRef = useRef<SVGSVGElement>(null);
  const onAnimationEndRef = useRef(onAnimationEnd);

  useEffect(() => {
    onAnimationEndRef.current = onAnimationEnd;
  });

  useEffect(() => {
    const mark = markRef.current;
    if (!animation || !mark) return undefined;
    const tracks = mark.querySelectorAll<SVGAnimationElement>(CLAP_TRACK_SELECTOR);
    const leadTrack = tracks[0];
    const finish = () => onAnimationEndRef.current?.();
    leadTrack?.addEventListener('endEvent', finish);
    if (motionAllowed()) {
      for (const track of tracks) track.beginElement();
    }
    return () => leadTrack?.removeEventListener('endEvent', finish);
  }, [animation]);

  return markRef;
}

export function BrandMark({ animation, onAnimationEnd, className }: BrandMarkProps) {
  const markRef = useClapClock(animation, onAnimationEnd);
  const { x, y, width, height, rx } = CLAP.body;
  const bar = CLAP.bar;
  return (
    <svg
      ref={markRef}
      viewBox={CLAP.viewBox}
      className={clsx(styles.mark, className)}
      aria-hidden="true"
      focusable="false"
    >
      <g transform={CLAP.transform}>
        <g>
          <ClapTracks tracks={CLAP_MOTION.body} animation={animation} />
          <rect x={x} y={y} width={width} height={height} rx={rx} className={styles.clap} />
          <path d={CLAP.play} className={styles.ink} />
        </g>
        <g transform={CLAP.barRest}>
          <ClapTracks tracks={CLAP_MOTION.bar} animation={animation} />
          <rect
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            rx={bar.rx}
            className={styles.clap}
          />
          <path d={CLAP.stripes} className={styles.ink} />
        </g>
        {animation ? (
          <path d={CLAP.spark} className={styles.spark} opacity={0}>
            <ClapTracks tracks={CLAP_MOTION.spark} animation={animation} />
          </path>
        ) : null}
      </g>
    </svg>
  );
}
