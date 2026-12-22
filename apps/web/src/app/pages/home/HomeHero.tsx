import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { Play, Plus, UserPlus } from 'lucide-react';
import Button, { buttonClass } from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import AvatarStack from '@/shared/components/AvatarStack';
import EventLifecyclePill from '@/shared/components/EventLifecyclePill';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useLocale, useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useMovieFactsText } from '@/features/movies/components/MovieFacts';
import { normalizeMyEventLifecycle } from '@/shared/utils/myEventLifecycle';
import { posterImageSrc, posterSrcAtSize, tmdbBackdropSrcSet } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useOpenCreateEvent } from '@/features/events/components/create-event/createEventDialogContext';
import MyEventsConfirmDialogs from '@/features/events/pages/my-events/MyEventsConfirmDialogs';
import { useMyEventsActions } from '@/features/events/pages/my-events/useMyEventsActions';
import { participantsCountLabel } from '@/features/events/utils/eventLabels';
import type { MyEventSummary, MyEventWinnerMovie } from '@/features/events/types';
import PosterFan from '@/features/movies/components/PosterFan';
import PosterWall from '@/features/movies/components/PosterWall';
import TrailerModal from '@/features/movies/components/TrailerModal';
import { useMovieDetails } from '@/features/movies/hooks/useMovieDetails';
import type { MovieDetails } from '@/features/movies/api/moviesApi';
import { videosOf, youtubeWatchUrl } from '@/app/pages/movie/movieView';
import { homeNightStage, homeNightWhen, type HomeNightStage } from './homeNight';
import { rememberHeroHeight, rememberedHeroHeight } from './homeLayoutMemory';
import { useHomeNight } from './useHomeNight';
import styles from './HomeHero.module.css';

const ROW_POSTER_COUNT = 6;
const STAGES_WITH_FILMS = new Set<HomeNightStage>(['vote', 'open', 'spin', 'pending']);
const STAGES_WITH_INVITE = new Set<HomeNightStage>(['propose', 'vote', 'open']);
const STAGES_WITH_WINNER = new Set<HomeNightStage>(['winner', 'rate']);

function useRememberedHeight(ref: RefObject<HTMLDivElement | null>, settled: boolean) {
  useEffect(() => {
    const element = ref.current;
    if (!settled || !element) return;
    const remember = () =>
      rememberHeroHeight(window.innerWidth, element.getBoundingClientRect().height);
    remember();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(remember);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, settled]);
}

function HeroFrame({
  compact = false,
  centered = false,
  loading = false,
  children,
}: Readonly<{ compact?: boolean; centered?: boolean; loading?: boolean; children?: ReactNode }>) {
  const ref = useRef<HTMLDivElement>(null);
  const [reserved] = useState(() => (loading ? rememberedHeroHeight(window.innerWidth) : null));
  useRememberedHeight(ref, !loading);
  const style =
    reserved === null ? undefined : ({ '--home-hero-reserved': `${reserved}px` } as CSSProperties);
  return (
    <div
      ref={ref}
      data-testid="home-hero"
      className={clsx(styles.hero, compact && styles.compact, reserved !== null && styles.reserved)}
      style={style}
    >
      <PosterWall veil={centered ? 'spot' : 'side'} />
      {children}
    </div>
  );
}

function NoNightHero() {
  const { t } = useTranslation();
  const openCreateEvent = useOpenCreateEvent();
  return (
    <HeroFrame centered>
      <div className={styles.empty}>
        <h1 className={styles.question}>{t('home.title')}</h1>
        <Button variant="primary" size="lg" onClick={() => openCreateEvent()}>
          <Plus size={ICON_SIZE.sm} aria-hidden />
          {t('home.night.create')}
        </Button>
      </div>
    </HeroFrame>
  );
}

type Trailer = { open: () => void } | null;

function useWinnerFacts(winner: MyEventWinnerMovie, details: MovieDetails | undefined) {
  const { t } = useTranslation();
  const seasons =
    winner.mediaType === 'tv' && details?.seasonCount
      ? pluralizeCount(
          details.seasonCount,
          'movies.details.seasonsOne',
          'movies.details.seasonsMany',
          t
        )
      : null;
  return useMovieFactsText(
    {
      year: winner.year,
      runtimeMinutes: details?.runtimeMinutes,
      voteAverage: details?.voteAverage,
    },
    { length: seasons }
  ).join(', ');
}

function WinnerFilm({
  winner,
  details,
  trailer,
  wide,
}: Readonly<{
  winner: MyEventWinnerMovie;
  details: MovieDetails | undefined;
  trailer: Trailer;
  wide: boolean;
}>) {
  const { t } = useTranslation();
  const poster = posterSrcAtSize(posterImageSrc(winner.posterPath), 'w342');
  const facts = useWinnerFacts(winner, details);
  const still = details?.backdropPath ?? null;

  return (
    <div className={styles.winner}>
      <span className={styles.winnerPoster}>
        {poster ? <img src={poster} alt="" className={styles.cover} decoding="async" /> : null}
      </span>
      <div className={styles.winnerText}>
        <p className={styles.winnerLabel}>{t('home.night.winner')}</p>
        <h2 className={styles.winnerTitle}>{winner.title}</h2>
        {facts ? <p className={styles.facts}>{facts}</p> : null}
      </div>
      {wide && trailer ? (
        <button type="button" className={styles.trailer} onClick={trailer.open}>
          {still ? (
            <img
              src={still}
              srcSet={tmdbBackdropSrcSet(still)}
              sizes="40rem"
              alt=""
              className={styles.cover}
              decoding="async"
            />
          ) : null}
          <span className={styles.trailerPlay} aria-hidden="true">
            <Play size={ICON_SIZE.lg} />
          </span>
          <span className={styles.trailerLabel}>{t('home.night.trailer')}</span>
        </button>
      ) : null}
    </div>
  );
}

function ProposedRow({ event, muted }: Readonly<{ event: MyEventSummary; muted: boolean }>) {
  const { t } = useTranslation();
  const labelId = useId();
  const films = (event.topMovies ?? []).slice(0, ROW_POSTER_COUNT);
  if (films.length === 0) return null;
  return (
    <div className={styles.proposed}>
      <h2 id={labelId} className={styles.overline}>
        {t('home.night.proposed')}
      </h2>
      <ul className={clsx(styles.row, muted && styles.muted)} aria-labelledby={labelId}>
        {films.map((film, index) => {
          const src = posterSrcAtSize(posterImageSrc(film.posterPath), 'w342');
          return (
            <li key={`${index}-${film.title}`} className={styles.rowPoster}>
              {src ? (
                <img src={src} alt={film.title} className={styles.cover} decoding="async" />
              ) : (
                <span className="visually-hidden">{film.title}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ProposedFan({ event, muted }: Readonly<{ event: MyEventSummary; muted: boolean }>) {
  const srcs = (event.topMovies ?? []).map((film) => posterImageSrc(film.posterPath));
  if (srcs.length === 0) return null;
  return (
    <div className={clsx(styles.fanStage, muted && styles.muted)}>
      <PosterFan layout="spread" srcs={srcs} className={styles.fan} />
    </div>
  );
}

function InviteLink({ slug, iconOnly }: Readonly<{ slug: string; iconOnly: boolean }>) {
  const { t } = useTranslation();
  return (
    <Link
      to={ROUTES.eventDetail(slug)}
      state={{ openInvite: true }}
      className={buttonClass({ className: iconOnly ? styles.iconAction : undefined })}
      aria-label={iconOnly ? t('home.night.invite') : undefined}
    >
      <UserPlus size={ICON_SIZE.sm} aria-hidden />
      {iconOnly ? null : t('home.night.invite')}
    </Link>
  );
}

function PrimaryAction({
  event,
  stage,
}: Readonly<{ event: MyEventSummary; stage: HomeNightStage }>) {
  const { t } = useTranslation();
  const className = buttonClass({ variant: 'primary', className: styles.primary });
  if (stage === 'propose') {
    return (
      <Link to={ROUTES.eventDetail(event.slug)} state={{ openPropose: true }} className={className}>
        <Plus size={ICON_SIZE.sm} aria-hidden />
        {t('home.night.propose')}
      </Link>
    );
  }
  if (stage === 'rate') {
    return (
      <Link to={ROUTES.eventDetailRating(event.slug)} className={className}>
        {t((event.winnerMovies?.length ?? 0) > 1 ? 'home.night.rateMany' : 'home.night.rate')}
      </Link>
    );
  }
  const labels = {
    vote: 'home.night.vote',
    open: 'home.night.open',
    spin: 'home.night.spin',
    pending: 'home.night.spin',
    winner: 'home.night.open',
  } as const;
  return (
    <Link to={ROUTES.eventDetail(event.slug)} className={className}>
      {t(labels[stage])}
    </Link>
  );
}

function NightActions({
  event,
  stage,
  iconInvite,
  trailer,
  onClose,
}: Readonly<{
  event: MyEventSummary;
  stage: HomeNightStage;
  iconInvite: boolean;
  trailer: Trailer;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const secondary = buttonClass({ className: styles.secondary });
  return (
    <div className={styles.actions}>
      <PrimaryAction event={event} stage={stage} />
      {STAGES_WITH_INVITE.has(stage) ? (
        <InviteLink slug={event.slug} iconOnly={iconInvite} />
      ) : null}
      {stage === 'winner' && trailer ? (
        <Button className={styles.secondary} onClick={trailer.open}>
          <Play size={ICON_SIZE.sm} aria-hidden />
          {t('home.night.trailer')}
        </Button>
      ) : null}
      {stage === 'pending' ? (
        <Button className={styles.secondary} onClick={onClose}>
          {t('home.night.close')}
        </Button>
      ) : null}
      {stage === 'rate' ? (
        <Link to={ROUTES.eventDetail(event.slug)} className={secondary}>
          {t('home.night.open')}
        </Link>
      ) : null}
    </div>
  );
}

function NightHeading({ event }: Readonly<{ event: MyEventSummary }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const preview = event.participantsPreview ?? [];
  const hidden = Math.max((event.participantCount ?? 0) - preview.length, 0);
  return (
    <div className={styles.heading}>
      <EventLifecyclePill
        variant="text"
        lifecycle={normalizeMyEventLifecycle(event.lifecycle)}
        className={styles.status}
      />
      <h1 className={styles.nightTitle}>{event.title}</h1>
      <AvatarStack
        className={styles.people}
        people={preview.map((person, index) => ({
          key: `${index}-${person.pseudo}`,
          avatarId: person.avatarId,
          frame: person.avatarFrame,
          pseudo: person.pseudo,
        }))}
        max={preview.length}
        hidden={hidden}
        size="sm"
        ariaLabel={participantsCountLabel(event.participantCount ?? 0, t)}
      />
      <p className={styles.when}>{homeNightWhen(event, locale, t)}</p>
    </div>
  );
}

function useWinnerTrailer(winner: MyEventWinnerMovie | null) {
  const [playing, setPlaying] = useState(false);
  const detailsQuery = useMovieDetails(winner?.tmdbId, winner !== null, winner?.mediaType);
  const video = videosOf(detailsQuery.data)[0] ?? null;
  return {
    details: detailsQuery.data,
    trailer: video ? { open: () => setPlaying(true) } : null,
    modal: winner ? (
      <TrailerModal
        open={playing}
        movieTitle={winner.title}
        trailerUrl={video ? youtubeWatchUrl(video) : null}
        onClose={() => setPlaying(false)}
      />
    ) : null,
  };
}

function WinnerListItem({
  winner,
  wide,
  withTrailer,
}: Readonly<{ winner: MyEventWinnerMovie; wide: boolean; withTrailer: boolean }>) {
  const { t } = useTranslation();
  const { details, trailer, modal } = useWinnerTrailer(winner);
  const poster = posterSrcAtSize(posterImageSrc(winner.posterPath), 'w342');
  const facts = useWinnerFacts(winner, details);
  const trailerName = t('home.feed.trailerFor', { title: winner.title });

  return (
    <li className={styles.winnerItem}>
      <span className={styles.winnerPoster}>
        {poster ? <img src={poster} alt="" className={styles.cover} decoding="async" /> : null}
      </span>
      <div className={styles.winnerText}>
        <h3 className={styles.winnerItemTitle}>{winner.title}</h3>
        {facts ? <p className={styles.facts}>{facts}</p> : null}
        {wide && trailer ? (
          <Button
            size="sm"
            className={styles.winnerItemTrailer}
            aria-label={trailerName}
            onClick={trailer.open}
          >
            <Play size={ICON_SIZE.sm} aria-hidden />
            {t('home.night.trailer')}
          </Button>
        ) : null}
      </div>
      {!wide && withTrailer && trailer ? (
        <IconButton ariaLabel={trailerName} onClick={trailer.open}>
          <Play size={ICON_SIZE.md} aria-hidden />
        </IconButton>
      ) : null}
      {modal}
    </li>
  );
}

function WinnerList({
  winners,
  wide,
  withTrailers,
}: Readonly<{ winners: readonly MyEventWinnerMovie[]; wide: boolean; withTrailers: boolean }>) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <div>
      <h2 id={labelId} className={clsx(styles.winnerLabel, styles.winnersLabel)}>
        {t('home.night.winners')}
      </h2>
      <ul
        className={clsx(styles.winners, winners.length > 2 && styles.manyWinners)}
        aria-labelledby={labelId}
      >
        {winners.map((winner, index) => (
          <WinnerListItem
            key={`${index}-${winner.title}`}
            winner={winner}
            wide={wide}
            withTrailer={withTrailers}
          />
        ))}
      </ul>
    </div>
  );
}

function NightHero({ event }: Readonly<{ event: MyEventSummary }>) {
  const isMobile = useIsMobile();
  const actions = useMyEventsActions();
  const stage = homeNightStage(event);
  const winners = STAGES_WITH_WINNER.has(stage) ? (event.winnerMovies ?? []) : [];
  const winner = winners.length === 1 ? winners[0]! : null;
  const { details, trailer, modal } = useWinnerTrailer(winner);
  const muted = stage === 'pending';
  const closeNight = () =>
    (event.winnerMovies?.length ?? 0) > 0
      ? actions.handleFinishNight(event.slug, event.title)
      : actions.handleCloseWithoutMovie(event.slug, event.title);

  let films: ReactNode = null;
  if (winners.length > 1) {
    films = <WinnerList winners={winners} wide={!isMobile} withTrailers={stage === 'winner'} />;
  } else if (winner) {
    films = <WinnerFilm winner={winner} details={details} trailer={trailer} wide={!isMobile} />;
  } else if (STAGES_WITH_FILMS.has(stage)) {
    films = isMobile ? (
      <ProposedFan event={event} muted={muted} />
    ) : (
      <ProposedRow event={event} muted={muted} />
    );
  }

  return (
    <HeroFrame compact>
      <div className={styles.night}>
        <NightHeading event={event} />
        <NightActions
          event={event}
          stage={stage}
          iconInvite={isMobile}
          trailer={isMobile ? trailer : null}
          onClose={closeNight}
        />
        {films ? <div className={styles.films}>{films}</div> : null}
      </div>
      {modal}
      <MyEventsConfirmDialogs actions={actions} historyEvents={[]} />
    </HeroFrame>
  );
}

export default function HomeHero() {
  const { user, isLoading } = useAuth();
  const night = useHomeNight(!!user);

  if (isLoading || night.isPending) {
    return (
      <HeroFrame loading>
        <div className={styles.placeholder} aria-hidden="true" />
      </HeroFrame>
    );
  }
  if (!night.event) return <NoNightHero />;
  return <NightHero event={night.event} />;
}
