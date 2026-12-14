import { useId, useState, type ReactNode, type RefObject, type SubmitEvent } from 'react';
import clsx from 'clsx';
import { ArrowLeft, Dices, Film, Plus } from 'lucide-react';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useMovieDetails } from '@/features/movies/hooks/useMovieDetails';
import type { MovieSearchItemAside } from '@/features/movies/components/addMovieFormTypes';
import { MovieDetailsContent } from '@/features/events/components/MovieDetailsPanel';
import MovieFacts from '@/features/movies/components/MovieFacts';
import StreamingStatus from '@/features/movies/components/StreamingStatus';
import { useTranslation, type Translate } from '@/shared/i18n';
import { getErrorMessage } from '@/shared/api/apiError';
import { posterImageSrc, tmdbPosterSrcForListDisplay } from '@/shared/utils/posterUrl';
import { safeTmdbWatchUrl } from '@/shared/utils/isSafeTmdbWatchPageUrl';
import { exceedsAgeLimit } from '@/features/movies/utils/contentWarnings';
import { ageRatingLabel } from '@/features/events/lib/ageLimits';
import Button from '@/shared/components/Button';
import Field from '@/shared/components/Field';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './ProposeMovieDialog.module.css';
import { DrawnChip, DrawnSelection } from './ProposeMovieFooter';

const PITCH_MAX_LENGTH = 140;

function aboveAgeLimitNoteOf(
  ageRating: number | null,
  maxAgeRating: number | null,
  t: Translate
): string | null {
  if (ageRating === null || !exceedsAgeLimit({ ageRating }, { maxAgeRating })) return null;
  return t('events.propose.aboveAgeLimit', { rating: ageRatingLabel(ageRating, t) });
}

type PreviewProps = {
  item: MovieSearchItem;
  aside: MovieSearchItemAside | undefined;
  canPropose: boolean;
  maxAgeRating: number | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  drawn: { among: number; selection: string | null } | null;
  onDrawAnother?: () => void;
  onBack: () => void;
  onPropose: (pitchNote: string | undefined) => Promise<void>;
};

export function MoviePreview({
  item,
  aside,
  canPropose,
  maxAgeRating,
  headingRef,
  drawn,
  onDrawAnother,
  onBack,
  onPropose,
}: Readonly<PreviewProps>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const panelId = useId();
  const [pitch, setPitch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const details = useMovieDetails(item.id, true, item.mediaType);
  const rawPoster = posterImageSrc(item.posterPath);
  const poster = rawPoster ? tmdbPosterSrcForListDisplay(rawPoster) : undefined;
  const offers = item.watchProviders == null ? details.data : item;
  const genres = details.data?.genres.join(', ');

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onPropose(pitch.trim() || undefined);
    } catch (err) {
      setError(getErrorMessage(err, t('events.propose.addError')));
    } finally {
      setBusy(false);
    }
  };

  const aboveAgeLimitNote = aboveAgeLimitNoteOf(details.data?.ageRating ?? null, maxAgeRating, t);

  let outcome: ReactNode;
  if (aboveAgeLimitNote) {
    outcome = <p className={styles.aboveAgeLimit}>{aboveAgeLimitNote}</p>;
  } else if (aside?.action) {
    outcome = (
      <div className={styles.previewOutcome}>
        {aside.status}
        {aside.action}
      </div>
    );
  } else {
    outcome = (
      <form className={styles.pitchForm} onSubmit={submit}>
        {aside?.status}
        <Field
          label={
            <>
              {t('events.propose.pitchLabel')}{' '}
              <span className={styles.pitchOptional}>{t('events.propose.pitchOptional')}</span>
            </>
          }
          className={styles.pitchField}
        >
          {({ id, describedBy }) => (
            <textarea
              id={id}
              className={clsx('input', styles.pitchInput)}
              maxLength={PITCH_MAX_LENGTH}
              rows={3}
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              placeholder={t('events.propose.pitchPlaceholder')}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        <div className={styles.previewActions}>
          {onDrawAnother ? (
            <Button type="button" variant="secondary" onClick={onDrawAnother}>
              <Dices size={ICON_SIZE.md} aria-hidden />
              {t('events.propose.drawAnother')}
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !canPropose}
            className={styles.previewAdd}
          >
            <Plus size={ICON_SIZE.md} aria-hidden />
            {t('events.propose.previewAdd')}
          </Button>
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <div className={styles.preview}>
      <button type="button" className={styles.back} onClick={onBack}>
        <ArrowLeft size={ICON_SIZE.md} aria-hidden />
        {t('events.propose.back')}
      </button>
      <div className={styles.previewTop}>
        <div className={styles.previewPoster}>
          {poster ? (
            <img src={poster} alt="" decoding="async" />
          ) : (
            <div className={styles.previewPosterEmpty} aria-hidden>
              <Film size={ICON_SIZE['2xl']} />
            </div>
          )}
        </div>
        <div className={styles.previewInfo}>
          {drawn ? <DrawnChip among={drawn.among} /> : null}
          <h3 ref={headingRef} tabIndex={-1} className={styles.previewTitle}>
            {item.title}
          </h3>
          <MovieFacts movie={item} scale={user?.ratingScale} className={styles.facts} />
          {genres ? <p className={styles.genres}>{genres}</p> : null}
          <DrawnSelection selection={drawn?.selection ?? null} />
        </div>
      </div>
      {offers?.watchProviders ? (
        <section className={styles.where} aria-label={t('events.propose.streamingTitle')}>
          {offers.watchProviders.some((p) => p.type === 'flatrate') ? (
            <StreamingStatus
              providers={offers.watchProviders}
              watchPageUrl={safeTmdbWatchUrl(offers.tmdbWatchPageUrl)}
              maxVisible={6}
            />
          ) : (
            <p className={styles.notStreaming}>{t('events.propose.notStreaming')}</p>
          )}
        </section>
      ) : null}
      {outcome}
      <MovieDetailsContent
        query={{ data: details.data, isLoading: details.isLoading, isError: details.isError }}
        mediaType={item.mediaType}
        panelId={panelId}
      />
    </div>
  );
}
