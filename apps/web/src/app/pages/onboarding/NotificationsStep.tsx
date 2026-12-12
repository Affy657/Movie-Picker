import { Bell, Check, CircleCheck } from 'lucide-react';
import { usePushNotifications } from '@/features/notifications/hooks/usePushNotifications';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import InstallButton from './InstallButton';
import styles from './OnboardingSteps.module.css';

const HIGHLIGHTED_PREFERENCES: ReadonlyArray<TranslationKey> = [
  'notifications.prefParticipantJoined',
  'notifications.prefMoviePicked',
  'notifications.prefEventReminder1h',
];

function PushSubscription() {
  const { t } = useTranslation();
  const { permission, subscribed, loading, error, subscribe } = usePushNotifications();

  let action;
  if (subscribed) {
    action = (
      <p className={styles.success}>
        <CircleCheck size={ICON_SIZE.lg} aria-hidden />
        {t('onboarding.notifications.enabled')}
      </p>
    );
  } else if (permission === 'denied') {
    action = <p className={styles.lead}>{t('notifications.permissionDenied')}</p>;
  } else {
    action = (
      <Button variant="primary" fullWidth loading={loading} onClick={() => void subscribe()}>
        {t('onboarding.notifications.enable')}
      </Button>
    );
  }

  return (
    <>
      <ul className={styles.checks}>
        {HIGHLIGHTED_PREFERENCES.map((key) => (
          <li key={key} className={styles.check}>
            <Check size={ICON_SIZE.md} aria-hidden className={styles.checkIcon} />
            <span>{t(key)}</span>
          </li>
        ))}
      </ul>
      {action}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <p className={styles.note}>{t('onboarding.notifications.hint')}</p>
    </>
  );
}

export default function NotificationsStep({
  needsHomeScreen,
}: Readonly<{ needsHomeScreen: boolean }>) {
  const { t } = useTranslation();

  return (
    <div className={styles.stack}>
      <span className={styles.stepIcon} aria-hidden="true">
        <Bell size={ICON_SIZE['4xl']} />
      </span>
      {needsHomeScreen ? (
        <>
          <p className={styles.centeredLead}>{t('notifications.unsupportedIos')}</p>
          <InstallButton />
        </>
      ) : (
        <PushSubscription />
      )}
    </div>
  );
}
