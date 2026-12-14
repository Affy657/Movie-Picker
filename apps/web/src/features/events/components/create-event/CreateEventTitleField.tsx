import type { RefObject } from 'react';
import Field from '@/shared/components/Field';
import { useTranslation } from '@/shared/i18n';
import nightStyles from '@/features/events/components/night-form/NightForm.module.css';

type CreateEventTitleFieldProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  error: string | undefined;
  onType: (value: string) => void;
  onCleared: () => void;
  onSubmit: () => void;
};

export default function CreateEventTitleField({
  inputRef,
  value,
  error,
  onType,
  onCleared,
  onSubmit,
}: Readonly<CreateEventTitleFieldProps>) {
  const { t } = useTranslation();
  return (
    <div className={nightStyles.block}>
      <Field
        label={<span className={nightStyles.blockTitle}>{t('events.create.nameLabel')}</span>}
        htmlFor="create-title"
        error={error}
        className={nightStyles.fieldBare}
      >
        {({ id, describedBy, invalid }) => (
          <input
            ref={inputRef}
            id={id}
            type="text"
            className="input"
            value={value}
            onChange={(event) => onType(event.target.value)}
            onBlur={(event) => {
              if (event.target.value.trim() === '') onCleared();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSubmit();
            }}
            maxLength={200}
            placeholder={t('events.create.titlePlaceholder')}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
          />
        )}
      </Field>
    </div>
  );
}
