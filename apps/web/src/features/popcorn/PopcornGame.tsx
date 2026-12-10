import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, Share2 } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import Button from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { TabPanel, Tabs } from '@/shared/components/Tabs';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import { useTranslation } from '@/shared/i18n';
import { shareImageFile } from '@/shared/utils/shareImageFile';
import type { PopcornLabels, PopcornMode } from './drawPopcornRun';
import { usePopcornScores, useRecordPopcornRun, type PopcornScores } from './popcornApi';
import {
  readPopcornBest,
  readPopcornWeekBest,
  recordPopcornWeekScore,
  recordPopcornScore,
} from './popcornBest';
import { popcornWeekKey } from './popcornWeekly';
import type { PopcornRecords, PopcornResult, PopcornRival } from './popcornLoop';
import PopcornBoard from './PopcornBoard';
import PopcornScreen from './PopcornScreen';
import { POPCORN_SHARE_FILE, renderPopcornShareImage } from './popcornShare';
import PopcornSkinPicker from './PopcornSkinPicker';
import {
  readPopcornSkin,
  savePopcornSkin,
  wornPopcornSkin,
  type PopcornSkinId,
} from './popcornSkins';
import { createPopcornSound, readPopcornSound, savePopcornSound } from './popcornSound';
import styles from './PopcornGame.module.css';

const MODES: ReadonlyArray<PopcornMode> = ['free', 'week'];

type DeviceRecords = { best: number; weekBest: number };

function readDeviceRecords(): DeviceRecords {
  return { best: readPopcornBest(), weekBest: readPopcornWeekBest(popcornWeekKey(new Date())) };
}

function currentPlayers(scores: PopcornScores | undefined): PopcornScores['players'] {
  if (!scores) return [];
  if (scores.week === popcornWeekKey(new Date())) return scores.players;
  return scores.players.map((player) => ({ ...player, weekBest: 0 }));
}

function accountRecords(players: PopcornScores['players']): PopcornRecords {
  const me = players.find((player) => player.isMe);
  return { best: me?.best ?? 0, weekBest: me?.weekBest ?? 0 };
}

function beatsAccount(result: PopcornResult, account: PopcornRecords): boolean {
  if (result.score > account.best) return true;
  return result.mode === 'week' && result.score > account.weekBest;
}

function rivalsOf(players: PopcornScores['players']): PopcornRival[] {
  return players
    .filter((player) => !player.isMe)
    .map((player) => ({ name: player.displayName, best: player.best, weekBest: player.weekBest }));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

function announcementKey(result: PopcornResult) {
  if (result.newBest) return 'popcorn.announceNewBest' as const;
  if (result.newWeekBest) return 'popcorn.announceNewWeekBest' as const;
  return 'popcorn.announceOver' as const;
}

export default function PopcornGame() {
  const { t, locale } = useTranslation();
  const keyboard = useHasHoverCapability();
  const { user } = useAuth();
  const signedIn = user !== null;
  const hintId = useId();
  const tabsId = useId();
  const [mode, setMode] = useState<PopcornMode>('free');
  const [device, setDevice] = useState(readDeviceRecords);
  const [chosenSkin, setChosenSkin] = useState(readPopcornSkin);
  const [sound] = useState(() => createPopcornSound(readPopcornSound()));
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [reducedMotion] = useState(prefersReducedMotion);
  const [announcement, setAnnouncement] = useState('');
  const [shareImage, setShareImage] = useState<Blob | null>(null);
  const shareTicket = useRef(0);
  const scores = usePopcornScores(signedIn);
  const recordRun = useRecordPopcornRun();

  useEffect(() => () => sound.close(), [sound]);

  const players = useMemo(() => currentPlayers(scores.data), [scores.data]);
  const account = useMemo(() => accountRecords(players), [players]);
  const records = signedIn && scores.isSuccess ? account : device;
  const rivals = useMemo(() => rivalsOf(players), [players]);
  const unlockBest = Math.max(device.best, account.best);
  const skin = wornPopcornSkin(chosenSkin, unlockBest);

  const labels = useMemo<PopcornLabels>(
    () => ({
      best: t('popcorn.best'),
      weekBest: t('popcorn.weekBest'),
      start: t(keyboard ? 'popcorn.startKeyboard' : 'popcorn.startTouch'),
      replay: t(keyboard ? 'popcorn.replayKeyboard' : 'popcorn.replayTouch'),
      resume: t(keyboard ? 'popcorn.resumeKeyboard' : 'popcorn.resumeTouch'),
      pause: t('popcorn.pause'),
      over: t('popcorn.over'),
      newBest: t('popcorn.newBest'),
      newWeekBest: t('popcorn.newWeekBest'),
      streak: (multiplier) => t('popcorn.streak', { multiplier }),
      passed: (name) => t('popcorn.passed', { name }),
      stages: {
        lobby: t('popcorn.stages.lobby'),
        trailers: t('popcorn.stages.trailers'),
        feature: t('popcorn.stages.feature'),
        finale: t('popcorn.stages.finale'),
        credits: t('popcorn.stages.credits'),
      },
    }),
    [keyboard, t]
  );

  const handleOver = useCallback(
    (result: PopcornResult) => {
      const week = popcornWeekKey(new Date());
      recordPopcornScore(result.score);
      if (result.mode === 'week') recordPopcornWeekScore(week, result.score);
      setDevice(readDeviceRecords());
      if (signedIn && beatsAccount(result, account))
        recordRun.mutate({
          score: result.score,
          seconds: result.seconds,
          week: result.mode === 'week' ? week : undefined,
        });
      setAnnouncement(t(announcementKey(result), { score: result.score }));
      setShareImage(null);
      shareTicket.current += 1;
      const ticket = shareTicket.current;
      void renderPopcornShareImage({
        text: {
          score: new Intl.NumberFormat(locale).format(result.score),
          caption: t(result.newBest ? 'popcorn.shareCaptionNewBest' : 'popcorn.shareCaption'),
          footer: t('popcorn.shareFooter'),
        },
        highlight: result.newBest,
        skin,
        element: document.documentElement,
      }).then((image) => {
        if (ticket === shareTicket.current) setShareImage(image);
      });
    },
    [account, locale, recordRun, signedIn, skin, t]
  );

  const chooseSkin = (next: PopcornSkinId) => {
    setChosenSkin(next);
    savePopcornSkin(next);
  };

  const toggleSound = () => {
    sound.enabled = !sound.enabled;
    savePopcornSound(sound.enabled);
    if (sound.enabled) sound.unlock();
    setSoundOn(sound.enabled);
  };

  const share = () => {
    if (shareImage) void shareImageFile({ blob: shareImage, fileName: POPCORN_SHARE_FILE });
  };

  const changeMode = (next: PopcornMode) => {
    shareTicket.current += 1;
    setMode(next);
    setShareImage(null);
  };

  return (
    <div className={styles.game}>
      <Tabs
        idBase={tabsId}
        tabs={MODES.map((key) => ({ key, label: t(`popcorn.modes.${key}`) }))}
        active={mode}
        onChange={changeMode}
        ariaLabel={t('popcorn.modesLabel')}
        variant="pill"
      />
      <TabPanel idBase={tabsId} tabKey={mode} active className={styles.panel}>
        <PopcornScreen
          key={mode}
          mode={mode}
          labels={labels}
          skin={skin}
          records={records}
          rivals={rivals}
          sound={sound}
          hintId={hintId}
          reducedMotion={reducedMotion}
          touchPad={!keyboard}
          onOver={handleOver}
        />
        <div className={styles.toolbar}>
          <p id={hintId} className="visually-hidden">
            {t(keyboard ? 'popcorn.hintKeyboard' : 'popcorn.hintTouch')}
          </p>
          <div className={styles.actions}>
            {shareImage ? (
              <Button variant="secondary" size="sm" onClick={share}>
                <Share2 size={ICON_SIZE.sm} aria-hidden="true" />
                {t('popcorn.share')}
              </Button>
            ) : null}
            <IconButton ariaLabel={t('popcorn.sound')} onClick={toggleSound} aria-pressed={soundOn}>
              {soundOn ? <Volume2 size={ICON_SIZE.md} /> : <VolumeX size={ICON_SIZE.md} />}
            </IconButton>
          </div>
        </div>
        {recordRun.isError ? <p className={styles.note}>{t('popcorn.saveError')}</p> : null}
        <PopcornBoard
          mode={mode}
          signedIn={signedIn}
          scores={scores.data ? { ...scores.data, players } : undefined}
          failed={scores.isError}
        />
        <PopcornSkinPicker value={skin} best={unlockBest} onChange={chooseSkin} />
      </TabPanel>
      <output className="visually-hidden">{announcement}</output>
    </div>
  );
}
