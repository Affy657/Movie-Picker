import { Link } from 'react-router';
import clsx from 'clsx';
import { Check, Eye } from 'lucide-react';
import Button, { buttonClass, buttonLabelClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useToggleFeedback } from '@/shared/hooks/useToggleFeedback';
import { useTranslation } from '@/shared/i18n';
import { formatShortDate } from '@/shared/utils/formatMyEventsListDate';
import { ROUTES } from '@/app/routes';
import type { WatchedStatus } from '@/features/library/api/watchedApi';
import styles from './WatchedToggle.module.css';

interface WatchedToggleProps {
  status: WatchedStatus | undefined;
  disabled: boolean;
  onToggle: () => void;
}

const SEEN_AT_NIGHT_CLASS = buttonClass({ variant: 'soft', layout: 'stacked' });

function SeenAtNight({ status }: Readonly<{ status: WatchedStatus }>) {
  const { t, locale } = useTranslation();
  const short = t('watched.button.nightUndated');
  const label = status.watchedAt
    ? t('watched.button.night', { date: formatShortDate(status.watchedAt.slice(0, 10), locale) })
    : short;
  const content = (
    <>
      <Check aria-hidden size={ICON_SIZE.xl} />
      <span className={buttonLabelClass(short)} aria-hidden>
        {short}
      </span>
      <span className="visually-hidden">{label}</span>
    </>
  );
  if (!status.nightSlug) {
    return <p className={clsx(SEEN_AT_NIGHT_CLASS, styles.night)}>{content}</p>;
  }
  return (
    <Link to={ROUTES.eventDetail(status.nightSlug)} className={SEEN_AT_NIGHT_CLASS}>
      {content}
    </Link>
  );
}

export default function WatchedToggle({
  status,
  disabled,
  onToggle,
}: Readonly<WatchedToggleProps>) {
  const { t } = useTranslation();
  const seen = status?.status === 'elsewhere';
  const feedback = useToggleFeedback<HTMLButtonElement>(seen);
  if (status?.status === 'night') return <SeenAtNight status={status} />;
  return (
    <Button
      ref={feedback.ref}
      variant={seen ? 'soft' : 'ghost'}
      layout="stacked"
      disabled={disabled}
      onClick={() => {
        feedback.press();
        onToggle();
      }}
    >
      {seen ? <Check aria-hidden size={ICON_SIZE.xl} /> : <Eye aria-hidden size={ICON_SIZE.xl} />}
      {t(seen ? 'watched.button.marked' : 'watched.button.mark')}
    </Button>
  );
}
