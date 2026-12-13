import { useEffect, useState } from 'react';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import Notice from '@/shared/components/Notice';
import { getErrorMessage } from '@/shared/api/apiError';
import { takeCapturedGuestReturnToken } from '@/shared/utils/guestReturnLink';
import { useTopNoticeTurn } from '@/shared/hooks/topNoticeQueue';

export default function GuestReturnLinkSync() {
  const { t } = useTranslation();
  const { user, isLoading, resumeGuest } = useAuth();
  const [failure, setFailure] = useState<string | null>(null);
  const shown = useTopNoticeTurn('guestReturnLink', failure !== null);

  useEffect(() => {
    if (isLoading) return;
    const token = takeCapturedGuestReturnToken();
    if (!token || user) return;
    resumeGuest(token).catch((error: unknown) =>
      setFailure(getErrorMessage(error, t('apiErrors.guest_link_invalid')))
    );
  }, [isLoading, user, resumeGuest, t]);

  if (!shown || failure === null) return null;
  return (
    <Notice
      title={failure}
      description={t('guest.linkFailedHint')}
      onClose={() => setFailure(null)}
    />
  );
}
