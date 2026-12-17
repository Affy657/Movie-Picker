import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { ModalActions } from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import { getErrorMessage } from '@/shared/api/apiError';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { patchEventConfig } from '@/features/events/api/eventsApi';
import { useMyGroups } from '@/features/events/hooks/useMyGroups';
import { NightGroupChoices } from './night-form/NightGroupField';
import styles from './NightGroupDialog.module.css';

interface NightGroupDialogProps {
  slug: string;
  title: string;
  groupId: string | null;
  onClose: () => void;
}

export default function NightGroupDialog({
  slug,
  title,
  groupId,
  onClose,
}: Readonly<NightGroupDialogProps>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const groups = useMyGroups().data?.groups ?? [];
  const [chosen, setChosen] = useState<string | null>(groupId);
  const save = useMutation({
    mutationFn: (next: string | null) =>
      patchEventConfig(slug, next === null ? { clearGroup: true } : { groupId: next }),
    onSuccess: async () => {
      await invalidateMyNights(queryClient);
      onClose();
    },
  });

  return (
    <ResponsiveDialog
      open
      title={t('events.myEvents.nightGroup.title')}
      detail={title}
      onClose={onClose}
      footer={
        <ModalActions>
          <Button type="button" onClick={onClose}>
            {t('events.myEvents.nightGroup.cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={chosen === groupId}
            loading={save.isPending}
            onClick={() => save.mutate(chosen)}
          >
            {t('events.myEvents.nightGroup.save')}
          </Button>
        </ModalActions>
      }
    >
      <div className={styles.body}>
        <NightGroupChoices
          groups={groups}
          groupId={chosen}
          onChange={setChosen}
          disabled={save.isPending}
          viewerId={user?.userId}
          notifiesMembers={false}
          ariaLabel={t('events.myEvents.nightGroup.title')}
        />
        <p className={styles.hint}>{t('events.myEvents.nightGroup.hint')}</p>
        {save.isError ? (
          <p className="error" role="alert">
            {getErrorMessage(save.error, t('events.myEvents.nightGroup.error'))}
          </p>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
