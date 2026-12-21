import { ROUTES } from '@/app/routes';
import Avatar from '@/shared/components/Avatar';
import Chip from '@/shared/components/Chip';
import PersonRow from '@/shared/components/PersonRow';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { formatAdminDay, isToday } from './adminDates';
import type { AdminAccount } from './adminApi';
import styles from './AdminPage.module.css';

function detailOf(account: AdminAccount, t: Translate): string {
  if (account.isGuest) {
    return account.guestEventTitle
      ? t('admin.accounts.guestDetail', { event: account.guestEventTitle })
      : t('admin.accounts.guestDetailWithoutEvent');
  }
  return account.maskedEmail
    ? t('admin.accounts.detail', { name: account.displayName, email: account.maskedEmail })
    : account.displayName;
}

function methodsOf(account: AdminAccount, t: Translate): string {
  if (account.isGuest) return t('admin.accounts.guestMethod');
  return account.signInMethods.map((method) => t(`admin.accounts.methods.${method}`)).join(', ');
}

function lastVisitOf(account: AdminAccount, t: Translate, locale: LocaleCode): string {
  if (account.isGuest && account.guestExpiresAt) {
    return t('admin.accounts.guestErasedOn', {
      date: formatAdminDay(account.guestExpiresAt, locale),
    });
  }
  if (!account.lastSeenAt) return t('admin.accounts.neverSeen');
  if (isToday(account.lastSeenAt)) return t('admin.accounts.seenToday');
  return t('admin.accounts.seenOn', { date: formatAdminDay(account.lastSeenAt, locale) });
}

function Badges({ account }: Readonly<{ account: AdminAccount }>) {
  const { t } = useTranslation();
  if (account.isGuest) {
    return (
      <Chip size="sm" tone="muted">
        {t('admin.accounts.guest')}
      </Chip>
    );
  }
  if (account.maskedEmail && !account.emailVerified) {
    return (
      <Chip size="sm" tone="warning">
        {t('admin.accounts.unverified')}
      </Chip>
    );
  }
  return null;
}

export default function AdminAccountRow({ account }: Readonly<{ account: AdminAccount }>) {
  const { t, locale } = useTranslation();
  const handle = account.isGuest ? null : account.handle;
  return (
    <PersonRow
      className={styles.accountRow}
      avatar={
        <Avatar
          avatarId={account.avatarId}
          pseudo={account.displayName}
          size="md"
          frame={account.avatarFrame}
        />
      }
      name={handle ? `@${handle}` : account.displayName}
      badges={<Badges account={account} />}
      detail={detailOf(account, t)}
      to={handle ? ROUTES.profile(handle) : undefined}
      action={
        <span className={styles.accountMeta}>
          <span className={styles.methods}>{methodsOf(account, t)}</span>
          <span className={styles.dates}>
            <span className={styles.createdOn}>
              {t('admin.accounts.createdOn', { date: formatAdminDay(account.createdAt, locale) })}
            </span>
            <span>{lastVisitOf(account, t, locale)}</span>
          </span>
        </span>
      }
    />
  );
}
