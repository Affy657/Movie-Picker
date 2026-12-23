import { useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import Button from '@/shared/components/Button';
import Field from '@/shared/components/Field';
import { ModalActions } from '@/shared/components/Modal';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { ADMIN_NOTE_MAX_LENGTH, type AccountRule, type AdminDecision } from './adminApi';
import { useAdminWrite, type AdminWriteStatus } from './useAdminWrite';
import styles from './AdminPage.module.css';

type AdminDecisionDialogProps<Rule extends AccountRule> = {
  title: string;
  intro: string;
  rules: readonly Rule[];
  confirmLabel: string;
  write: (decision: AdminDecision<Rule>) => Promise<void>;
  onClose: () => void;
};

function DecisionFooter({
  action,
  formId,
  confirmLabel,
  onClose,
}: Readonly<{
  action: AdminWriteStatus;
  formId: string;
  confirmLabel: string;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  return (
    <ModalActions>
      <Button onClick={onClose} disabled={action.pending}>
        {t('common.cancel')}
      </Button>
      {action.needsPasskey ? (
        <Button
          variant="primary"
          loading={action.passkey.busy}
          onClick={() => void action.passkey.signIn()}
        >
          {t('admin.gate.action')}
        </Button>
      ) : (
        <Button type="submit" form={formId} tone="danger" loading={action.pending}>
          {confirmLabel}
        </Button>
      )}
    </ModalActions>
  );
}

function DecisionAlert({ action }: Readonly<{ action: AdminWriteStatus }>) {
  const { t } = useTranslation();
  const message = action.needsPasskey
    ? (action.passkey.error ?? t('admin.decision.reauth'))
    : action.error;
  if (!message) return null;
  return (
    <p className="error" role="alert">
      {message}
    </p>
  );
}

export default function AdminDecisionDialog<Rule extends AccountRule>({
  title,
  intro,
  rules,
  confirmLabel,
  write,
  onClose,
}: Readonly<AdminDecisionDialogProps<Rule>>) {
  const { t } = useTranslation();
  const formId = useId();
  const ruleRef = useRef<HTMLSelectElement>(null);
  const [rule, setRule] = useState<Rule | null>(null);
  const [ruleMissing, setRuleMissing] = useState(false);
  const [note, setNote] = useState('');
  const action = useAdminWrite(write, onClose);

  return (
    <ResponsiveDialog
      open
      title={title}
      onClose={onClose}
      footer={
        <DecisionFooter
          action={action}
          formId={formId}
          confirmLabel={confirmLabel}
          onClose={onClose}
        />
      }
    >
      <form
        id={formId}
        className={styles.decision}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (rule === null) {
            setRuleMissing(true);
            ruleRef.current?.focus();
            return;
          }
          action.submit({ rule, note });
        }}
      >
        <p className={styles.decisionIntro}>{intro}</p>
        <DecisionAlert action={action} />
        <Field
          label={t('admin.decision.ruleLabel')}
          hint={t('admin.decision.ruleHint')}
          error={ruleMissing ? t('admin.decision.ruleMissing') : undefined}
        >
          {({ id, describedBy, invalid }) => (
            <span className={styles.ruleSelect}>
              <select
                ref={ruleRef}
                id={id}
                className={`input ${styles.ruleInput}`}
                value={rule ?? ''}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(event) => {
                  setRuleMissing(false);
                  setRule(rules.find((option) => option === event.target.value) ?? null);
                }}
              >
                <option value="" disabled hidden>
                  {t('admin.decision.rulePlaceholder')}
                </option>
                {rules.map((option) => (
                  <option key={option} value={option}>
                    {t(`admin.rules.${option}`)}
                  </option>
                ))}
              </select>
              <ChevronDown size={ICON_SIZE.md} aria-hidden className={styles.ruleChevron} />
            </span>
          )}
        </Field>
        <Field
          label={
            <>
              {t('admin.decision.noteLabel')}{' '}
              <span className={styles.optional}>{t('admin.decision.noteOptional')}</span>
            </>
          }
          hint={t('admin.decision.noteHint')}
        >
          {({ id, describedBy }) => (
            <textarea
              id={id}
              className={`input ${styles.noteInput}`}
              value={note}
              maxLength={ADMIN_NOTE_MAX_LENGTH}
              rows={3}
              aria-describedby={describedBy}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      </form>
    </ResponsiveDialog>
  );
}
