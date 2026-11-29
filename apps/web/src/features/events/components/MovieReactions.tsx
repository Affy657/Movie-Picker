import { useState } from 'react';
import { SmilePlus } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import { MenuPanel } from '@/shared/components/Menu';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import Tooltip from '@/shared/components/Tooltip';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useLongPress } from '@/shared/hooks/useLongPress';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useLocale, type Translate } from '@/shared/i18n';
import type { MovieReactionKind, MovieReactionSummary } from '@/shared/types/movie';
import {
  MOVIE_REACTIONS,
  MOVIE_REACTION_EMOJI,
  reactionPeople,
} from '@/features/events/lib/movieReactions';
import { VoteErrorNotice } from '@/features/events/components/eventMovieCardParts';
import styles from './MovieReactions.module.css';

const compactVariant = (compact: boolean) => (compact ? 'ghost' : 'secondary');

const reactionName = (kind: MovieReactionKind, t: Translate) => t(`movies.reactions.names.${kind}`);

function ReactionPill({
  summary,
  label,
  onToggle,
}: Readonly<{
  summary: MovieReactionSummary;
  label: string;
  onToggle?: (kind: MovieReactionKind) => void;
}>) {
  const content = <span className={styles.count}>{summary.count}</span>;
  const leading = (
    <span className={styles.emoji} aria-hidden>
      {MOVIE_REACTION_EMOJI[summary.reaction]}
    </span>
  );
  if (!onToggle) {
    return (
      <span role="img" aria-label={label} className={styles.pillSlot}>
        <Chip size="sm" leading={leading} className={styles.pill}>
          {content}
        </Chip>
      </span>
    );
  }
  return (
    <Chip
      size="sm"
      leading={leading}
      className={styles.pill}
      onClick={() => onToggle(summary.reaction)}
      selected={summary.mine}
      ariaLabel={label}
    >
      {content}
    </Chip>
  );
}

function ReactionsDetail({
  open,
  title,
  reactions,
  viewerPseudo,
  onClose,
  t,
}: Readonly<{
  open: boolean;
  title: string;
  reactions: readonly MovieReactionSummary[];
  viewerPseudo: string | null;
  onClose: () => void;
  t: Translate;
}>) {
  const { locale } = useLocale();
  return (
    <ResponsiveDialog
      open={open}
      title={t('movies.reactions.sheetTitle')}
      detail={title}
      onClose={onClose}
    >
      <ul className={styles.detail}>
        {reactions.map((r) => (
          <li key={r.reaction} className={styles.detailRow}>
            <span className={styles.detailEmoji} aria-hidden>
              {MOVIE_REACTION_EMOJI[r.reaction]}
            </span>
            <span className={styles.detailText}>
              <span className={styles.detailName}>
                {`${reactionName(r.reaction, t)} (${r.count})`}
              </span>
              <span className={styles.detailPeople}>
                {reactionPeople(r, viewerPseudo, locale, t, Number.POSITIVE_INFINITY)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </ResponsiveDialog>
  );
}

export function MovieReactionPills({
  title,
  reactions,
  viewerPseudo,
  onToggle,
  t,
}: Readonly<{
  title: string;
  reactions: readonly MovieReactionSummary[] | undefined;
  viewerPseudo: string | null;
  onToggle?: (kind: MovieReactionKind) => void;
  t: Translate;
}>) {
  const { locale } = useLocale();
  const [detailOpen, setDetailOpen] = useState(false);
  const press = useLongPress(() => setDetailOpen(true));
  const list = reactions ?? [];
  if (list.length === 0) return null;
  return (
    <>
      <ul
        className={styles.pills}
        aria-label={t('movies.reactions.groupAria', { title })}
        {...press}
      >
        {list.map((r) => {
          const label = t('movies.reactions.people', {
            name: reactionName(r.reaction, t),
            people: reactionPeople(r, viewerPseudo, locale, t),
          });
          return (
            <li key={r.reaction} className={styles.pillItem}>
              <Tooltip label={label}>
                <ReactionPill summary={r} label={label} onToggle={onToggle} />
              </Tooltip>
            </li>
          );
        })}
      </ul>
      <ReactionsDetail
        open={detailOpen}
        title={title}
        reactions={list}
        viewerPseudo={viewerPseudo}
        onClose={() => setDetailOpen(false)}
        t={t}
      />
    </>
  );
}

export function MovieReactionPicker({
  title,
  reactions,
  onToggle,
  compact = false,
  t,
}: Readonly<{
  title: string;
  reactions: readonly MovieReactionSummary[] | undefined;
  onToggle: (kind: MovieReactionKind) => void;
  compact?: boolean;
  t: Translate;
}>) {
  const menu = useMenuState({ align: 'left' });
  const mine = new Set((reactions ?? []).filter((r) => r.mine).map((r) => r.reaction));
  return (
    <div ref={menu.containerRef} className={styles.picker}>
      <Button
        {...menu.triggerProps}
        variant={menu.open ? 'soft' : compactVariant(compact)}
        size="sm"
        className={compact ? styles.pickerTriggerCompact : styles.pickerTrigger}
        aria-label={t('movies.reactions.addAria', { title })}
        title={t('movies.reactions.addTitle')}
      >
        <SmilePlus aria-hidden size={ICON_SIZE.md} />
      </Button>
      {menu.open ? (
        <MenuPanel
          {...menu.panelProps}
          ariaLabel={t('movies.reactions.paletteAria')}
          orientation="horizontal"
          className={styles.palette}
        >
          {MOVIE_REACTIONS.map(({ kind, emoji }) => {
            const name = reactionName(kind, t);
            return (
              <button
                key={kind}
                type="button"
                role="menuitemcheckbox"
                aria-checked={mine.has(kind)}
                aria-label={name}
                title={name}
                className={styles.paletteItem}
                onClick={() => {
                  onToggle(kind);
                  menu.close();
                }}
              >
                <span aria-hidden>{emoji}</span>
              </button>
            );
          })}
        </MenuPanel>
      ) : null}
    </div>
  );
}

export function MovieReactionErrorNotice({
  title,
  onRetry,
  t,
}: Readonly<{ title: string; onRetry: () => void; t: Translate }>) {
  return (
    <VoteErrorNotice
      voteError={{ message: t('movies.reactions.actionError'), onRetry }}
      title={title}
      retryAriaLabel={t('movies.reactions.retryAria', { title })}
      t={t}
    />
  );
}
