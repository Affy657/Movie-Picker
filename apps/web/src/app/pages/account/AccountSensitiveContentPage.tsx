import { useId } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useOptimisticProfilePatch } from '@/features/auth/hooks/useOptimisticProfilePatch';
import { TRIGGER_WARNINGS, type TriggerWarning } from '@/features/movies/utils/triggerWarnings';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import ToggleRow from '@/shared/components/ToggleRow';
import { useTranslation } from '@/shared/i18n';
import styles from '@/shared/components/SettingsSection.module.css';
import AccountSavedChip from './AccountSavedChip';
import { useSavedFlash } from './useSavedFlash';

function withVisibility(
  hidden: readonly TriggerWarning[],
  warning: TriggerWarning,
  visible: boolean
): TriggerWarning[] {
  return TRIGGER_WARNINGS.filter((candidate) =>
    candidate === warning ? !visible : hidden.includes(candidate)
  );
}

export default function AccountSensitiveContentPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [saved, flashSaved] = useSavedFlash();
  const { error, apply } = useOptimisticProfilePatch('auth.account.triggerWarningsSaveError');
  const titleId = useId();
  const hidden = user?.hiddenTriggerWarnings ?? [];
  const allHidden = TRIGGER_WARNINGS.every((warning) => hidden.includes(warning));

  const save = (hiddenTriggerWarnings: TriggerWarning[]) => {
    apply({ hiddenTriggerWarnings }, async () => flashSaved());
  };

  return (
    <>
      <div className={styles.panelHead}>
        <h2 id="account-sensitive-heading" className={styles.panelHeading}>
          {t('auth.account.sensitiveContentTitle')}
        </h2>
        <AccountSavedChip visible={saved} />
      </div>

      <Card
        as="section"
        aria-labelledby={titleId}
        padding="none"
        elevation="sm"
        className={styles.card}
      >
        <div className={styles.groupHead}>
          <div className={styles.rowMain}>
            <h3 id={titleId} className={styles.groupTitle}>
              {t('auth.account.triggerWarningsTitle')}
            </h3>
            <p className={styles.rowSub}>{t('auth.account.triggerWarningsHint')}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => save(allHidden ? [] : [...TRIGGER_WARNINGS])}
          >
            {allHidden
              ? t('auth.account.triggerWarningsShowAll')
              : t('auth.account.triggerWarningsHideAll')}
          </Button>
        </div>
        {TRIGGER_WARNINGS.map((warning) => (
          <ToggleRow
            key={warning}
            title={t(`movies.triggerWarnings.${warning}`)}
            checked={!hidden.includes(warning)}
            onChange={(visible) => save(withVisibility(hidden, warning, visible))}
            className={styles.toggleRow}
          />
        ))}
        {error ? (
          <p className={`error ${styles.cardError}`} role="alert">
            {error}
          </p>
        ) : null}
      </Card>
    </>
  );
}
