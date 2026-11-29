import { KeyRound } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './OAuthProviderButtons.module.css';

type PasskeySignInButtonProps = {
  busy: boolean;
  onClick: () => void;
};

export default function PasskeySignInButton({ busy, onClick }: Readonly<PasskeySignInButtonProps>) {
  const { t } = useTranslation();
  return (
    <Button type="button" className={styles.providerButton} loading={busy} onClick={onClick}>
      <KeyRound size={ICON_SIZE.lg} aria-hidden />
      {t('auth.passkeys.continue')}
    </Button>
  );
}
