import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { Download, Trash2 } from 'lucide-react';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { deleteAccount, downloadMyDataExport } from '@/features/auth/api/authApi';
import type { UserProfile } from '@/features/auth/types';
import { ROUTES } from '@/app/routes';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Field from '@/shared/components/Field';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { ACCOUNT_DELETED_STATE } from './accountDeletedState';

function DataExportRow() {
  const { t } = useTranslation();
  const exportAction = useCallback(() => downloadMyDataExport(), []);
  const {
    run: runExport,
    loading: exporting,
    error: exportError,
  } = useAsyncAction(exportAction, t('auth.account.exportDataError'));

  return (
    <div className={sharedStyles.row}>
      <Download size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
      <div className={sharedStyles.rowMain}>
        <p className={sharedStyles.rowLabel}>{t('auth.account.exportDataTitle')}</p>
        <p className={sharedStyles.rowSub}>{t('auth.account.exportDataDescription')}</p>
        {exportError && (
          <p className="error" role="alert">
            {exportError}
          </p>
        )}
      </div>
      <Button type="button" disabled={exporting} onClick={() => void runExport()}>
        {exporting ? t('auth.account.exportDataSubmitting') : t('auth.account.exportDataButton')}
      </Button>
    </div>
  );
}

function DeleteAccountZone({ hasPassword }: Readonly<{ hasPassword: boolean }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { endSession } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [value, setValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const deleteAction = useCallback(async () => {
    await deleteAccount(hasPassword ? { password: value } : { confirmation: value });
    await endSession();
    void navigate(ROUTES.home, { replace: true, state: ACCOUNT_DELETED_STATE });
  }, [hasPassword, value, endSession, navigate]);

  const {
    run: runDelete,
    loading: deleting,
    error: apiError,
    clearError,
  } = useAsyncAction(
    deleteAction,
    t(
      hasPassword
        ? 'auth.account.deleteAccountFallbackError'
        : 'auth.account.deleteAccountConfirmationFallbackError'
    )
  );

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    clearError();
    if (!value) {
      setValidationError(
        t(
          hasPassword
            ? 'auth.account.deleteAccountPasswordRequired'
            : 'auth.account.deleteAccountConfirmationRequired'
        )
      );
      return;
    }
    void runDelete();
  };

  const cancel = () => {
    setConfirming(false);
    setValue('');
    setValidationError(null);
    clearError();
  };

  const errorMsg = validationError ?? apiError;

  return (
    <div className={sharedStyles.dangerZone}>
      <p className={sharedStyles.cardTitle}>
        <Trash2 size={ICON_SIZE.sm} aria-hidden />
        <span>{t('auth.account.deleteAccountSectionTitle')}</span>
      </p>
      <p>{t('auth.account.deleteAccountDescription')}</p>

      {!confirming ? (
        <Button type="button" tone="danger" onClick={() => setConfirming(true)}>
          {t('auth.account.deleteAccountButton')}
        </Button>
      ) : (
        <form onSubmit={handleSubmit} className="form" autoComplete="off">
          {errorMsg && (
            <p id="delete-account-error" className="error" role="alert">
              {errorMsg}
            </p>
          )}
          <Field
            label={t(
              hasPassword
                ? 'auth.account.deleteAccountPasswordLabel'
                : 'auth.account.deleteAccountConfirmationLabel'
            )}
            htmlFor="delete-account-value"
          >
            {({ id }) => (
              <input
                id={id}
                type={hasPassword ? 'password' : 'text'}
                className="input"
                autoComplete={hasPassword ? 'current-password' : 'off'}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setValidationError(null);
                  clearError();
                }}
                aria-describedby={errorMsg ? 'delete-account-error' : undefined}
              />
            )}
          </Field>
          <div className="nav-actions">
            <Button type="submit" tone="danger" loading={deleting}>
              {deleting
                ? t('auth.account.deleteAccountSubmitting')
                : t('auth.account.deleteAccountConfirmButton')}
            </Button>
            <Button type="button" onClick={cancel} disabled={deleting}>
              {t('auth.account.deleteAccountCancel')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AccountDataPage({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();

  return (
    <>
      <div className={sharedStyles.panelHead}>
        <h2 id="account-data-heading" className={sharedStyles.panelHeading}>
          {t('auth.account.dataTitle')}
        </h2>
      </div>

      <Card padding="none" elevation="sm" className={sharedStyles.card}>
        <DataExportRow />
      </Card>

      <DeleteAccountZone hasPassword={user.hasPassword} />
    </>
  );
}
