import { MoreHorizontal } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import Avatar from '@/shared/components/Avatar';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import { MenuItem, MenuPanel } from '@/shared/components/Menu';
import PersonRow from '@/shared/components/PersonRow';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { formatAdminDay, formatAdminDayOfMonth, isToday } from './adminDates';
import type { AdminAccount } from './adminApi';
import styles from './AdminPage.module.css';

export type AccountDecision = { kind: 'suspend' | 'reactivate'; account: AdminAccount };

type AdminAccountRowProps = {
  account: AdminAccount;
  actionable: boolean;
  onDecide: (decision: AccountDecision) => void;
};

function detailOf(account: AdminAccount, t: Translate): string {
  if (account.isGuest) return t('admin.accounts.guestDetail');
  return account.maskedEmail
    ? t('admin.accounts.detail', { name: account.displayName, email: account.maskedEmail })
    : account.displayName;
}

function methodsOf(account: AdminAccount, t: Translate): string {
  if (account.isGuest) return t('admin.accounts.guestMethod');
  return account.signInMethods.map((method) => t(`admin.accounts.methods.${method}`)).join(', ');
}

function lastVisitOf(account: AdminAccount, t: Translate, locale: LocaleCode): string {
  if (account.suspendedAt) {
    return t('admin.accounts.suspendedOn', { date: formatAdminDay(account.suspendedAt, locale) });
  }
  if (account.isGuest && account.guestExpiresAt) {
    return t('admin.accounts.guestErasedOn', {
      date: formatAdminDayOfMonth(account.guestExpiresAt, locale),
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
  if (account.suspendedAt) {
    return (
      <Chip size="sm" tone="danger">
        {t('admin.accounts.suspended')}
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

function AccountMenu({
  account,
  handle,
  onDecide,
}: Readonly<{
  account: AdminAccount;
  handle: string;
  onDecide: (decision: AccountDecision) => void;
}>) {
  const { t } = useTranslation();
  const menu = useMenuState({ align: 'right' });
  const label = t('admin.accounts.actionsFor', { handle: `@${handle}` });
  return (
    <div ref={menu.containerRef} className={styles.rowMenu}>
      <IconButton {...menu.triggerProps} ariaLabel={label} showTitle={false}>
        <MoreHorizontal size={ICON_SIZE.md} aria-hidden />
      </IconButton>
      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={label}>
          <MenuItem to={ROUTES.profile(handle)} onClick={menu.close}>
            {t('admin.accounts.viewProfile')}
          </MenuItem>
          <MenuItem
            tone="danger"
            aria-haspopup="dialog"
            onClick={() => {
              menu.close();
              onDecide({ kind: 'suspend', account });
            }}
          >
            {t('admin.accounts.suspend')}
          </MenuItem>
        </MenuPanel>
      ) : null}
    </div>
  );
}

function AccountAction({
  account,
  onDecide,
}: Readonly<{ account: AdminAccount; onDecide: (decision: AccountDecision) => void }>) {
  const { t } = useTranslation();
  if (!account.handle) return null;
  if (account.suspendedAt) {
    return (
      <Button
        size="sm"
        className={styles.reactivation}
        aria-haspopup="dialog"
        onClick={() => onDecide({ kind: 'reactivate', account })}
      >
        {t('admin.accounts.reactivate')}
      </Button>
    );
  }
  return <AccountMenu account={account} handle={account.handle} onDecide={onDecide} />;
}

export default function AdminAccountRow({
  account,
  actionable,
  onDecide,
}: Readonly<AdminAccountRowProps>) {
  const { t, locale } = useTranslation();
  const handle = account.isGuest ? null : account.handle;
  return (
    <PersonRow
      className={styles.accountRow}
      keepName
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
          {actionable ? (
            <span className={styles.accountAction}>
              <AccountAction account={account} onDecide={onDecide} />
            </span>
          ) : null}
        </span>
      }
    />
  );
}
