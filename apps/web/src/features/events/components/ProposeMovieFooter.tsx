import clsx from 'clsx';
import { AlertCircle, Check, Dices, ListFilter } from 'lucide-react';
import TmdbAttribution from '@/features/movies/components/TmdbAttribution';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import Avatar from '@/shared/components/Avatar';
import EmptyState from '@/shared/components/EmptyState';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './ProposeMovieDialog.module.css';
import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';

export type Proposal = { key: string; id: string; title: string };

type FeedbackTone = 'success' | 'error' | null;

export interface Author {
  name: string;
  avatarId: string | null;
  frame: AvatarFrameId | null;
}

function feedbackTone(error: string | null, toast: Proposal | null): FeedbackTone {
  if (error) return 'error';
  return toast ? 'success' : null;
}

export function FiltersHideAll({ onClear }: Readonly<{ onClear: () => void }>) {
  const { t } = useTranslation();
  return (
    <EmptyState
      compact
      icon={<ListFilter size={ICON_SIZE.lg} />}
      title={t('events.propose.emptyFilters')}
      actions={
        <Button type="button" variant="secondary" size="sm" onClick={onClear}>
          {t('movies.search.filtersClearAll')}
        </Button>
      }
    />
  );
}

export function AddedBy({ author, inPreview }: Readonly<{ author: Author; inPreview: boolean }>) {
  const { t } = useTranslation();
  const label = t('events.propose.addedBy', { name: author.name });
  if (inPreview) return <span className={styles.by}>{label}</span>;
  return (
    <span className={styles.addedBy} title={label}>
      <Avatar avatarId={author.avatarId} pseudo={author.name} size="xs" frame={author.frame} />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

type FooterDraw = { count: number; onDraw: (trigger: HTMLElement) => void };

function DrawButton({ draw }: Readonly<{ draw: FooterDraw }>) {
  const { t } = useTranslation();
  if (draw.count === 0) {
    return (
      <span className={clsx(styles.by, styles.draw)}>{t('events.propose.drawExhausted')}</span>
    );
  }
  return (
    <Button
      type="button"
      variant="secondary"
      className={styles.draw}
      onClick={(event) => draw.onDraw(event.currentTarget)}
    >
      <Dices size={ICON_SIZE.md} aria-hidden />
      {pluralizeCount(draw.count, 'events.propose.drawOne', 'events.propose.drawMany', t)}
    </Button>
  );
}

type FooterProps = {
  toast: Proposal | null;
  error: string | null;
  count: number;
  reachedLimit: number | null;
  draw: FooterDraw | null;
  onUndo: () => void;
  onClose: () => void;
};

export function ProposeFooter({
  toast,
  error,
  count,
  reachedLimit,
  draw,
  onUndo,
  onClose,
}: Readonly<FooterProps>) {
  const { t } = useTranslation();
  const tone = feedbackTone(error, toast);
  return (
    <div className={styles.footer}>
      <div
        className={clsx(
          styles.notice,
          tone === 'success' && styles.noticeSuccess,
          tone === 'error' && styles.noticeError
        )}
      >
        {tone === 'success' ? (
          <Check size={ICON_SIZE.lg} aria-hidden className={styles.noticeIcon} />
        ) : null}
        {tone === 'error' ? (
          <AlertCircle size={ICON_SIZE.lg} aria-hidden className={styles.noticeIcon} />
        ) : null}
        <div className={styles.noticeText}>
          <output>
            {tone === 'success' && toast ? t('events.propose.toast', { title: toast.title }) : null}
          </output>
          <p role="alert">{error}</p>
        </div>
        {tone === 'success' ? (
          <Button type="button" variant="ghost" className={styles.noticeAction} onClick={onUndo}>
            {t('events.propose.undo')}
          </Button>
        ) : null}
      </div>
      <div className={styles.footerRow}>
        {draw ? <DrawButton draw={draw} /> : null}
        <div className={styles.footerText}>
          {count > 0 ? (
            <span className={styles.count}>
              {pluralizeCount(
                count,
                'events.propose.sessionCountOne',
                'events.propose.sessionCountMany',
                t
              )}
            </span>
          ) : null}
          {reachedLimit === null ? null : (
            <span className={styles.limit}>
              {pluralizeCount(
                reachedLimit,
                'events.propose.limitReachedOne',
                'events.propose.limitReachedMany',
                t
              )}
            </span>
          )}
          <TmdbAttribution className={styles.attribution} />
        </div>
        <Button type="button" variant={count > 0 ? 'primary' : 'secondary'} onClick={onClose}>
          {count > 0 ? t('events.propose.done') : t('common.close')}
        </Button>
      </div>
    </div>
  );
}

export function DrawnChip({ among }: Readonly<{ among: number }>) {
  const { t } = useTranslation();
  return (
    <Chip size="sm" tone="primary" icon={Dices} className={styles.drawnChip}>
      {pluralizeCount(among, 'events.propose.drawnAmongOne', 'events.propose.drawnAmongMany', t)}
    </Chip>
  );
}

export function DrawnSelection({ selection }: Readonly<{ selection: string | null }>) {
  const { t } = useTranslation();
  if (!selection) return null;
  return (
    <p className={styles.selection}>{t('events.propose.drawnSelection', { filters: selection })}</p>
  );
}
