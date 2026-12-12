import { useLocation } from 'react-router';
import { ROUTES } from '@/app/routes';
import AccountChoiceLinks from '@/shared/components/AccountChoiceLinks';
import Avatar from '@/shared/components/Avatar';
import PersonRow from '@/shared/components/PersonRow';
import { useTranslation } from '@/shared/i18n';
import type { PopcornPlayer, PopcornScores } from './popcornApi';
import styles from './PopcornGame.module.css';

const SHOWN_PLAYERS = 10;

type PopcornBoardProps = {
  signedIn: boolean;
  scores: PopcornScores | undefined;
  failed: boolean;
};

export function popcornBoardRows(players: ReadonlyArray<PopcornPlayer>): PopcornPlayer[] {
  return players
    .filter((player) => player.best > 0)
    .sort((left, right) => right.best - left.best)
    .slice(0, SHOWN_PLAYERS);
}

function GuestBoard({ title }: Readonly<{ title: string }>) {
  const location = useLocation();
  return (
    <section className={styles.board} aria-label={title}>
      <h3 className={styles.boardTitle}>{title}</h3>
      <div className={styles.guestActions}>
        <AccountChoiceLinks returnTo={`${location.pathname}${location.search}`} />
      </div>
    </section>
  );
}

export default function PopcornBoard({ signedIn, scores, failed }: Readonly<PopcornBoardProps>) {
  const { t, locale } = useTranslation();
  const title = t('popcorn.board.title');
  if (!signedIn) return <GuestBoard title={title} />;
  const rows = popcornBoardRows(scores?.players ?? []);
  const friendsPlayed = rows.some((player) => !player.isMe);
  const integer = new Intl.NumberFormat(locale);

  return (
    <section className={styles.board} aria-label={title}>
      <h3 className={styles.boardTitle}>{title}</h3>
      {failed ? <p className={styles.note}>{t('popcorn.board.error')}</p> : null}
      {rows.length > 0 ? (
        <ol className={styles.rows}>
          {rows.map((player) => (
            <PersonRow
              key={player.id}
              avatar={
                <Avatar
                  avatarId={player.avatarId}
                  pseudo={player.displayName}
                  frame={player.avatarFrame}
                  size="sm"
                />
              }
              name={player.isMe ? t('popcorn.board.me') : player.displayName}
              detail={t('popcorn.board.points', {
                score: integer.format(player.best),
              })}
              to={player.handle && !player.isMe ? ROUTES.profile(player.handle) : undefined}
            />
          ))}
        </ol>
      ) : null}
      {scores && !friendsPlayed ? <p className={styles.note}>{t('popcorn.board.empty')}</p> : null}
    </section>
  );
}
