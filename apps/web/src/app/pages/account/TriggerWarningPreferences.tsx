import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useOptimisticProfilePatch } from '@/features/auth/hooks/useOptimisticProfilePatch';
import { TRIGGER_WARNINGS, type TriggerWarning } from '@/features/movies/utils/triggerWarnings';
import Card from '@/shared/components/Card';
import ToggleRow from '@/shared/components/ToggleRow';
import { useTranslation } from '@/shared/i18n';
import styles from '@/shared/components/SettingsSection.module.css';
import prefStyles from './AccountPreferencesPage.module.css';

function withVisibility(
  hidden: readonly TriggerWarning[],
  warning: TriggerWarning,
  visible: boolean
): TriggerWarning[] {
  return TRIGGER_WARNINGS.filter((candidate) =>
    candidate === warning ? !visible : hidden.includes(candidate)
  );
}

export default function TriggerWarningPreferences({ onSaved }: Readonly<{ onSaved: () => void }>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { error, apply } = useOptimisticProfilePatch('auth.account.triggerWarningsSaveError');
  const hidden = user?.hiddenTriggerWarnings ?? [];

  const change = (warning: TriggerWarning, visible: boolean) => {
    apply({ hiddenTriggerWarnings: withVisibility(hidden, warning, visible) }, async () =>
      onSaved()
    );
  };

  return (
    <Card padding="none" elevation="sm" className={styles.card}>
      <fieldset className={prefStyles.triggerWarnings}>
        <legend className={styles.cardTitle}>
          <span>{t('movies.triggerWarnings.label')}</span>
        </legend>
        <p className={prefStyles.hint}>{t('auth.account.triggerWarningsHint')}</p>
        {TRIGGER_WARNINGS.map((warning) => (
          <ToggleRow
            key={warning}
            title={t(`movies.triggerWarnings.${warning}`)}
            checked={!hidden.includes(warning)}
            onChange={(visible) => change(warning, visible)}
            className={prefStyles.toggle}
          />
        ))}
      </fieldset>
      {error ? (
        <p className={`error ${prefStyles.error}`} role="alert">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
