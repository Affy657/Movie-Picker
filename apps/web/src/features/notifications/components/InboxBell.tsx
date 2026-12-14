import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Bell } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Tooltip from '@/shared/components/Tooltip';
import { ROUTES } from '@/app/routes';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import { fetchNotificationUnreadCount } from '@/features/notifications/api/notificationsApi';
import { pollIntervalAfterFailures } from '@/shared/api/retryPolicy';
import styles from './InboxBell.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';
import CountBadge from '@/shared/components/CountBadge';
import { iconButtonClass } from '@/shared/components/IconButton';
import { popElementIn, pulseElement, swingElement } from '@/shared/utils/motion';
import { syncAppBadge } from '@/shared/pwa/appBadge';

const INBOX_POLL_INTERVAL_MS = 60_000;

function useNewNotificationMotion(unreadCount: number | undefined) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const previous = useRef(unreadCount);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = unreadCount;
    if (before === undefined || unreadCount === undefined || unreadCount <= before) return;
    const link = linkRef.current;
    swingElement(link?.querySelector('svg'));
    const badge = link?.querySelector(`.${styles.badge}`);
    if (before === 0) popElementIn(badge);
    else pulseElement(badge);
  }, [unreadCount]);

  return linkRef;
}

export default function InboxBell() {
  const { t } = useTranslation();

  const unreadCountQuery = useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: fetchNotificationUnreadCount,
    refetchInterval: (query) => pollIntervalAfterFailures(INBOX_POLL_INTERVAL_MS, query),
  });

  const unreadCount = unreadCountQuery.data?.unreadCount ?? 0;
  const knownUnreadCount = unreadCountQuery.data?.unreadCount;

  useEffect(() => {
    if (knownUnreadCount !== undefined) void syncAppBadge(knownUnreadCount);
  }, [knownUnreadCount]);
  const displayCount = unreadCount > 9 ? '9+' : String(unreadCount);
  const linkRef = useNewNotificationMotion(unreadCountQuery.data?.unreadCount);

  return (
    <Tooltip label={t('notifications.inboxAriaLabel')} placement="bottom">
      <Link
        ref={linkRef}
        to={ROUTES.notifications}
        className={iconButtonClass()}
        aria-label={
          unreadCount > 0
            ? t('notifications.inboxAriaLabelWithCount', { count: displayCount })
            : t('notifications.inboxAriaLabel')
        }
      >
        <Bell size={ICON_SIZE.xl} aria-hidden />
        {unreadCount > 0 && (
          <CountBadge value={displayCount} size="sm" className={styles.badge} aria-hidden />
        )}
      </Link>
    </Tooltip>
  );
}
