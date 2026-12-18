import { useState } from 'react';
import { Lock, RotateCcw } from 'lucide-react';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import type { ApiSchemas } from '@/shared/api/contract';
import Avatar from '@/shared/components/Avatar';
import { isKnownAvatarFrame, type AvatarFrameId } from '@/shared/components/AvatarFrameRing';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import InlineError from '@/shared/components/InlineError';
import ProgressBar from '@/shared/components/ProgressBar';
import { Skeleton } from '@/shared/components/Skeleton';
import { ChoiceCard, ChoiceGroup } from '@/shared/components/ChoiceCard';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { KOFI_URL } from '@/shared/donations/kofi';
import { apiReasonMessage } from '@/features/auth/hooks/usePhotoUpload';
import { useAvatarFrames, useChooseAvatarFrame } from '@/features/auth/hooks/useAvatarFrames';
import styles from './AvatarFramePanel.module.css';

type FrameItem = ApiSchemas['AvatarFrameItem'];
type FrameChoice = AvatarFrameId | 'none';
type ProgressFamily = 'flame' | 'patron' | 'film' | 'clap' | 'wheel' | 'critic' | 'popcorn';

const NO_FRAME = 'none';
const PERCENT = 100;

const FAMILY: Record<AvatarFrameId, ProgressFamily> = {
  flame: 'flame',
  patron: 'patron',
  filmBronze: 'film',
  filmSilver: 'film',
  filmGold: 'film',
  clap: 'clap',
  wheel: 'wheel',
  critic: 'critic',
  popcorn: 'popcorn',
};

interface Props {
  avatarId: string;
  pseudo: string;
  currentFrame: AvatarFrameId | null;
}

export default function AvatarFramePanel({ avatarId, pseudo, currentFrame }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const frames = useAvatarFrames();
  const choose = useChooseAvatarFrame();
  const [previewed, setPreviewed] = useState<FrameChoice | null>(null);
  const [replays, setReplays] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const integer = new Intl.NumberFormat(locale);
  const chosen: FrameChoice = previewed ?? currentFrame ?? NO_FRAME;
  const shownFrame = chosen === NO_FRAME ? null : chosen;
  const nameOf = (frame: AvatarFrameId) =>
    t(`auth.account.frames.names.${frame}` as TranslationKey);

  function detailOf(item: FrameItem): string {
    const family = FAMILY[item.id];
    if (item.current >= item.target) {
      return t(`auth.account.frames.earned.${family}` as TranslationKey, {
        count: integer.format(item.current),
      });
    }
    return t(`auth.account.frames.toEarn.${family}` as TranslationKey, {
      current: integer.format(item.current),
      target: integer.format(item.target),
    });
  }

  async function handleSelect(choice: FrameChoice) {
    if (choose.isPending) return;
    setPreviewed(choice);
    setReplays((count) => count + 1);
    setError(null);
    if (choice === (currentFrame ?? NO_FRAME)) return;
    try {
      await choose.mutateAsync(choice === NO_FRAME ? null : choice);
    } catch (error_) {
      setPreviewed(null);
      setError(apiReasonMessage(error_) ?? t('auth.account.frames.saveError'));
    }
  }

  const patronLocked = frames.data?.frames.some((item) => item.id === 'patron' && !item.unlocked);

  return (
    <div className={styles.panel}>
      <div className={styles.preview} data-testid="avatar-frame-preview">
        <Avatar
          key={`${chosen}-${replays}`}
          avatarId={avatarId}
          pseudo={pseudo}
          size="xl"
          frame={shownFrame}
          animateFrame={replays > 0}
        />
        <div className={styles.previewText}>
          <p className={styles.previewName}>
            {shownFrame ? nameOf(shownFrame) : t('auth.account.frames.none')}
          </p>
          <p className={styles.previewNote}>{t('auth.account.frames.previewNote')}</p>
        </div>
        {shownFrame && (
          <IconButton
            ariaLabel={t('auth.account.frames.replay')}
            onClick={() => setReplays((count) => count + 1)}
          >
            <RotateCcw size={ICON_SIZE.md} aria-hidden />
          </IconButton>
        )}
      </div>

      {frames.isPending && <Skeleton className={styles.loading} />}

      {frames.isError && (
        <InlineError
          message={t('auth.account.frames.loadError')}
          retryLabel={t('common.retry')}
          onRetry={() => void frames.refetch()}
        />
      )}

      {frames.data && (
        <ChoiceGroup<FrameChoice>
          value={chosen}
          onChange={(choice) => {
            if (!choose.isPending) setPreviewed(choice);
          }}
          onSelect={(choice) => void handleSelect(choice)}
          ariaLabel={t('auth.account.frames.groupLabel')}
          className={styles.grid}
        >
          <ChoiceCard
            value={NO_FRAME}
            layout="tile"
            tileAlign="top"
            ariaLabel={t('auth.account.frames.none')}
            title={t('auth.account.frames.none')}
            className={styles.tile}
          >
            <Avatar avatarId={avatarId} pseudo={pseudo} size="lg" />
          </ChoiceCard>
          {frames.data.frames
            .filter((item) => isKnownAvatarFrame(item.id))
            .map((item) => {
              const name = nameOf(item.id);
              const detail = detailOf(item);
              const showProgress = item.current < item.target && item.target > 1;
              return (
                <ChoiceCard
                  key={item.id}
                  value={item.id}
                  layout="tile"
                  tileAlign="top"
                  disabled={!item.unlocked}
                  ariaLabel={
                    item.unlocked ? name : t('auth.account.frames.locked', { name, detail })
                  }
                  title={name}
                  description={
                    showProgress ? (
                      <ProgressBar
                        value={(item.current / item.target) * PERCENT}
                        label={detail}
                        tone="primary"
                        layout="stacked"
                        className={styles.progress}
                      />
                    ) : (
                      detail
                    )
                  }
                  className={styles.tile}
                >
                  <Avatar avatarId={avatarId} pseudo={pseudo} size="lg" frame={item.id} />
                  {!item.unlocked && (
                    <Lock size={ICON_SIZE.sm} className={styles.lock} aria-hidden />
                  )}
                </ChoiceCard>
              );
            })}
        </ChoiceGroup>
      )}

      {patronLocked && (
        <Chip href={KOFI_URL} external className={styles.support}>
          {t('auth.account.frames.support')}
        </Chip>
      )}

      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
