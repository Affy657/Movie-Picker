import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  deletePasskey,
  getPasskeys,
  patchPasskey,
  type Passkey,
} from '@/features/auth/api/passkeysApi';
import { addPasskey, addPasskeyFailureMessage } from '@/features/auth/passkeys/addPasskey';
import { passkeyActivityLabel, passkeyLabel } from '@/features/auth/passkeys/passkeyLabel';
import { forgetPasskeyHere, passkeysHere } from '@/features/auth/passkeys/passkeysHere';
import { passkeysSupported } from '@/features/auth/passkeys/webauthn';
import type { UserProfile } from '@/features/auth/types';
import { ROUTES, withReturnTo } from '@/app/routes';
import { ApiError } from '@/shared/api/apiError';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Chip from '@/shared/components/Chip';
import Field from '@/shared/components/Field';
import InlineError from '@/shared/components/InlineError';
import PasswordInput from '@/shared/components/PasswordInput';
import { Skeleton } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import styles from './PasskeysCard.module.css';

const TITLE_ID = 'passkeys-title';
const MAX_PASSKEYS = 10;
const NAME_MAX_LENGTH = 40;

type RowMode = 'idle' | 'renaming' | 'confirming';

type PasskeyRowProps = {
  passkey: Passkey;
  here: boolean;
  canDelete: boolean;
  mode: RowMode;
  busy: boolean;
  onRename: () => void;
  onSaveName: (name: string) => void;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
  onCancel: () => void;
};

function RenameForm({
  passkey,
  busy,
  onSave,
  onCancel,
}: Readonly<{
  passkey: Passkey;
  busy: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}>) {
  const { t } = useTranslation();
  const [name, setName] = useState(() => passkeyLabel(passkey, t));
  const [invalid, setInvalid] = useState(false);

  const submit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = name.trim().replaceAll(/\s+/g, ' ');
    if (!cleaned || cleaned.length > NAME_MAX_LENGTH) {
      setInvalid(true);
      return;
    }
    onSave(cleaned);
  };

  return (
    <form className={styles.renameForm} onSubmit={submit} noValidate>
      <Field
        label={t('auth.passkeys.nameLabel')}
        htmlFor={`passkey-name-${passkey.id}`}
        error={invalid ? t('auth.passkeys.nameInvalid') : undefined}
      >
        {({ id, describedBy, invalid: fieldInvalid }) => (
          <input
            id={id}
            className="input"
            value={name}
            maxLength={NAME_MAX_LENGTH + 20}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setInvalid(false);
            }}
            aria-describedby={describedBy}
            aria-invalid={fieldInvalid || undefined}
          />
        )}
      </Field>
      <div className="nav-actions">
        <Button type="submit" variant="primary" loading={busy}>
          {t('auth.passkeys.save')}
        </Button>
        <Button type="button" disabled={busy} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}

function PasskeyRow({
  passkey,
  here,
  canDelete,
  mode,
  busy,
  onRename,
  onSaveName,
  onAskDelete,
  onConfirmDelete,
  onCancel,
}: Readonly<PasskeyRowProps>) {
  const { t, locale } = useTranslation();
  const label = passkeyLabel(passkey, t);

  if (mode === 'confirming') {
    return (
      <div className={sharedStyles.row}>
        <KeyRound size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>
            {t('auth.passkeys.deleteConfirm', { name: label })}
          </p>
          <p className={sharedStyles.rowSub}>{t('auth.passkeys.deleteHint')}</p>
        </div>
        <div className={`nav-actions ${styles.actions}`}>
          <Button type="button" tone="danger" loading={busy} onClick={onConfirmDelete}>
            {t('auth.passkeys.delete')}
          </Button>
          <Button type="button" disabled={busy} onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={sharedStyles.row}>
      <KeyRound size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
      <div className={sharedStyles.rowMain}>
        <p className={`${sharedStyles.rowLabel} ${styles.name}`}>
          <span>{label}</span>
          {here && (
            <Chip tone="success" size="sm">
              {t('auth.passkeys.here')}
            </Chip>
          )}
        </p>
        <p className={sharedStyles.rowSub}>{passkeyActivityLabel(passkey, locale, t)}</p>
        {mode === 'renaming' && (
          <RenameForm passkey={passkey} busy={busy} onSave={onSaveName} onCancel={onCancel} />
        )}
      </div>
      {mode === 'idle' && (
        <div className={`nav-actions ${styles.actions}`}>
          <Button
            type="button"
            aria-label={t('auth.passkeys.renameAriaLabel', { name: label })}
            onClick={onRename}
          >
            {t('auth.passkeys.rename')}
          </Button>
          {canDelete && (
            <Button
              type="button"
              aria-label={t('auth.passkeys.deleteAriaLabel', { name: label })}
              onClick={onAskDelete}
            >
              {t('auth.passkeys.delete')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

type AddStep = 'idle' | 'password' | 'reauthenticate';

function AddPasskeyFooter({
  count,
  lastOnly,
  onAdded,
}: Readonly<{ count: number; lastOnly: boolean; onAdded: (passkey: Passkey) => void }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { endSession } = useAuth();
  const [step, setStep] = useState<AddStep>('idle');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (lastOnly) return <p className={styles.footerText}>{t('auth.passkeys.lastOnly')}</p>;
  if (!passkeysSupported())
    return <p className={styles.footerText}>{t('auth.passkeys.unsupported')}</p>;
  if (count >= MAX_PASSKEYS)
    return <p className={styles.footerText}>{t('auth.passkeys.limitReached')}</p>;

  const add = async (currentPassword?: string) => {
    setBusy(true);
    setError(null);
    try {
      const added = await addPasskey(currentPassword);
      setStep('idle');
      setPassword('');
      onAdded(added);
    } catch (failure) {
      const reason = ApiError.is(failure) ? failure.reason : undefined;
      if (reason === 'current_password_incorrect' && step === 'idle') setStep('password');
      else if (reason === 'reauthentication_required') setStep('reauthenticate');
      else setError(addPasskeyFailureMessage(failure, t));
    } finally {
      setBusy(false);
    }
  };

  const signInAgain = async () => {
    await endSession();
    void navigate(withReturnTo(ROUTES.login, ROUTES.accountSecurity), { replace: true });
  };

  const cancel = () => {
    setStep('idle');
    setPassword('');
    setError(null);
  };

  const errorLine = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );

  if (step === 'reauthenticate') {
    return (
      <div className={styles.footer}>
        <p className={styles.footerText}>{t('auth.passkeys.reauthenticate')}</p>
        <div className="nav-actions">
          <Button type="button" variant="primary" onClick={() => void signInAgain()}>
            {t('auth.passkeys.reauthenticateAction')}
          </Button>
          <Button type="button" onClick={cancel}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    );
  }

  if (step === 'password') {
    return (
      <form
        className={`form ${styles.footer}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (password) void add(password);
        }}
      >
        <p className={styles.footerText}>{t('auth.passkeys.confirmPassword')}</p>
        {errorLine}
        <Field label={t('auth.passkeys.confirmPasswordLabel')} htmlFor="passkey-current-password">
          {({ id, describedBy }) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        <div className="nav-actions">
          <Button type="submit" variant="primary" loading={busy} disabled={!password}>
            {t('auth.passkeys.confirmSubmit')}
          </Button>
          <Button type="button" disabled={busy} onClick={cancel}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className={styles.footer}>
      <p className={styles.footerText}>
        {t(count === 0 ? 'auth.passkeys.empty' : 'auth.passkeys.onePerDevice')}
      </p>
      <Button type="button" loading={busy} onClick={() => void add()}>
        <Plus size={ICON_SIZE.md} aria-hidden />
        {t('auth.passkeys.add')}
      </Button>
      {errorLine}
    </div>
  );
}

function LoadingRow() {
  return (
    <div className={sharedStyles.row}>
      <Skeleton variant="block" width={ICON_SIZE.xl} height={ICON_SIZE.xl} />
      <div className={sharedStyles.rowMain}>
        <Skeleton variant="text" width="40%" />
        <Skeleton variant="text" width="62%" className={styles.skeletonLine} />
      </div>
    </div>
  );
}

export default function PasskeysCard({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const passkeysQuery = useQuery({ queryKey: queryKeys.auth.passkeys, queryFn: getPasskeys });
  const [active, setActive] = useState<{ id: string; mode: RowMode } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const here = passkeysHere();

  const passkeys = passkeysQuery.data ?? [];
  const otherWayIn = user.hasPassword || user.linkedProviders.length > 0;
  const lastOnly = !otherWayIn && passkeys.length <= 1;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.passkeys });
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
  };

  const settle = async (action: () => Promise<void>, done: string, failed: string) => {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await action();
      setNotice(done);
      setActive(null);
    } catch (error) {
      setFailure(ApiError.is(error) && error.reason ? error.message : failed);
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  const open = (id: string, mode: RowMode) => {
    setActive({ id, mode });
    setNotice(null);
    setFailure(null);
  };

  const rename = (passkey: Passkey, name: string) =>
    void settle(
      async () => {
        await patchPasskey(passkey.id, name);
      },
      '',
      t('auth.passkeys.renameFailed')
    );

  const remove = (passkey: Passkey) => {
    const name = passkeyLabel(passkey, t);
    void settle(
      async () => {
        await deletePasskey(passkey.id);
        forgetPasskeyHere(passkey.id);
      },
      t('auth.passkeys.deleted', { name }),
      t('auth.passkeys.deleteFailed', { name })
    );
  };

  const added = (passkey: Passkey) => {
    setNotice(t('auth.passkeys.added'));
    setFailure(null);
    queryClient.setQueryData<Passkey[]>(queryKeys.auth.passkeys, (current) => [
      passkey,
      ...(current ?? []),
    ]);
    void refresh();
  };

  return (
    <Card
      as="section"
      aria-labelledby={TITLE_ID}
      padding="none"
      elevation="sm"
      className={sharedStyles.card}
    >
      <p className={sharedStyles.cardTitle} id={TITLE_ID}>
        <span>{t('auth.passkeys.cardTitle')}</span>
      </p>
      <p className={styles.intro}>{t('auth.passkeys.cardIntro')}</p>

      {passkeysQuery.isPending && <LoadingRow />}

      {passkeysQuery.isError && (
        <InlineError
          className={styles.loadError}
          message={t('auth.passkeys.loadError')}
          retryLabel={t('common.retry')}
          onRetry={() => void passkeysQuery.refetch()}
        />
      )}

      {passkeysQuery.isSuccess && (
        <>
          {passkeys.map((passkey) => (
            <PasskeyRow
              key={passkey.id}
              passkey={passkey}
              here={here.has(passkey.id)}
              canDelete={!lastOnly}
              mode={active?.id === passkey.id ? active.mode : 'idle'}
              busy={busy}
              onRename={() => open(passkey.id, 'renaming')}
              onSaveName={(name) => rename(passkey, name)}
              onAskDelete={() => open(passkey.id, 'confirming')}
              onConfirmDelete={() => remove(passkey)}
              onCancel={() => setActive(null)}
            />
          ))}
          <output className={styles.notice}>{notice}</output>
          {failure && (
            <p className="error" role="alert">
              {failure}
            </p>
          )}
          <AddPasskeyFooter
            count={passkeys.length}
            lastOnly={lastOnly && passkeys.length === 1}
            onAdded={added}
          />
        </>
      )}
    </Card>
  );
}
