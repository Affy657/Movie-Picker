import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Fingerprint } from 'lucide-react';
import { postPasskeyPromptSnooze } from '@/features/auth/api/passkeysApi';
import { addPasskey, addPasskeyFailureMessage } from '@/features/auth/passkeys/addPasskey';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './PasskeyPromptStep.module.css';

type PasskeyPromptStepProps = {
  onDone: () => void;
};

export default function PasskeyPromptStep({ onDone }: Readonly<PasskeyPromptStepProps>) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState(false);
  const [creating, setCreating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(async () => {
    setError(null);
    setCreating(true);
    try {
      await addPasskey();
      setCreated(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
    } catch (failure) {
      setError(addPasskeyFailureMessage(failure, t));
    } finally {
      setCreating(false);
    }
  }, [queryClient, t]);

  const later = useCallback(async () => {
    setLeaving(true);
    try {
      await postPasskeyPromptSnooze();
    } catch {
      setLeaving(false);
    }
    onDone();
  }, [onDone]);

  if (created) {
    return (
      <div className={`form ${styles.step}`}>
        <CircleCheck size={ICON_SIZE['3xl']} aria-hidden className={styles.doneIcon} />
        <output className={styles.text}>
          <strong className={styles.title}>{t('auth.passkeys.createdTitle')}</strong>
          <span>{t('auth.passkeys.createdText')}</span>
        </output>
        <Button type="button" variant="primary" fullWidth onClick={onDone}>
          {t('auth.passkeys.continueAfter')}
        </Button>
      </div>
    );
  }

  return (
    <div className={`form ${styles.step}`}>
      <Fingerprint size={ICON_SIZE['3xl']} aria-hidden className={styles.icon} />
      <p className={styles.text}>{t('auth.passkeys.promptText')}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="primary"
        fullWidth
        loading={creating}
        disabled={leaving}
        onClick={() => void create()}
      >
        {t('auth.passkeys.promptCreate')}
      </Button>
      <Button
        type="button"
        fullWidth
        disabled={creating}
        loading={leaving}
        onClick={() => void later()}
      >
        {t('auth.passkeys.promptLater')}
      </Button>
    </div>
  );
}
