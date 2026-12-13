import { useEffect } from 'react';
import { Link } from 'react-router';
import Notice from '@/shared/components/Notice';
import Button, { buttonClass } from '@/shared/components/Button';
import { useTranslation } from '@/shared/i18n';
import { useCopyFeedback } from '@/shared/hooks/useCopyFeedback';
import { useTopNoticeTurn } from '@/shared/hooks/topNoticeQueue';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { focusMoviesIfFocusWasDropped } from '@/features/events/joinedAnnouncement';
import { guestReturnUrl, storedGuestReturnToken } from '@/shared/utils/guestReturnLink';
import { ROUTES, withReturnTo } from '@/app/routes';

const JOINED_NOTICE_MS = 8000;

function GuestJoinedNotice({
  slug,
  token,
  onClose,
}: Readonly<{ slug: string; token: string; onClose: () => void }>) {
  const { t } = useTranslation();
  const { copied, copy } = useCopyFeedback();
  const path = ROUTES.eventDetail(slug);
  return (
    <Notice
      title={t('events.join.joinedTitle')}
      description={t('events.join.joinedGuestDescription')}
      onClose={onClose}
    >
      <Button
        type="button"
        variant="primary"
        size="sm"
        onClick={() => void copy(guestReturnUrl(window.location.origin, path, token))}
        aria-live="polite"
      >
        {copied ? t('events.join.linkCopied') : t('events.join.copyMyLink')}
      </Button>
      <Link to={withReturnTo(ROUTES.register, path)} className={buttonClass({ size: 'sm' })}>
        {t('events.join.createAccount')}
      </Link>
    </Notice>
  );
}

export default function JoinedNotice({
  slug,
  onClose,
}: Readonly<{ slug: string; onClose: () => void }>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const guestToken = user ? null : storedGuestReturnToken();
  const shown = useTopNoticeTurn('eventJoined', true);

  useEffect(() => {
    focusMoviesIfFocusWasDropped();
  }, []);

  useEffect(() => {
    if (guestToken || !shown) return;
    const timer = globalThis.setTimeout(onClose, JOINED_NOTICE_MS);
    return () => globalThis.clearTimeout(timer);
  }, [onClose, guestToken, shown]);

  if (!shown) return null;
  if (guestToken) return <GuestJoinedNotice slug={slug} token={guestToken} onClose={onClose} />;

  return (
    <Notice
      title={t('events.join.joinedTitle')}
      description={t('events.join.joinedDescription')}
      onClose={onClose}
    />
  );
}
