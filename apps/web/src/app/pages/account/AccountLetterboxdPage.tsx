import { useTranslation } from '@/shared/i18n';
import LetterboxdExportSection from '@/features/letterboxd/components/LetterboxdExportSection';
import LetterboxdSyncSection from '@/features/letterboxd/components/LetterboxdSyncSection';
import styles from '@/shared/components/SettingsSection.module.css';

export default function AccountLetterboxdPage() {
  const { t } = useTranslation();

  return (
    <>
      <div className={styles.panelHead}>
        <h2 id="account-letterboxd-heading" className={styles.panelHeading}>
          {t('auth.account.letterboxdTitle')}
        </h2>
      </div>

      <LetterboxdSyncSection />
      <LetterboxdExportSection />
    </>
  );
}
