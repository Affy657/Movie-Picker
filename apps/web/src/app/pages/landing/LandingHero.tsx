import { useState } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router';
import { Play } from 'lucide-react';
import Avatar from '@/shared/components/Avatar';
import Button, { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { ROUTES } from '@/app/routes';
import PresentationVideoDialog from '../home/PresentationVideoDialog';
import EventPreviewCard from './EventPreviewCard';
import demo from './landingDemo.module.css';
import shared from './landingShared.module.css';
import styles from './LandingHero.module.css';

export default function LandingHero() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isSignedIn = !!user;
  const [videoOpen, setVideoOpen] = useState(false);

  return (
    <section className={clsx('on-dark', shared.ink, styles.hero)} aria-labelledby="landing-hero">
      <div className={clsx(shared.container, styles.grid)}>
        <div className={styles.copy}>
          <span className={styles.badge}>
            <span className={styles.badgeDot} aria-hidden="true" />
            <span className={clsx(shared.eyebrow, styles.badgeText)}>
              {t('landing.hero.badge')}
            </span>
          </span>

          <h1 className={shared.display} id="landing-hero">
            {t('landing.hero.titleLead')}{' '}
            <span className={shared.accent}>{t('landing.hero.titleAccent')}</span>
          </h1>

          <p className={shared.lead}>{t('landing.hero.lead')}</p>

          <div className={styles.ctas}>
            <Link
              to={isSignedIn ? ROUTES.createEvent : ROUTES.register}
              className={buttonClass({ variant: 'primary', size: 'lg' })}
            >
              {isSignedIn ? t('events.myEvents.createCta') : t('home.ctaRegister')}
            </Link>
            <Button size="lg" onClick={() => setVideoOpen(true)}>
              <Play size={ICON_SIZE.sm} aria-hidden />
              {t('home.visitor.watchVideo')}
            </Button>
          </div>

          <p className={styles.note}>
            <span>{t('landing.hero.free')}</span>
            {isSignedIn ? null : (
              <span>
                {t('landing.hero.alreadyAccount')}{' '}
                <Link to={ROUTES.login} className={styles.quietLink}>
                  {t('home.ctaLogin')}
                </Link>
              </span>
            )}
          </p>
        </div>

        <div className={styles.stage}>
          <EventPreviewCard />

          <p className={clsx(demo.floatNote, demo.floatNoteA)}>
            <Avatar avatarId={null} pseudo="Sam" size="xs" />
            {t('landing.demo.noteProposed')} <strong>Parasite</strong>
          </p>
          <p className={clsx(demo.floatNote, demo.floatNoteB)}>
            <Avatar avatarId={null} pseudo="Inès" size="xs" />
            {t('landing.demo.noteVoted')} <strong>Whiplash</strong>
          </p>
        </div>
      </div>
      <PresentationVideoDialog open={videoOpen} onClose={() => setVideoOpen(false)} />
    </section>
  );
}
