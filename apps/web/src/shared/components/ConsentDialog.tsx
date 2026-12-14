import { useEffect, useId, useState } from 'react';
import { useTranslation } from '@/shared/i18n';
import { useConsent } from '@/shared/contexts/ConsentContext';
import ToggleRow from './ToggleRow';
import styles from './ConsentDialog.module.css';
import Modal, { ModalActions, ModalBody, ModalFooter } from './Modal';
import Button from '@/shared/components/Button';

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function ConsentDialog({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { analytics, acceptAll, rejectAll, savePreferences } = useConsent();
  const [analyticsChecked, setAnalyticsChecked] = useState(analytics);
  const reactId = useId();
  const titleId = `consent-dialog-title-${reactId}`;
  const descriptionId = `consent-dialog-description-${reactId}`;

  useEffect(() => {
    if (open) setAnalyticsChecked(analytics);
  }, [open, analytics]);

  function handleSave() {
    savePreferences({ analytics: analyticsChecked });
    onClose();
  }

  function handleAcceptAll() {
    acceptAll();
    onClose();
  }

  function handleRejectAll() {
    rejectAll();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      column
      ariaLabelledBy={titleId}
      ariaDescribedBy={descriptionId}
    >
      <ModalBody>
        <h2 id={titleId} className={styles.title}>
          {t('consent.dialog.title')}
        </h2>
        <p id={descriptionId} className={styles.description}>
          {t('consent.dialog.description')}
        </p>

        <ul className={styles.categories}>
          <li className={styles.category}>
            <span className={styles.categoryInfo}>
              <strong className={styles.categoryName}>{t('consent.dialog.functional')}</strong>
              <span className={styles.categoryDesc}>{t('consent.dialog.functionalDesc')}</span>
            </span>
            <span className={styles.required}>{t('consent.dialog.required')}</span>
          </li>
          <li className={styles.category}>
            <ToggleRow
              className={styles.toggle}
              title={t('consent.dialog.analytics')}
              description={t('consent.dialog.analyticsDesc')}
              checked={analyticsChecked}
              onChange={setAnalyticsChecked}
            />
          </li>
          <li className={styles.category}>
            <span className={styles.categoryInfo}>
              <strong className={styles.categoryName}>{t('consent.dialog.errorMonitoring')}</strong>
              <span className={styles.categoryDesc}>{t('consent.dialog.errorMonitoringDesc')}</span>
            </span>
            <span className={styles.required}>{t('consent.dialog.required')}</span>
          </li>
        </ul>
      </ModalBody>

      <ModalFooter>
        <ModalActions>
          <Button type="button" onClick={handleRejectAll}>
            {t('consent.dialog.rejectAll')}
          </Button>
          <Button type="button" onClick={handleSave}>
            {t('consent.dialog.save')}
          </Button>
          <Button type="button" variant="primary" onClick={handleAcceptAll}>
            {t('consent.dialog.acceptAll')}
          </Button>
        </ModalActions>
      </ModalFooter>
    </Modal>
  );
}
