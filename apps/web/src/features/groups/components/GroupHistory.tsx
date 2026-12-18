import { useExpandableList } from '@/features/groups/hooks/useExpandableList';
import { Link } from 'react-router';
import { Film, Star } from 'lucide-react';
import AvatarStack from '@/shared/components/AvatarStack';
import LinkButton from '@/shared/components/LinkButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useLocale, useTranslation } from '@/shared/i18n';
import { formatRating } from '@/shared/utils/formatRating';
import { formatShortDate } from '@/shared/utils/formatMyEventsListDate';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { MyEventSummary } from '@/features/events/types';
import GroupSection from '@/features/groups/components/GroupSection';
import { useGroupYearReviewYears } from '@/features/groups/yearReview/useYearReview';
import YearReviewLinks from '@/features/events/components/YearReviewLinks';
import styles from './GroupHistory.module.css';

const FIRST_NIGHTS = 5;
const STACKED_FACES = 4;

function NightRatings({ night }: Readonly<{ night: MyEventSummary }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const scale = user?.ratingScale ?? 'five';
  const average =
    night.averageRating === null
      ? null
      : formatRating(night.averageRating, scale, locale, { decimals: 1 });
  let mine: string | null = null;
  if (night.hasWinnerToRate) mine = t('groups.page.toRate');
  else if (night.myRating !== null)
    mine = t('groups.page.myRating', { value: formatRating(night.myRating, scale, locale) });

  return (
    <>
      <span className={styles.average}>
        {average === null ? null : (
          <>
            <Star size={ICON_SIZE.sm} aria-hidden className={styles.star} />
            <span aria-hidden="true">{average}</span>
            <span className="visually-hidden">
              {t('groups.page.averageRating', { value: average })}
            </span>
          </>
        )}
      </span>
      <span className={night.hasWinnerToRate ? styles.toRate : styles.mine}>{mine}</span>
    </>
  );
}

function HistoryRow({ night }: Readonly<{ night: MyEventSummary }>) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const winner = night.winnerMovies[0];
  const src = posterSrcAtSize(posterImageSrc(winner?.posterPath), 'w185');
  const people = night.participantsPreview.map((person, index) => ({
    key: `${person.pseudo}-${index}`,
    avatarId: person.avatarId,
    pseudo: person.pseudo,
  }));
  return (
    <li>
      <Link to={ROUTES.eventDetail(night.slug)} className={styles.row}>
        <span className={styles.thumb}>
          {src ? (
            <img src={src} alt="" className={styles.image} loading="lazy" decoding="async" />
          ) : (
            <Film size={ICON_SIZE.md} aria-hidden />
          )}
        </span>
        <span className={styles.text}>
          <span className={winner ? styles.film : styles.noFilm}>
            {winner?.title ?? t('groups.page.historyNoWinner')}
          </span>
          <span className={styles.night}>
            {t('groups.page.historyLine', {
              date: formatShortDate(night.date, locale),
              title: night.title,
            })}
          </span>
        </span>
        <span className={styles.aside}>
          <NightRatings night={night} />
          <span className={styles.faces}>
            <AvatarStack
              people={people}
              max={STACKED_FACES}
              hidden={Math.max(0, night.participantCount - people.length)}
              size="xs"
            />
          </span>
        </span>
      </Link>
    </li>
  );
}

export default function GroupHistory({
  groupId,
  nights,
}: Readonly<{ groupId: string; nights: readonly MyEventSummary[] }>) {
  const { t } = useTranslation();
  const { listRef, expanded, expand } = useExpandableList<HTMLUListElement>();
  const yearReviewYears = useGroupYearReviewYears(groupId);
  if (nights.length === 0) return null;
  const shown = expanded ? nights : nights.slice(0, FIRST_NIGHTS);
  return (
    <GroupSection
      title={t('groups.page.history')}
      actions={
        yearReviewYears.length > 0 ? (
          <YearReviewLinks
            years={yearReviewYears}
            linkTo={(year) => ROUTES.groupYearReview(groupId, year)}
          />
        ) : undefined
      }
    >
      <ul ref={listRef} className={styles.rows}>
        {shown.map((night) => (
          <HistoryRow key={night.id} night={night} />
        ))}
      </ul>
      {shown.length < nights.length ? (
        <LinkButton size="sm" className={styles.more} onClick={() => expand(FIRST_NIGHTS)}>
          {t('groups.page.historyShowAll', { count: nights.length })}
        </LinkButton>
      ) : null}
    </GroupSection>
  );
}
