import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import styles from './GuestKeptNotice.module.css';

export default function GuestKeptNotice() {
  const { t } = useTranslation();
  const { guest } = useAuth();
  if (!guest) return null;
  return <p className={styles.kept}>{t('guest.keptNotice')}</p>;
}
