import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Play, Plus } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { Skeleton } from '@/shared/components/Skeleton';
import { useTranslation } from '@/shared/i18n';
import type { TitleSummary } from '@/shared/types/movie';
import { useMovieFactsText } from '@/features/movies/components/MovieFacts';
import { posterImageSrc, posterSrcAtSize, tmdbBackdropSrcSet } from '@/shared/utils/posterUrl';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import {
  SHOWCASE_STALE_TIME,
  fetchMovieShowcase,
  showcaseQueryKey,
  type ShowcaseProvider,
} from '@/features/movies/api/showcaseApi';
import type { MovieDetails } from '@/features/movies/api/moviesApi';
import TrailerModal from '@/features/movies/components/TrailerModal';
import { useMovieDetails } from '@/features/movies/hooks/useMovieDetails';
import { PROVIDER_LABEL_KEYS } from '@/features/movies/showcaseSections';
import { videosOf, youtubeWatchUrl } from '@/app/pages/movie/movieView';
import type { SpotlightRowPlan } from './homeFeedPlan';
import { useHomeFeedActions } from './homeFeedContext';
import styles from './HomeSpotlight.module.css';

const SPOTLIGHT_GENRES = 2;

interface SpotlightPick {
  title: TitleSummary;
  provider: ShowcaseProvider;
}

function SpotlightPlaceholder() {
  return (
    <div className={styles.spotlight} aria-hidden="true">
      <SpotlightBackdrop src={null} pending />
      <Skeleton variant="poster" className={styles.poster} />
      <div className={styles.text}>
        <Skeleton className={styles.badgeRoom} />
        <Skeleton className={styles.titleRoom} />
        <Skeleton className={styles.factsRoom} />
        <SpotlightOverview text={null} pending />
        <Skeleton className={styles.actionsRoom} />
      </div>
    </div>
  );
}

function SpotlightBackdrop({ src, pending }: Readonly<{ src: string | null; pending: boolean }>) {
  if (src) {
    return (
      <img
        src={src}
        srcSet={tmdbBackdropSrcSet(src)}
        sizes="(max-width: 47.9375rem) 100vw, 40rem"
        alt=""
        className={styles.backdrop}
        loading="lazy"
        decoding="async"
      />
    );
  }
  if (!pending) return null;
  return (
    <div className={styles.backdrop} aria-hidden="true" data-testid="spotlight-backdrop-room">
      <Skeleton variant="block" className={styles.backdropRoom} />
    </div>
  );
}

function SpotlightOverview({ text, pending }: Readonly<{ text: string | null; pending: boolean }>) {
  if (text) return <p className={styles.overview}>{text}</p>;
  if (!pending) return null;
  return (
    <div className={styles.overviewRoom} aria-hidden="true" data-testid="spotlight-overview-room">
      <Skeleton variant="text" />
      <Skeleton variant="text" />
      <Skeleton variant="text" />
    </div>
  );
}

function SpotlightCandidate({ plan, index }: Readonly<{ plan: SpotlightRowPlan; index: number }>) {
  const candidate = plan.candidates[index]!;
  const result = useQuery({
    queryKey: showcaseQueryKey(candidate.query),
    queryFn: ({ signal }) => fetchMovieShowcase(candidate.query, signal),
    staleTime: SHOWCASE_STALE_TIME,
  });
  if (result.isPending) return <SpotlightPlaceholder />;
  const item = result.data?.items[plan.skip];
  if (item)
    return <SpotlightCard pick={{ title: toTitleSummary(item), provider: candidate.provider }} />;
  return index + 1 < plan.candidates.length ? (
    <SpotlightCandidate plan={plan} index={index + 1} />
  ) : null;
}

function useSpotlightFacts(title: TitleSummary, details: MovieDetails | undefined) {
  const { t } = useTranslation();
  const facts = useMovieFactsText({
    year: title.year,
    runtimeMinutes: details?.runtimeMinutes ?? title.runtimeMinutes,
    voteAverage: details?.voteAverage ?? title.voteAverage,
  });
  const genres = (details?.genres ?? []).slice(0, SPOTLIGHT_GENRES).join(', ');
  const director = details?.director ? t('home.feed.by', { name: details.director }) : null;
  return [...facts, genres, director].filter(Boolean).join(', ');
}

function SpotlightCard({ pick }: Readonly<{ pick: SpotlightPick }>) {
  const { t } = useTranslation();
  const headingId = useId();
  const { library, openDetails } = useHomeFeedActions();
  const [playing, setPlaying] = useState(false);
  const { title, provider } = pick;
  const { data: details, isPending: detailsPending } = useMovieDetails(
    title.tmdbId,
    true,
    title.mediaType
  );
  const video = videosOf(details).at(0) ?? null;
  const poster = posterSrcAtSize(posterImageSrc(title.posterPath), 'w342');
  const inWatchlist = library.has(title);
  const facts = useSpotlightFacts(title, details);

  return (
    <section className={styles.spotlight} aria-labelledby={headingId}>
      <SpotlightBackdrop src={details?.backdropPath ?? null} pending={detailsPending} />
      {poster ? (
        <img src={poster} alt="" className={styles.poster} loading="lazy" decoding="async" />
      ) : null}
      <div className={styles.text}>
        <Chip size="sm" className={styles.badge}>
          {t('home.feed.spotlightBadge', { provider: t(PROVIDER_LABEL_KEYS[provider]) })}
        </Chip>
        <h2 id={headingId} className={styles.title}>
          {title.title}
        </h2>
        <p className={styles.facts}>{facts}</p>
        <SpotlightOverview text={details?.overview ?? null} pending={detailsPending} />
        <div className={styles.actions}>
          {video ? (
            <Button
              variant="primary"
              aria-label={t('home.feed.trailerFor', { title: title.title })}
              onClick={() => setPlaying(true)}
            >
              <Play size={ICON_SIZE.sm} aria-hidden />
              {t('home.feed.trailer')}
            </Button>
          ) : null}
          <Button
            variant={video ? 'secondary' : 'primary'}
            className={styles.open}
            aria-label={t('home.feed.openMovieFor', { title: title.title })}
            onClick={() => openDetails(title)}
          >
            {t('home.feed.openMovie')}
          </Button>
          <IconButton
            shape="round"
            ariaLabel={
              inWatchlist
                ? t('watchlist.card.removeActionFor', { title: title.title })
                : t('watchlist.card.addActionFor', { title: title.title })
            }
            onClick={() => library.toggle(title)}
          >
            {inWatchlist ? (
              <Check size={ICON_SIZE.md} aria-hidden />
            ) : (
              <Plus size={ICON_SIZE.md} aria-hidden />
            )}
          </IconButton>
        </div>
      </div>
      {playing ? (
        <TrailerModal
          open
          movieTitle={title.title}
          trailerUrl={video ? youtubeWatchUrl(video) : null}
          onClose={() => setPlaying(false)}
        />
      ) : null}
    </section>
  );
}

export default function HomeSpotlight({ plan }: Readonly<{ plan: SpotlightRowPlan }>) {
  return plan.candidates.length > 0 ? <SpotlightCandidate plan={plan} index={0} /> : null;
}
