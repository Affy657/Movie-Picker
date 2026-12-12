import type { Ref } from 'react';
import { Link } from 'react-router';
import { ROUTES } from '@/app/routes';
import type { UserProfile } from '@/features/auth/types';
import { useOpenCreateEvent } from '@/features/events/components/create-event/createEventDialogContext';
import Avatar from '@/shared/components/Avatar';
import Button, { buttonClass } from '@/shared/components/Button';
import { useTranslation } from '@/shared/i18n';
import styles from './OnboardingPage.module.css';

type Props = {
  user: UserProfile;
  returnTo: string;
  titleRef: Ref<HTMLHeadingElement>;
};

export default function OnboardingDone({ user, returnTo, titleRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const openCreateEvent = useOpenCreateEvent();

  return (
    <div className={styles.done}>
      <Avatar
        avatarId={user.avatarId}
        pseudo={user.displayName}
        size="xl"
        frame={user.avatarFrame}
        halo
        priority
      />
      <h1 ref={titleRef} tabIndex={-1} className={styles.doneTitle}>
        {t('onboarding.done.title', { name: user.displayName })}
      </h1>
      <p className={styles.doneBody}>{t('onboarding.done.body')}</p>
      {returnTo === ROUTES.home ? (
        <div className={styles.doneActions}>
          <Link to={ROUTES.home} className={buttonClass({ className: styles.doneAction })}>
            {t('onboarding.done.explore')}
          </Link>
          <Button variant="primary" className={styles.doneAction} onClick={() => openCreateEvent()}>
            {t('onboarding.done.create')}
          </Button>
        </div>
      ) : (
        <Link to={returnTo} className={buttonClass({ variant: 'primary' })}>
          {t('onboarding.done.continue')}
        </Link>
      )}
    </div>
  );
}
