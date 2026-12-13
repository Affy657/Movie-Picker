import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Music, Share2, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import Button from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import { useTranslation } from '@/shared/i18n';
import { shareImageFile } from '@/shared/utils/shareImageFile';
import type { PopcornLabels } from './drawPopcornRun';
import { usePopcornScores, useRecordPopcornRun, type PopcornScores } from './popcornApi';
import { readPopcornBest, recordPopcornScore } from './popcornBest';
import type { PopcornResult, PopcornRival } from './popcornLoop';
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
import {
  createPopcornSound,
  readPopcornMusic,
  readPopcornSound,
  savePopcornMusic,
  savePopcornSound,
} from './popcornSound';
import styles from './PopcornGame.module.css';

function accountBest(players: PopcornScores['players']): number {
  return players.find((player) => player.isMe)?.best ?? 0;
}

function rivalsOf(players: PopcornScores['players']): PopcornRival[] {
  return players
    .filter((player) => !player.isMe)
    .map((player) => ({ name: player.displayName, best: player.best }));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

function announcementKey(result: PopcornResult) {
  return result.newBest ? ('popcorn.announceNewBest' as const) : ('popcorn.announceOver' as const);
}

export default function PopcornGame() {
  const { t, locale } = useTranslation();
  const keyboard = useHasHoverCapability();
  const { user } = useAuth();
  const signedIn = user !== null;
  const hintId = useId();
  const [deviceBest, setDeviceBest] = useState(readPopcornBest);
  const [chosenSkin, setChosenSkin] = useState(readPopcornSkin);
  const [sound] = useState(() =>
    createPopcornSound({ enabled: readPopcornSound(), musicEnabled: readPopcornMusic() })
  );
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [musicOn, setMusicOn] = useState(sound.musicEnabled);
  const [reducedMotion] = useState(prefersReducedMotion);
  const [announcement, setAnnouncement] = useState('');
  const [shareImage, setShareImage] = useState<Blob | null>(null);
  const shareTicket = useRef(0);
  const scores = usePopcornScores(signedIn);
  const recordRun = useRecordPopcornRun();

  useEffect(() => () => sound.close(), [sound]);

  const players = useMemo(() => scores.data?.players ?? [], [scores.data]);
  const account = accountBest(players);
  const best = signedIn && scores.isSuccess ? account : deviceBest;
  const rivals = useMemo(() => rivalsOf(players), [players]);
  const unlockBest = Math.max(deviceBest, account);
  const skin = wornPopcornSkin(chosenSkin, unlockBest);

  const labels = useMemo<PopcornLabels>(
    () => ({
      best: t('popcorn.best'),
      start: t(keyboard ? 'popcorn.startKeyboard' : 'popcorn.startTouch'),
      replay: t(keyboard ? 'popcorn.replayKeyboard' : 'popcorn.replayTouch'),
      resume: t(keyboard ? 'popcorn.resumeKeyboard' : 'popcorn.resumeTouch'),
      pause: t('popcorn.pause'),
      over: t('popcorn.over'),
      newBest: t('popcorn.newBest'),
      behindBest: (points) => t('popcorn.behindBest', { points }),
      equalBest: t('popcorn.equalBest'),
      streak: (multiplier) => t('popcorn.streak', { multiplier }),
      passed: (name) => t('popcorn.passed', { name }),
      stages: {
        lobby: t('popcorn.stages.lobby'),
        trailers: t('popcorn.stages.trailers'),
        feature: t('popcorn.stages.feature'),
        finale: t('popcorn.stages.finale'),
        credits: t('popcorn.stages.credits'),
      },
      feature: (genre) => t('popcorn.featureTitle', { genre }),
      genres: {
        adventure: t('popcorn.genres.adventure'),
        western: t('popcorn.genres.western'),
        horror: t('popcorn.genres.horror'),
        scifi: t('popcorn.genres.scifi'),
        saga: t('popcorn.genres.saga'),
        pirates: t('popcorn.genres.pirates'),
        dinosaurs: t('popcorn.genres.dinosaurs'),
        noir: t('popcorn.genres.noir'),
        romance: t('popcorn.genres.romance'),
      },
      stats: {
        kernels: (count) => t(count > 1 ? 'popcorn.stats.kernels' : 'popcorn.stats.kernel'),
        bestStreak: t('popcorn.stats.bestStreak'),
        reached: t('popcorn.stats.reached'),
      },
      bonuses: { vip: t('popcorn.bonuses.vip'), magnet: t('popcorn.bonuses.magnet') },
      crawl: {
        intro: t('popcorn.crawl.intro'),
        episode: t('popcorn.crawl.episode'),
        title: t('popcorn.crawl.title'),
        text: t('popcorn.crawl.text'),
      },
    }),
    [keyboard, t]
  );

  const handleOver = useCallback(
    (result: PopcornResult) => {
      recordPopcornScore(result.score);
      setDeviceBest(readPopcornBest());
      if (signedIn && result.score > account)
        recordRun.mutate({ score: result.score, seconds: result.seconds });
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

  const toggleMusic = () => {
    sound.musicEnabled = !sound.musicEnabled;
    savePopcornMusic(sound.musicEnabled);
    if (sound.musicEnabled) sound.unlock();
    setMusicOn(sound.musicEnabled);
  };

  const share = () => {
    if (shareImage) void shareImageFile({ blob: shareImage, fileName: POPCORN_SHARE_FILE });
  };

  return (
    <div className={styles.game}>
      <div className={styles.panel}>
        <PopcornScreen
          labels={labels}
          skin={skin}
          best={best}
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
            <IconButton ariaLabel={t('popcorn.music')} onClick={toggleMusic} aria-pressed={musicOn}>
              <Music size={ICON_SIZE.md} className={musicOn ? undefined : styles.off} />
            </IconButton>
            <IconButton ariaLabel={t('popcorn.sound')} onClick={toggleSound} aria-pressed={soundOn}>
              {soundOn ? <Volume2 size={ICON_SIZE.md} /> : <VolumeX size={ICON_SIZE.md} />}
            </IconButton>
          </div>
        </div>
        {recordRun.isError ? <p className={styles.note}>{t('popcorn.saveError')}</p> : null}
        <PopcornBoard signedIn={signedIn} scores={scores.data} failed={scores.isError} />
        <PopcornSkinPicker value={skin} best={unlockBest} onChange={chooseSkin} />
      </div>
      <output className="visually-hidden">{announcement}</output>
    </div>
  );
}
