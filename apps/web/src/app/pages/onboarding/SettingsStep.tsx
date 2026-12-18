import AccentColorPicker from '@/app/components/AccentColorPicker';
import RatingScaleToggle from '@/app/components/RatingScaleToggle';
import ThemeToggle from '@/app/components/ThemeToggle';
import { useTranslation } from '@/shared/i18n';
import styles from './OnboardingSteps.module.css';

export default function SettingsStep() {
  const { t } = useTranslation();

  return (
    <div className={styles.stack}>
      <div className={styles.setting}>
        <span className="label" id="onboarding-theme-label">
          {t('auth.account.themeLabel')}
        </span>
        <ThemeToggle id="onboarding-theme" ariaLabelledBy="onboarding-theme-label" />
      </div>
      <div className={styles.setting}>
        <span className="label" id="onboarding-accent-label">
          {t('auth.account.accentColorLabel')}
        </span>
        <AccentColorPicker id="onboarding-accent" ariaLabelledBy="onboarding-accent-label" />
      </div>
      <div className={styles.setting}>
        <span className="label" id="onboarding-rating-scale-label">
          {t('auth.account.ratingScaleLabel')}
        </span>
        <RatingScaleToggle
          id="onboarding-rating-scale"
          ariaLabelledBy="onboarding-rating-scale-label"
        />
      </div>
    </div>
  );
}
