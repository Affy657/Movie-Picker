import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { useTranslation } from '@/shared/i18n';
import { useAdminWrite } from './useAdminWrite';

type AdminConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  write: () => Promise<void>;
  onClose: () => void;
};

export default function AdminConfirmDialog({
  title,
  message,
  confirmLabel,
  write,
  onClose,
}: Readonly<AdminConfirmDialogProps>) {
  const { t } = useTranslation();
  const action = useAdminWrite(write, onClose);
  const { passkey } = action;

  if (action.needsPasskey) {
    return (
      <ConfirmDialog
        open
        title={title}
        message={passkey.error ?? t('admin.decision.reauth')}
        confirmLabel={t('admin.gate.action')}
        confirmTone="default"
        loading={passkey.busy}
        onConfirm={() => void passkey.signIn()}
        onCancel={onClose}
        testId="admin-confirm"
      />
    );
  }

  return (
    <ConfirmDialog
      open
      title={title}
      message={action.error ?? message}
      confirmLabel={confirmLabel}
      confirmTone="default"
      loading={action.pending}
      onConfirm={() => action.submit()}
      onCancel={onClose}
      testId="admin-confirm"
    />
  );
}
