import { useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { ProfilePatch } from '@/features/auth/api/authApi';
import type { UserProfile } from '@/features/auth/types';
import { useHandleAvailability } from '@/features/profile/hooks/useHandleAvailability';
import Field from '@/shared/components/Field';
import Chip from '@/shared/components/Chip';
import { getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';
import styles from './OnboardingSteps.module.css';

const DISPLAY_NAME_MAX_LENGTH = 80;
const HANDLE_MAX_LENGTH = 20;

type Props = {
  user: UserProfile;
  formId: string;
  onSavingChange: (saving: boolean) => void;
  onDone: () => void;
};

export default function NameStep({ user, formId, onSavingChange, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const { patchProfile } = useAuth();
  const [name, setName] = useState(user.displayName);
  const [handle, setHandle] = useState(user.handle);
  const [nameError, setNameError] = useState<string | null>(null);
  const [handleError, setHandleError] = useState<string | null>(null);
  const availability = useHandleAvailability(handle, user.handle);
  const { status } = availability;
  const shownHandle = availability.wanted || user.handle;

  function changes(): ProfilePatch | null {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t('profile.edit.nameRequired'));
      return null;
    }
    if (!availability.wanted) {
      setHandleError(t('apiErrors.handle_required'));
      return null;
    }
    if (status.state === 'refused') return null;
    const patch: ProfilePatch = {};
    if (trimmedName !== user.displayName) patch.displayName = trimmedName;
    if (!availability.isCurrent) patch.handle = availability.wanted;
    return patch;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameError(null);
    setHandleError(null);
    const patch = changes();
    if (!patch) return;
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    onSavingChange(true);
    try {
      await patchProfile(patch);
      onDone();
    } catch (err) {
      if ('handle' in patch) availability.refuse(err);
      else setNameError(getErrorMessage(err, t('profile.settings.fallbackError')));
    } finally {
      onSavingChange(false);
    }
  }

  return (
    <form id={formId} className={styles.stack} onSubmit={(event) => void save(event)} noValidate>
      <Field
        label={t('profile.edit.name')}
        hint={t('onboarding.name.nameHint')}
        error={nameError}
        htmlFor="onboarding-display-name"
      >
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            type="text"
            className="input"
            autoComplete="nickname"
            value={name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>

      <Field
        label={t('profile.edit.handle')}
        hint={t('onboarding.name.handleHint', { handle: shownHandle })}
        error={handleError ?? (status.state === 'refused' ? status.message : null)}
        htmlFor="onboarding-handle"
      >
        {({ id, describedBy, invalid }) => (
          <div className={styles.handleInput}>
            <span className={styles.handlePrefix} aria-hidden="true">
              @
            </span>
            <input
              id={id}
              type="text"
              className={clsx('input', styles.handleField)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={handle}
              maxLength={HANDLE_MAX_LENGTH}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setHandleError(null);
                setHandle(event.target.value);
              }}
            />
            <span className={styles.handleStatus} aria-live="polite">
              {status.state === 'checking' && (
                <span className={styles.checking}>{t('profile.edit.handleChecking')}</span>
              )}
              {status.state === 'available' && (
                <Chip tone="success" size="sm" dot>
                  {t('profile.edit.handleAvailable')}
                </Chip>
              )}
            </span>
          </div>
        )}
      </Field>
    </form>
  );
}
