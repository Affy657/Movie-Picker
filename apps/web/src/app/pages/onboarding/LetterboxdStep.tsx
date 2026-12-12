import { lazy, Suspense, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import type { UserProfile } from '@/features/auth/types';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import styles from './OnboardingSteps.module.css';

const LetterboxdConnectModal = lazy(
  () => import('@/features/letterboxd/components/LetterboxdConnectModal')
);

export default function LetterboxdStep({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const [connecting, setConnecting] = useState(false);
  const username = user.letterboxdUsername;

  return (
    <div className={styles.stack}>
      <p className={styles.lead}>{t('onboarding.letterboxd.text')}</p>
      {username ? (
        <p className={styles.success}>
          <CircleCheck size={ICON_SIZE.lg} aria-hidden />
          {t('onboarding.letterboxd.connected', { username })}
        </p>
      ) : (
        <Button fullWidth onClick={() => setConnecting(true)}>
          {t('onboarding.letterboxd.connect')}
        </Button>
      )}
      {connecting && (
        <Suspense fallback={null}>
          <LetterboxdConnectModal open onClose={() => setConnecting(false)} />
        </Suspense>
      )}
    </div>
  );
}
