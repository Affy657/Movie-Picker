import { Bell } from 'lucide-react';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { formatAdminDay } from './adminDates';
import { resendNotification, type AdminFailedNotification } from './adminApi';
import { useAdminWrite } from './useAdminWrite';
import styles from './AdminPage.module.css';

function leaveTheRowToTheNextRead() {
  return undefined;
}

export function notificationTypeLabel(type: AdminFailedNotification['type'], t: Translate): string {
  return t(`admin.notifications.types.${type}`);
}

function titleOf(notification: AdminFailedNotification, t: Translate): string {
  const type = notificationTypeLabel(notification.type, t);
  const subject = notification.eventTitle ?? notification.groupName;
  return subject ? t('admin.notifications.titled', { type, subject }) : type;
}

function failureOf(
  notification: AdminFailedNotification,
  t: Translate,
  locale: LocaleCode
): string {
  const date = formatAdminDay(notification.failedAt, locale);
  const failure =
    notification.attempts === 0
      ? t('admin.notifications.failedNoAttempt', { date })
      : pluralizeCount(
          notification.attempts,
          'admin.notifications.failedOnce',
          'admin.notifications.failedMany',
          t,
          { date }
        );
  return notification.lastError
    ? t('admin.notifications.failedBecause', {
        failure,
        error: t(`admin.notifications.errors.${notification.lastError}`),
      })
    : failure;
}

type AdminNotificationRowProps = {
  notification: AdminFailedNotification;
  onDismiss: (notification: AdminFailedNotification) => void;
  onProblem: (problem: string | null) => void;
};

export default function AdminNotificationRow({
  notification,
  onDismiss,
  onProblem,
}: Readonly<AdminNotificationRowProps>) {
  const { t, locale } = useTranslation();
  const resend = useAdminWrite(
    () => resendNotification(notification.id),
    leaveTheRowToTheNextRead,
    onProblem
  );
  const { passkey } = resend;
  const feedback = resend.needsPasskey ? (passkey.error ?? t('admin.decision.reauth')) : null;

  return (
    <li className={styles.todoItem}>
      <span className={styles.thumbSlot}>
        <span className={styles.notificationThumb}>
          <Bell size={ICON_SIZE.md} aria-hidden />
        </span>
      </span>
      <div className={styles.todoMain}>
        <p className={styles.todoTitle}>{titleOf(notification, t)}</p>
        <p className={styles.todoSub}>{failureOf(notification, t, locale)}</p>
        {feedback ? (
          <p className={styles.todoError} role="alert">
            {feedback}
          </p>
        ) : null}
      </div>
      <div className={styles.todoActions}>
        <Button
          variant="ghost"
          size="sm"
          aria-haspopup="dialog"
          onClick={() => onDismiss(notification)}
        >
          {t('admin.notifications.dismiss')}
        </Button>
        {resend.needsPasskey ? (
          <Button
            variant="secondary"
            size="sm"
            loading={passkey.busy}
            onClick={() => void passkey.signIn()}
          >
            {t('admin.gate.action')}
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={resend.pending}
            onClick={() => {
              onProblem(null);
              resend.submit();
            }}
          >
            {t('admin.notifications.resend')}
          </Button>
        )}
      </div>
    </li>
  );
}
