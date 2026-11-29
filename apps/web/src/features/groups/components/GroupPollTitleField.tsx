import type { ReactNode } from 'react';
import Field from '@/shared/components/Field';
import { useTranslation } from '@/shared/i18n';
import { GROUP_POLL_TITLE_MAX_LENGTH } from '@/features/groups/api/groupsApi';

export default function GroupPollTitleField({
  label,
  value,
  onChange,
}: Readonly<{ label: ReactNode; value: string; onChange: (value: string) => void }>) {
  const { t } = useTranslation();
  return (
    <Field label={label}>
      {({ id }) => (
        <input
          id={id}
          className="input"
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t('groups.poll.form.titlePlaceholder')}
          maxLength={GROUP_POLL_TITLE_MAX_LENGTH}
          autoComplete="off"
        />
      )}
    </Field>
  );
}
