import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Pause, Play } from 'lucide-react';
import Button, { buttonClass } from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useAfterIdle } from '@/shared/hooks/useAfterIdle';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import PosterWall from '@/features/movies/components/PosterWall';
import PresentationVideoDialog from './PresentationVideoDialog';
import { setHomeSearchHidden } from './homeSearchVisibility';
import previewPhone from './media/presentation-preview-480.mp4';
import previewWide from './media/presentation-preview-720.mp4';
import previewPoster from './media/presentation-preview-poster.jpg';
import styles from './VisitorHero.module.css';

const PHONE_MEDIA = '(max-width: 47.9375rem)';
const REDUCED_MOTION_MEDIA = '(prefers-reduced-motion: reduce)';

function prefersReducedMotion(): boolean {
  return typeof globalThis.matchMedia === 'function' && matchMedia(REDUCED_MOTION_MEDIA).matches;
}

function PresentationPreview({ suspended }: Readonly<{ suspended: boolean }>) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const idle = useAfterIdle();
  const [paused, setPaused] = useState(prefersReducedMotion);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !idle) return;
    if (paused || suspended) {
      video.pause();
      return;
    }
    video.muted = true;
    video.play().catch(() => setPaused(true));
  }, [idle, paused, suspended]);

  return (
    <div className={styles.preview}>
      <video
        ref={videoRef}
        className={styles.previewVideo}
        poster={previewPoster}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src={previewPhone} type="video/mp4" media={PHONE_MEDIA} />
        <source src={previewWide} type="video/mp4" />
      </video>
      <IconButton
        className={styles.previewToggle}
        tone="onPoster"
        shape="round"
        ariaLabel={t(paused ? 'home.visitor.playPreview' : 'home.visitor.pausePreview')}
        onClick={() => setPaused((current) => !current)}
      >
        {paused ? (
          <Play size={ICON_SIZE.sm} aria-hidden />
        ) : (
          <Pause size={ICON_SIZE.sm} aria-hidden />
        )}
      </IconButton>
    </div>
  );
}

export default function VisitorHero() {
  const { t } = useTranslation();
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    setHomeSearchHidden(true);
    return () => setHomeSearchHidden(false);
  }, []);

  return (
    <div className={styles.hero}>
      <PosterWall />
      <div className={styles.inner}>
        <div className={styles.opener}>
          <h1 className={styles.title}>
            {t('home.visitor.titleLead')}{' '}
            <span className={styles.accent}>{t('home.visitor.titleAccent')}</span>
          </h1>
          <p className={styles.lead}>{t('home.visitor.lead')}</p>
          <div className={styles.actions}>
            <Link
              to={ROUTES.createEvent}
              className={buttonClass({ variant: 'primary', size: 'lg' })}
            >
              {t('home.visitor.create')}
            </Link>
            <Button variant="secondary" size="lg" onClick={() => setVideoOpen(true)}>
              <Play size={ICON_SIZE.sm} aria-hidden />
              {t('home.visitor.watchVideo')}
            </Button>
          </div>
          <p className={styles.note}>{t('home.visitor.note')}</p>
        </div>
        <PresentationPreview suspended={videoOpen} />
      </div>
      <PresentationVideoDialog open={videoOpen} onClose={() => setVideoOpen(false)} />
    </div>
  );
}
