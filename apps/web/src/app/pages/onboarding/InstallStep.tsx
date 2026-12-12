import { Smartphone } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import InstallButton from './InstallButton';
import styles from './OnboardingSteps.module.css';

export default function InstallStep() {
  return (
    <div className={styles.stack}>
      <span className={styles.stepIcon} aria-hidden="true">
        <Smartphone size={ICON_SIZE['4xl']} />
      </span>
      <InstallButton />
    </div>
  );
}
