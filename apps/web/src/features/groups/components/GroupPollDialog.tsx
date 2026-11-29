import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Plus, X } from 'lucide-react';
import Button from '@/shared/components/Button';
import DateTimePicker from '@/shared/components/DateTimePicker';
import IconButton from '@/shared/components/IconButton';
import LinkButton from '@/shared/components/LinkButton';
import { ModalActions } from '@/shared/components/Modal';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';
import { defaultEventStart, eventDateBounds } from '@/features/events/lib/eventStartShortcuts';
import {
  GROUP_POLL_MAX_SLOTS,
  GROUP_POLL_MIN_SLOTS,
  GROUP_POLL_NOTE_MAX_LENGTH,
} from '@/features/groups/api/groupsApi';
import { useGroupPollActions } from '@/features/groups/hooks/useGroups';
import GroupPollTitleField from './GroupPollTitleField';
import styles from './GroupPollDialog.module.css';

const DAY_MS = 24 * 60 * 60 * 1000;

type DraftSlot = { key: number; date: string; time: string; note: string };

function startingSlots(nowMs: number): DraftSlot[] {
  return Array.from({ length: GROUP_POLL_MIN_SLOTS }, (_, index) => ({
    key: index,
    ...defaultEventStart(nowMs + index * DAY_MS),
    note: '',
  }));
}

function hasTwinSlots(slots: readonly DraftSlot[]): boolean {
  return new Set(slots.map((slot) => `${slot.date} ${slot.time}`)).size !== slots.length;
}

export default function GroupPollDialog({
  groupId,
  onClose,
}: Readonly<{ groupId: string; onClose: () => void }>) {
  const { t } = useTranslation();
  const formId = useId();
  const { open } = useGroupPollActions(groupId);
  const [bounds] = useState(() => eventDateBounds(new Date()));
  const [slots, setSlots] = useState(() => startingSlots(Date.now()));
  const nextKey = useRef(GROUP_POLL_MIN_SLOTS);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const tooFew = slots.length < GROUP_POLL_MIN_SLOTS;
  const twins = hasTwinSlots(slots);
  let slotsError: string | undefined;
  if (tooFew) slotsError = t('groups.poll.form.needMore');
  else if (twins) slotsError = t('groups.poll.form.duplicate');

  const update = (key: number, patch: Partial<DraftSlot>) =>
    setSlots((current) => current.map((slot) => (slot.key === key ? { ...slot, ...patch } : slot)));

  const add = () => {
    const last = slots.at(-1);
    const day = last ? Date.parse(`${last.date}T12:00:00Z`) + DAY_MS : Date.now();
    const key = nextKey.current;
    nextKey.current += 1;
    setSlots((current) => [
      ...current,
      {
        key,
        date: new Date(day).toISOString().slice(0, 10),
        time: last?.time ?? '20:30',
        note: '',
      },
    ]);
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (slotsError) return;
    setError(null);
    try {
      await open.mutateAsync({
        title: title.trim() || null,
        slots: slots.map((slot) => ({
          date: slot.date,
          time: slot.time,
          note: slot.note.trim() || null,
        })),
      });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, t('groups.poll.form.error')));
    }
  };

  return (
    <ResponsiveDialog
      open
      title={t('groups.poll.form.title')}
      detail={t('groups.poll.form.intro')}
      onClose={onClose}
      footer={
        <ModalActions>
          <Button type="button" onClick={onClose}>
            {t('groups.poll.form.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={slotsError !== undefined}
            loading={open.isPending}
          >
            {t('groups.poll.form.send')}
          </Button>
        </ModalActions>
      }
    >
      <form id={formId} className={styles.form} onSubmit={(event) => void handleSubmit(event)}>
        <GroupPollTitleField
          label={
            <>
              {t('groups.poll.form.titleLabel')}{' '}
              <span className={styles.aside}>{t('groups.poll.form.optional')}</span>
            </>
          }
          value={title}
          onChange={setTitle}
        />

        <fieldset className={styles.slots}>
          <legend className={styles.legend}>
            {t('groups.poll.form.slots')}{' '}
            <span className={styles.aside}>
              {t('groups.poll.form.slotsCount', { count: slots.length, max: GROUP_POLL_MAX_SLOTS })}
            </span>
          </legend>
          <ol className={styles.slotList}>
            {slots.map((slot, index) => {
              const label = t('groups.poll.form.slotLabel', { index: index + 1 });
              return (
                <li key={slot.key} className={styles.slot}>
                  <div className={styles.slotWhen}>
                    <DateTimePicker
                      id={`${formId}-slot-${slot.key}`}
                      label={label}
                      value={{ date: slot.date, time: slot.time }}
                      onChange={(next) => update(slot.key, next)}
                      min={bounds.min}
                      max={bounds.max}
                      today={bounds.today}
                      invalid={twins}
                    />
                    {slots.length > 1 ? (
                      <IconButton
                        size="sm"
                        ariaLabel={t('groups.poll.form.removeSlot', { index: index + 1 })}
                        onClick={() =>
                          setSlots((current) => current.filter((kept) => kept.key !== slot.key))
                        }
                      >
                        <X size={ICON_SIZE.md} aria-hidden />
                      </IconButton>
                    ) : null}
                  </div>
                  <input
                    className="input"
                    type="text"
                    value={slot.note}
                    onChange={(event) => update(slot.key, { note: event.target.value })}
                    placeholder={t('groups.poll.form.notePlaceholder')}
                    aria-label={t('groups.poll.form.noteLabel', { index: index + 1 })}
                    maxLength={GROUP_POLL_NOTE_MAX_LENGTH}
                    autoComplete="off"
                  />
                </li>
              );
            })}
          </ol>
          {slots.length < GROUP_POLL_MAX_SLOTS ? (
            <LinkButton size="sm" className={styles.add} onClick={add}>
              <Plus size={ICON_SIZE.sm} aria-hidden />
              {t('groups.poll.form.addSlot')}
            </LinkButton>
          ) : null}
          {slotsError ? (
            <p className="error" role="alert">
              {slotsError}
            </p>
          ) : (
            <p className={styles.hint}>
              {t('groups.poll.form.hint', { min: GROUP_POLL_MIN_SLOTS, max: GROUP_POLL_MAX_SLOTS })}
            </p>
          )}
        </fieldset>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
