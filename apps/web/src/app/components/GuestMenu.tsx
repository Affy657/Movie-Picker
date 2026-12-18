import { useState } from 'react';
import { useLocation } from 'react-router';
import { ChevronDown, Link2, LogIn, LogOut, UserPlus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Avatar from '@/shared/components/Avatar';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { MenuItem, MenuPanel, MenuSeparator } from '@/shared/components/Menu';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useCopyFeedback } from '@/shared/hooks/useCopyFeedback';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useTranslation } from '@/shared/i18n';
import { guestReturnUrl, storedGuestReturnToken } from '@/shared/utils/guestReturnLink';
import { ROUTES, withReturnTo } from '@/app/routes';
import { useAuth, type GuestIdentity } from '@/features/auth/contexts/AuthContext';
import styles from './UserMenu.module.css';

function menuIcon(Icon: LucideIcon) {
  return <Icon className={styles.icon} size={ICON_SIZE.md} aria-hidden="true" focusable="false" />;
}

export default function GuestMenu({ guest }: Readonly<{ guest: GuestIdentity }>) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const menu = useMenuState();
  const location = useLocation();
  const { copied, copy } = useCopyFeedback();
  const [leaving, setLeaving] = useState(false);
  const here = `${location.pathname}${location.search}`;
  const token = storedGuestReturnToken();
  const leave = useAsyncAction(() => logout(), t('auth.logout.fallbackError'));

  return (
    <div ref={menu.containerRef} className={styles.container}>
      <button
        {...menu.triggerProps}
        type="button"
        className={styles.trigger}
        aria-label={t('guest.menuAriaLabel')}
      >
        <span className={styles.avatar}>
          <Avatar avatarId={null} pseudo={guest.displayName} size="sm" />
        </span>
        <ChevronDown
          className={styles.chevron}
          data-open={menu.open || undefined}
          aria-hidden="true"
          focusable="false"
        />
      </button>
      {menu.open ? (
        <MenuPanel
          {...menu.panelProps}
          ariaLabel={t('guest.menuAriaLabel')}
          className={styles.panel}
        >
          <div className={styles.header}>
            <Avatar avatarId={null} pseudo={guest.displayName} size="md" />
            <span className={styles.identity}>
              <span className={styles.name}>{guest.displayName}</span>
              <span className={styles.handle}>{t('guest.status')}</span>
            </span>
          </div>
          <MenuSeparator />
          <MenuItem
            to={withReturnTo(ROUTES.register, here)}
            icon={menuIcon(UserPlus)}
            onClick={menu.close}
          >
            {t('guest.createAccount')}
          </MenuItem>
          {token ? (
            <MenuItem
              icon={menuIcon(Link2)}
              onClick={() =>
                void copy(guestReturnUrl(window.location.origin, location.pathname, token))
              }
            >
              {copied ? t('guest.linkCopied') : t('guest.copyLink')}
            </MenuItem>
          ) : null}
          <MenuItem
            to={withReturnTo(ROUTES.login, here)}
            icon={menuIcon(LogIn)}
            onClick={menu.close}
          >
            {t('guest.signIn')}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={menuIcon(LogOut)}
            tone="danger"
            onClick={() => {
              menu.close();
              setLeaving(true);
            }}
          >
            {t('guest.leave')}
          </MenuItem>
        </MenuPanel>
      ) : null}
      <ConfirmDialog
        open={leaving}
        title={t('guest.leaveTitle')}
        message={t('guest.leaveBody')}
        confirmLabel={t('guest.leaveConfirm')}
        confirmTone="danger"
        loading={leave.loading}
        onConfirm={() => void leave.run()}
        onCancel={() => setLeaving(false)}
      />
    </div>
  );
}
