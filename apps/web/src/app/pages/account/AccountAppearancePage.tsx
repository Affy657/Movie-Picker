import { useState } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import Card from '@/shared/components/Card';
import Field from '@/shared/components/Field';
import ToggleRow from '@/shared/components/ToggleRow';
import {
  haptic,
  hapticsEnabled,
  hapticsSupported,
  setHapticsEnabled,
} from '@/shared/utils/haptics';
import { useTranslation } from '@/shared/i18n';
import AccentColorPicker from '@/app/components/AccentColorPicker';
import LanguageSelector from '@/app/components/LanguageSelector';
import RatingScaleToggle from '@/app/components/RatingScaleToggle';
import ThemeToggle from '@/app/components/ThemeToggle';
import styles from '@/shared/components/SettingsSection.module.css';
import AccountSavedChip from './AccountSavedChip';
import { useSavedFlash } from './useSavedFlash';

export default function AccountAppearancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [saved, flashSaved] = useSavedFlash();

  return (
    <>
      <div className={styles.panelHead}>
        <h2 id="account-appearance-heading" className={styles.panelHeading}>
          {t('auth.account.appearanceTitle')}
        </h2>
        <AccountSavedChip visible={saved} />
      </div>

      <Card padding="none" elevation="sm" className={styles.card}>
        <div className={styles.field}>
          <Field label={t('auth.account.languageLabel')} htmlFor="account-language">
            {({ id, labelId }) => <LanguageSelector id={id} ariaLabelledBy={labelId} />}
          </Field>
        </div>

        <div className={styles.field}>
          <span className="label" id="account-theme-label">
            {t('auth.account.themeLabel')}
          </span>
          <ThemeToggle
            id="account-theme"
            ariaLabelledBy="account-theme-label"
            onSaved={flashSaved}
          />
        </div>

        <div className={styles.field}>
          <span className="label" id="account-accent-label">
            {t('auth.account.accentColorLabel')}
          </span>
          <AccentColorPicker
            id="account-accent"
            ariaLabelledBy="account-accent-label"
            onSaved={flashSaved}
          />
        </div>

        {user && (
          <div className={styles.field}>
            <span className="label" id="account-rating-scale-label">
              {t('auth.account.ratingScaleLabel')}
            </span>
            <RatingScaleToggle
              id="account-rating-scale"
              ariaLabelledBy="account-rating-scale-label"
              onSaved={flashSaved}
            />
          </div>
        )}

        {hapticsSupported() ? <HapticsRow onSaved={flashSaved} /> : null}
      </Card>
    </>
  );
}

function HapticsRow({ onSaved }: Readonly<{ onSaved: () => void }>) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(hapticsEnabled);
  return (
    <ToggleRow
      title={t('auth.account.hapticsTitle')}
      description={t('auth.account.hapticsHint')}
      checked={enabled}
      onChange={(checked) => {
        setHapticsEnabled(checked);
        setEnabled(checked);
        if (checked) haptic('tap');
        onSaved();
      }}
      className={styles.field}
    />
  );
}
