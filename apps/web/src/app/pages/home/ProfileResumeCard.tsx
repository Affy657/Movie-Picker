import { useState } from 'react';
import { Link } from 'react-router';
import { X } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { useTranslation } from '@/shared/i18n';
import Avatar from '@/shared/components/Avatar';
import { buttonClass, withNudgedText } from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { endOnboarding, readOnboarding } from '@/features/auth/welcome';
import type { UserProfile } from '@/features/auth/types';
import styles from './ProfileResumeCard.module.css';

export default function ProfileResumeCard({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(() => readOnboarding() !== null);
  if (!pending) return null;

  const dismiss = () => {
    endOnboarding();
    setPending(false);
  };

  return (
    <Card className={styles.card} padding="md" radius="lg">
      <Avatar
        avatarId={user.avatarId}
        pseudo={user.displayName}
        size="lg"
        frame={user.avatarFrame}
      />
      <div className={styles.text}>
        <h2 className={styles.title}>{t('onboarding.resume.title')}</h2>
        <p className={styles.body}>{t('onboarding.resume.body')}</p>
        <Link to={ROUTES.welcome} className={buttonClass({ variant: 'primary', size: 'sm' })}>
          {withNudgedText(t('onboarding.resume.action'))}
        </Link>
      </div>
      <IconButton
        ariaLabel={t('onboarding.resume.dismiss')}
        size="sm"
        className={styles.dismiss}
        onClick={dismiss}
      >
        <X size={ICON_SIZE.md} aria-hidden />
      </IconButton>
    </Card>
  );
}
