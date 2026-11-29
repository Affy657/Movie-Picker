import { useId, useState, type SubmitEvent } from 'react';
import Button from '@/shared/components/Button';
import { ModalActions } from '@/shared/components/Modal';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';
import type { GroupPoll } from '@/features/groups/api/groupsApi';
import { useGroupPollActions } from '@/features/groups/hooks/useGroups';
import GroupPollTitleField from './GroupPollTitleField';
import styles from './GroupFormDialog.module.css';

export default function GroupPollRenameDialog({
  groupId,
  poll,
  onClose,
}: Readonly<{ groupId: string; poll: GroupPoll; onClose: () => void }>) {
  const { t } = useTranslation();
  const formId = useId();
  const { retitle } = useGroupPollActions(groupId);
  const [title, setTitle] = useState(poll.title ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      await retitle.mutateAsync({ pollId: poll.id, title: title.trim() || null });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t('groups.poll.renameForm.error')));
    }
  };

  return (
    <ResponsiveDialog
      open
      title={t('groups.poll.renameForm.title')}
      onClose={onClose}
      footer={
        <ModalActions>
          <Button type="button" onClick={onClose}>
            {t('groups.poll.renameForm.cancel')}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={retitle.isPending}>
            {t('groups.poll.renameForm.save')}
          </Button>
        </ModalActions>
      }
    >
      <form id={formId} className={styles.form} onSubmit={(event) => void handleSubmit(event)}>
        <GroupPollTitleField
          label={t('groups.poll.form.titleLabel')}
          value={title}
          onChange={setTitle}
        />
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
