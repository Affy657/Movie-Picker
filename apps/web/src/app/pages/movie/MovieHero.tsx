import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { ExternalLink, Film, Tv } from 'lucide-react';
import type { LetterboxdRating, MovieNights } from '@/features/movies/api/moviesApi';
import { Skeleton } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { WatchProviderOffer } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import { safeTmdbWatchUrl } from '@/shared/utils/isSafeTmdbWatchPageUrl';
import WatchProviderChips from '@/features/movies/components/WatchProviderChips';
import {
  flatrateHref,
  hasStoreOffers,
  visibleBundles,
  type StreamingBundle,
  type StreamingLinks,
} from '@/features/movies/utils/streamingLinks';
import Chip from '@/shared/components/Chip';
import { isSafeTmdbLogoUrl, tmdbLogoSrcForUi } from '@/shared/utils/tmdbLogo';
import StoreOffersMenu from '@/app/pages/movie/StoreOffersMenu';
import ContentWarningChips from '@/features/movies/components/ContentWarningChips';
import type { ContentWarning } from '@/features/movies/utils/contentWarnings';
import { LETTERBOXD_TO_RATING } from '@/features/movies/hooks/useLetterboxdRating';
import { countLabel, scoreParts, type Audience } from '@/app/pages/movie/moviePageFacts';
import { HERO_POSTER_SIZES } from '@/app/pages/movie/heroPoster';
import styles from './MovieHero.module.css';

export interface MovieHeroView {
  title: string;
  originalTitle: string | null;
  facts: string[];
  genres: string[];
  audience: Audience | null;
  contentWarnings: ContentWarning[];
  posterSrc: string | undefined;
  posterSrcSet: string | undefined;
  backdropSrc: string | null;
  backdropSrcSet: string | undefined;
  voteAverage: number | null;
  voteCount: number | null;
  providers: WatchProviderOffer[];
  watchPageUrl: string | null;
  isTv: boolean;
  detailsPending: boolean;
}

export interface PersonalScore {
  label: string;
  content: ReactNode;
}

interface MovieHeroProps {
  view: MovieHeroView;
  nights: MovieNights | undefined;
  letterboxd?: LetterboxdRating | null;
  streamingLinks?: StreamingLinks;
  scale: RatingScale;
  personalScore?: PersonalScore | null;
  friendsWatched?: ReactNode;
  topLink: ReactNode;
  actions: ReactNode;
  posterAction?: ReactNode;
  triggerWarnings?: ReactNode;
  rankMention?: ReactNode;
}

export function audienceShort(audience: Audience, t: Translate): string {
  return audience.kind === 'all'
    ? t('moviePage.audienceAll')
    : t('moviePage.audienceShort', { age: audience.age });
}

function Score({
  value,
  label,
  detail,
  link,
  highlight = false,
}: Readonly<{
  value: { value: string; max: number };
  label: string;
  detail: string | null;
  link?: { href: string; ariaLabel: string };
  highlight?: boolean;
}>) {
  return (
    <div className={clsx(styles.score, highlight && styles.scoreHighlight)}>
      <dt className={styles.scoreLabel}>
        {link ? (
          <a
            href={link.href}
            aria-label={link.ariaLabel}
            target="_blank"
            rel="noreferrer noopener"
            className={clsx(styles.scoreSource, styles.scoreLink)}
          >
            {label}
            <ExternalLink aria-hidden size={ICON_SIZE.xs} />
          </a>
        ) : (
          <span className={styles.scoreSource}>{label}</span>
        )}
        {detail ? <span className={styles.scoreDetail}>{detail}</span> : null}
      </dt>
      <dd className={styles.scoreValue}>
        {value.value}
        <small className={styles.scoreMax}>/{value.max}</small>
      </dd>
    </div>
  );
}

function Scores({
  view,
  nights,
  letterboxd,
  scale,
  personal,
  locale,
  t,
}: Readonly<{
  view: MovieHeroView;
  nights: MovieNights | undefined;
  letterboxd: LetterboxdRating | null | undefined;
  scale: RatingScale;
  personal: PersonalScore | null | undefined;
  locale: LocaleCode;
  t: Translate;
}>) {
  const tmdb = scoreParts(view.voteAverage, scale, locale);
  const mine = scoreParts(nights?.rating?.average, scale, locale);
  const community = letterboxd
    ? scoreParts(letterboxd.average * LETTERBOXD_TO_RATING, scale, locale)
    : null;
  if (!tmdb && view.detailsPending) return <Skeleton className={styles.scoresPending} />;
  if (!tmdb && !community && !mine && !personal) return null;
  const votes = view.voteCount
    ? pluralizeCount(view.voteCount, 'moviePage.votesOne', 'moviePage.votesMany', t, {
        count: countLabel(view.voteCount, locale),
      })
    : null;
  const ratings = nights?.rating
    ? pluralizeCount(nights.rating.count, 'moviePage.ratingsOne', 'moviePage.ratingsMany', t)
    : null;
  return (
    <dl className={styles.scores} aria-label={t('moviePage.scoresAria')}>
      {tmdb ? <Score value={tmdb} label={t('moviePage.scoreTmdb')} detail={votes} /> : null}
      {community && letterboxd ? (
        <Score
          value={community}
          label={t('moviePage.scoreLetterboxd')}
          detail={pluralizeCount(
            letterboxd.count,
            'moviePage.ratingsOne',
            'moviePage.ratingsMany',
            t,
            {
              count: countLabel(letterboxd.count, locale),
            }
          )}
          link={{ href: letterboxd.url, ariaLabel: t('moviePage.scoreLetterboxdAria') }}
        />
      ) : null}
      {mine ? (
        <Score value={mine} label={t('moviePage.scoreNights')} detail={ratings} highlight />
      ) : null}
      {personal ? (
        <div className={styles.personalScore}>
          <dt className={styles.scoreLabel}>{personal.label}</dt>
          <dd className={styles.personalValue}>{personal.content}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function BundleChip({ bundle, t }: Readonly<{ bundle: StreamingBundle; t: Translate }>) {
  const names = { host: bundle.hostName, included: bundle.includedName };
  return (
    <Chip
      href={bundle.url}
      external
      ariaLabel={t('moviePage.bundleAria', names)}
      leading={
        isSafeTmdbLogoUrl(bundle.hostLogoPath) ? (
          <img src={tmdbLogoSrcForUi(bundle.hostLogoPath)} alt="" className={styles.bundleLogo} />
        ) : null
      }
    >
      {t('moviePage.bundle', names)}
    </Chip>
  );
}

function Streaming({
  view,
  links,
  t,
}: Readonly<{ view: MovieHeroView; links: StreamingLinks | undefined; t: Translate }>) {
  if (view.detailsPending && view.providers.length === 0) {
    return <Skeleton className={styles.streamingPending} />;
  }
  const href = safeTmdbWatchUrl(view.watchPageUrl);
  const flatrate = view.providers.filter((p) => p.type === 'flatrate');
  const bundles = visibleBundles(links, flatrate);
  const hasOtherOffers = hasStoreOffers(view.providers, links, href);
  return (
    <div className={styles.streaming}>
      {flatrate.length > 0 || bundles.length > 0 ? (
        <>
          <span className={styles.streamingLabel}>{t('moviePage.streamingOn')}</span>
          <WatchProviderChips
            providers={flatrate}
            watchPageUrl={view.watchPageUrl}
            showTypeIcon={false}
            directHref={(provider) => flatrateHref(links, provider)}
          />
          {bundles.map((bundle) => (
            <BundleChip key={bundle.includedProviderId} bundle={bundle} t={t} />
          ))}
        </>
      ) : (
        <span className={styles.notStreaming}>
          <Tv aria-hidden size={ICON_SIZE.sm} />
          {t('moviePage.notStreaming')}
        </span>
      )}
      {hasOtherOffers ? (
        <StoreOffersMenu providers={view.providers} links={links} watchPageHref={href} />
      ) : null}
    </div>
  );
}

function Genres({ view }: Readonly<{ view: MovieHeroView }>) {
  if (view.genres.length > 0)
    return <span className={styles.genres}>{view.genres.join(', ')}</span>;
  return view.detailsPending ? <Skeleton variant="text" className={styles.genresPending} /> : null;
}

function HeroTitle({ view, t }: Readonly<{ view: MovieHeroView; t: Translate }>) {
  if (view.title || !view.detailsPending) {
    return <h1 className={styles.title}>{view.title}</h1>;
  }
  return (
    <h1 className={styles.title}>
      <span className="visually-hidden">
        {t(view.isTv ? 'moviePage.loadingShow' : 'moviePage.loading')}
      </span>
      <Skeleton variant="text" width="60%" />
    </h1>
  );
}

function PosterImage({ view }: Readonly<{ view: MovieHeroView }>) {
  if (!view.posterSrc) {
    return (
      <div className={clsx(styles.poster, styles.posterPlaceholder)} aria-hidden>
        <Film size={ICON_SIZE['3xl']} />
      </div>
    );
  }
  return (
    <img
      src={view.posterSrc}
      srcSet={view.posterSrcSet}
      sizes={HERO_POSTER_SIZES}
      alt=""
      className={styles.poster}
      fetchPriority="high"
      data-hero-poster
    />
  );
}

function Poster({ view, action }: Readonly<{ view: MovieHeroView; action: ReactNode }>) {
  return (
    <div className={styles.posterFrame}>
      <PosterImage view={view} />
      {action ? <div className={styles.posterAction}>{action}</div> : null}
    </div>
  );
}

function Badges({ children }: Readonly<{ children: ReactNode[] }>) {
  return <div className={styles.badges}>{children}</div>;
}

export default function MovieHero({
  view,
  nights,
  letterboxd,
  scale,
  personalScore,
  friendsWatched,
  topLink,
  actions,
  posterAction,
  triggerWarnings,
  streamingLinks,
  rankMention,
}: Readonly<MovieHeroProps>) {
  const { t, locale } = useTranslation();
  const [backdropLoaded, setBackdropLoaded] = useState(false);
  return (
    <header className={styles.hero}>
      {view.backdropSrc ? (
        <div className={styles.backdrop} aria-hidden>
          <img
            src={view.backdropSrc}
            srcSet={view.backdropSrcSet}
            sizes="100vw"
            alt=""
            decoding="async"
            className={clsx(styles.backdropImg, backdropLoaded && styles.backdropImgLoaded)}
            onLoad={() => setBackdropLoaded(true)}
          />
        </div>
      ) : null}
      <div className={styles.inner}>
        {topLink ? <div className={styles.topLink}>{topLink}</div> : null}
        <div className={styles.grid}>
          <Poster view={view} action={posterAction} />
          <div className={styles.heading}>
            <HeroTitle view={view} t={t} />
            <p className={styles.facts}>
              {view.facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
              {view.audience && !view.contentWarnings.includes('adult') ? (
                <span className={styles.audience}>{audienceShort(view.audience, t)}</span>
              ) : null}
              <Genres view={view} />
            </p>
          </div>
          <div className={styles.details}>
            <Scores
              view={view}
              nights={nights}
              letterboxd={letterboxd}
              scale={scale}
              personal={personalScore}
              locale={locale}
              t={t}
            />
            {friendsWatched}
            <Streaming view={view} links={streamingLinks} t={t} />
            <div className={styles.actions}>{actions}</div>
            <Badges>
              {rankMention}
              <ContentWarningChips warnings={view.contentWarnings} size="sm" />
              {triggerWarnings}
            </Badges>
          </div>
        </div>
      </div>
    </header>
  );
}
