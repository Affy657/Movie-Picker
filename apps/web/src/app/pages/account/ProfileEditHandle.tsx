import { useId, useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useTranslation } from '@/shared/i18n';
import Button from '@/shared/components/Button';
import Field from '@/shared/components/Field';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useHandleAvailability } from '@/features/profile/hooks/useHandleAvailability';
import type { UserProfile } from '@/features/auth/types';
import styles from './ProfileEditHandle.module.css';

export default function ProfileEditHandle({
  user,
  onSaved,
}: Readonly<{ user: UserProfile; onSaved: () => void }>) {
  const { t } = useTranslation();
  const { patchProfile } = useAuth();
  const statusId = useId();
  const [value, setValue] = useState(user.handle);
  const [saving, setSaving] = useState(false);
  const { wanted, status: shown, refuse, reset } = useHandleAvailability(value, user.handle);

  const take = async () => {
    setSaving(true);
    try {
      const updated = await patchProfile({ handle: wanted });
      setValue(updated.handle);
      reset();
      onSaved();
    } catch (err) {
      refuse(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <Field label={t('profile.edit.handle')} htmlFor="profile-handle">
        {({ id }) => (
          <div className={styles.inputWrap}>
            <span className={styles.at} aria-hidden="true">
              @
            </span>
            <input
              id={id}
              type="text"
              className={clsx('input', styles.input)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={20}
              aria-describedby={statusId}
            />
          </div>
        )}
      </Field>
      <div id={statusId} className={styles.status} aria-live="polite">
        {shown.state === 'checking' && (
          <span className={styles.muted}>{t('profile.edit.handleChecking')}</span>
        )}
        {shown.state === 'available' && (
          <>
            <span className={styles.available}>
              <Check size={ICON_SIZE.sm} aria-hidden />
              {t('profile.edit.handleAvailable')}
            </span>
            <Button size="sm" onClick={() => void take()} loading={saving}>
              {t('profile.edit.handleUse')}
            </Button>
            <p className={clsx('hint', styles.warning)}>{t('profile.edit.handleWarning')}</p>
          </>
        )}
        {shown.state === 'refused' && <span className={styles.refused}>{shown.message}</span>}
      </div>
    </div>
  );
}
