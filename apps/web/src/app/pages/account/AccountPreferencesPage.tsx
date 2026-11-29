import { useAuth } from '@/features/auth/contexts/AuthContext';
import Card from '@/shared/components/Card';
import { useTranslation } from '@/shared/i18n';
import ThemeToggle from '@/app/components/ThemeToggle';
import LanguageSelector from '@/app/components/LanguageSelector';
import { Link } from 'react-router';
import { AccentColorSummary } from '@/app/components/AccentColorPicker';
import { ROUTES } from '@/app/routes';
import prefStyles from './AccountPreferencesPage.module.css';
import RatingScaleToggle from '@/app/components/RatingScaleToggle';
import AccountSavedChip from './AccountSavedChip';
import { useSavedFlash } from './useSavedFlash';
import styles from '@/shared/components/SettingsSection.module.css';
import Field from '@/shared/components/Field';
import TriggerWarningPreferences from './TriggerWarningPreferences';

export default function AccountPreferencesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [saved, flashSaved] = useSavedFlash();

  return (
    <>
      <div className={styles.panelHead}>
        <h2 id="account-preferences-heading" className={styles.panelHeading}>
          {t('auth.account.preferencesTitle')}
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
          <span className="label">{t('auth.account.accentColorLabel')}</span>
          <div className={prefStyles.colorRow}>
            <AccentColorSummary color={user?.accentColor ?? 'default'} />
            <Link to={`${ROUTES.accountProfile}#couleur`} className={prefStyles.colorLink}>
              {t('auth.account.accentColorProfileLink')}
            </Link>
          </div>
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
      </Card>

      {user && <TriggerWarningPreferences onSaved={flashSaved} />}
    </>
  );
}
