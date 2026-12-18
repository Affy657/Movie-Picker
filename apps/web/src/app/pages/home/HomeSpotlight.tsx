import { useId, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Check, Play, Plus } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { Skeleton } from '@/shared/components/Skeleton';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { TitleSummary } from '@/shared/types/movie';
import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';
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

function useSpotlightPick(plan: SpotlightRowPlan): {
  pick: SpotlightPick | null;
  pending: boolean;
} {
  const results = useQueries({
    queries: plan.candidates.map((candidate) => ({
      queryKey: showcaseQueryKey(candidate.query),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchMovieShowcase(candidate.query, signal),
      staleTime: SHOWCASE_STALE_TIME,
    })),
  });
  for (const [index, result] of results.entries()) {
    if (result.isPending) return { pick: null, pending: true };
    const item = result.data?.items[plan.skip];
    if (item) {
      return {
        pick: { title: toTitleSummary(item), provider: plan.candidates[index]!.provider },
        pending: false,
      };
    }
  }
  return { pick: null, pending: false };
}

function spotlightFacts(title: TitleSummary, details: MovieDetails | undefined, t: Translate) {
  const runtime = formatRuntimeMinutes(details?.runtimeMinutes ?? title.runtimeMinutes);
  const genres = (details?.genres ?? []).slice(0, SPOTLIGHT_GENRES).join(', ');
  const director = details?.director ? t('home.feed.by', { name: details.director }) : null;
  return [title.year, runtime, genres, director].filter(Boolean).join(', ');
}

function SpotlightCard({ pick }: Readonly<{ pick: SpotlightPick }>) {
  const { t } = useTranslation();
  const headingId = useId();
  const { library, openDetails } = useHomeFeedActions();
  const [playing, setPlaying] = useState(false);
  const { title, provider } = pick;
  const details = useMovieDetails(title.tmdbId, true, title.mediaType).data;
  const video = videosOf(details).at(0) ?? null;
  const poster = posterSrcAtSize(posterImageSrc(title.posterPath), 'w342');
  const backdrop = details?.backdropPath ?? null;
  const inWatchlist = library.has(title);

  return (
    <section className={styles.spotlight} aria-labelledby={headingId}>
      {backdrop ? (
        <img
          src={backdrop}
          srcSet={tmdbBackdropSrcSet(backdrop)}
          sizes="(max-width: 47.9375rem) 100vw, 40rem"
          alt=""
          className={styles.backdrop}
          loading="lazy"
          decoding="async"
        />
      ) : null}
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
        <p className={styles.facts}>{spotlightFacts(title, details, t)}</p>
        {details?.overview ? <p className={styles.overview}>{details.overview}</p> : null}
        <div className={styles.actions}>
          {video ? (
            <Button variant="primary" onClick={() => setPlaying(true)}>
              <Play size={ICON_SIZE.sm} aria-hidden />
              {t('home.feed.trailer')}
            </Button>
          ) : null}
          <Button
            variant={video ? 'secondary' : 'primary'}
            className={styles.open}
            onClick={() => openDetails(title)}
          >
            {t('home.feed.openMovie')}
          </Button>
          <IconButton
            shape="round"
            ariaLabel={
              inWatchlist ? t('watchlist.card.removeAction') : t('watchlist.card.addAction')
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
  const { pick, pending } = useSpotlightPick(plan);
  if (pending) return <Skeleton variant="block" className={styles.skeleton} />;
  return pick ? <SpotlightCard pick={pick} /> : null;
}
