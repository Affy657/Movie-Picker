import { Smartphone } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import InstallButton from './InstallButton';
import styles from './OnboardingSteps.module.css';

export default function InstallStep() {
  const { t } = useTranslation();

  return (
    <div className={styles.stack}>
      <span className={styles.stepIcon} aria-hidden="true">
        <Smartphone size={ICON_SIZE['4xl']} />
      </span>
      <p className={styles.centeredLead}>{t('onboarding.install.text')}</p>
      <InstallButton />
    </div>
  );
}
