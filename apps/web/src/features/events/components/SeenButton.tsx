import clsx from 'clsx';
import { Eye } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import Button from '@/shared/components/Button';
import Tooltip from '@/shared/components/Tooltip';
import { useToggleFeedback } from '@/shared/hooks/useToggleFeedback';
import type { MovieData } from '@/shared/types/movie';
import SeenAutomaticDot, { seenAutomaticAnchorClass } from './SeenAutomaticDot';
import styles from './SeenButton.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';
import type { Translate } from '@/shared/i18n';
import type { ParticipantFaces } from '@/features/events/lib/participantFaces';

function seenLabel(title: string, iMarkedSeen: boolean, automatic: boolean, t: Translate): string {
  if (!iMarkedSeen) return t('movies.seen.markAria', { title });
  return automatic
    ? t('movies.seen.unmarkAutomaticAria', { title })
    : t('movies.seen.unmarkAria', { title });
}

function SeenButton({
  m,
  iMarkedSeen,
  automatic = false,
  seenPending,
  onToggle,
  others = [],
  othersHint = null,
  avatarsByPseudo,
  framed = false,
  t,
}: Readonly<{
  m: MovieData;
  iMarkedSeen: boolean;
  automatic?: boolean;
  seenPending: boolean;
  onToggle: () => void;
  others?: string[];
  othersHint?: string | null;
  avatarsByPseudo?: ParticipantFaces;
  framed?: boolean;
  t: Translate;
}>) {
  const feedback = useToggleFeedback<HTMLButtonElement>(iMarkedSeen);
  const shared = {
    ref: feedback.ref,
    onClick: () => {
      feedback.press();
      onToggle();
    },
    disabled: seenPending,
    'aria-pressed': iMarkedSeen,
    'aria-label': seenLabel(m.title, iMarkedSeen, automatic, t),
    title: automatic ? t('movies.seen.automaticTooltip') : t('movies.seen.neutralTooltip'),
  };
  const icon = <Eye aria-hidden size={ICON_SIZE.md} />;

  if (framed) {
    return (
      <Button
        variant={iMarkedSeen ? 'soft' : 'secondary'}
        size="sm"
        className={clsx(styles.seenFramed, seenAutomaticAnchorClass)}
        {...shared}
      >
        {icon}
        {automatic ? <SeenAutomaticDot /> : null}
      </Button>
    );
  }

  return (
    <span className={styles.seenWrap}>
      <button
        type="button"
        className={clsx(styles.seenBtn, iMarkedSeen && styles.seenActive, seenAutomaticAnchorClass)}
        {...shared}
      >
        {icon}
        {automatic ? <SeenAutomaticDot corner /> : null}
      </button>
      {othersHint && others.length > 0 && (
        <Tooltip label={othersHint}>
          <AvatarStack
            className={styles.seenAvatars}
            ariaLabel={othersHint}
            people={others.map((pseudo) => ({
              key: pseudo,
              avatarId: avatarsByPseudo?.[pseudo]?.avatarId ?? '',
              frame: avatarsByPseudo?.[pseudo]?.frame,
              pseudo,
            }))}
          />
        </Tooltip>
      )}
    </span>
  );
}

export default SeenButton;
