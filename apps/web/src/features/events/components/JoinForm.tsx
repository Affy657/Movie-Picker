import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import clsx from 'clsx';
import { UserPlus, Users } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import type { JoinPromptCta } from '@/shared/analytics/usageCounts';
import { useTranslation } from '@/shared/i18n';
import { ROUTES, withReturnTo } from '@/app/routes';
import { JOIN_PROMPT_ANCHOR_ID, useJoinPromptCount } from '@/features/events/joinPrompt';
import { useAnnounceJoined } from '@/features/events/joinedAnnouncement';
import { useJoinEvent } from '@/features/events/hooks/useJoinEvent';
import type { EventData } from '@/features/events/types';
import styles from './JoinForm.module.css';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Field from '@/shared/components/Field';
import { Link } from 'react-router';
import { isStandaloneRuntime } from '@/shared/hooks/usePwaInstall';
import { isKnownInAppBrowser } from '@/shared/utils/inAppBrowser';
import { lastGuestName } from '@/shared/utils/guestReturnLink';
import { guestNamesake, pseudoOnJoining } from '@/features/events/lib/guestName';
import InAppJoinChoice, { useSystemBrowserName } from './InAppJoinChoice';
import { ICON_SIZE } from '@/shared/components/iconSize';

interface JoinFormProps {
  slug: string;
  event: Pick<EventData, 'title' | 'participants'>;
  onJoined: (participantId: string, pseudo: string) => void;

  isFull?: boolean;

  maxParticipants?: number | null;
}

function useInvitationLine(event: JoinFormProps['event']): string {
  const { t } = useTranslation();
  const hostName = event.participants?.find((participant) => participant.isCreator)?.pseudo;
  return hostName
    ? t('events.join.invitedBy', { name: hostName, title: event.title })
    : t('events.join.invited', { title: event.title });
}

function placeIsLostOnClose(): boolean {
  return !isStandaloneRuntime() && isKnownInAppBrowser(navigator.userAgent);
}

function joinButtonLabel(
  t: ReturnType<typeof useTranslation>['t'],
  loading: boolean,
  namesake: string | null,
  pseudo: string
): string {
  if (loading) return t('events.join.submitting');
  return namesake ? t('events.join.submitAs', { name: pseudo }) : t('events.join.submit');
}

type JoinEntryProps = {
  slug: string;
  invitation: string;
  participants: NonNullable<EventData['participants']>;
  asksName: boolean;
  showIntro: boolean;
  votePrompt: ReactNode;
  onJoined: JoinFormProps['onJoined'];
  nameRef: RefObject<HTMLInputElement | null>;
  onSignIn: () => void;
};

function JoinEntry({
  slug,
  invitation,
  participants,
  asksName,
  showIntro,
  votePrompt,
  onJoined,
  nameRef,
  onSignIn,
}: Readonly<JoinEntryProps>) {
  const { t } = useTranslation();
  const { guest } = useAuth();
  const join = useJoinEvent(slug);
  const announceJoined = useAnnounceJoined();
  const [typedName, setTypedName] = useState<string | null>(null);
  const name = typedName ?? guest?.displayName ?? lastGuestName();
  const namesake = asksName ? guestNamesake(participants, name) : null;

  const joinAction = useCallback(async () => {
    const joined = await join(asksName ? name : undefined);
    onJoined(joined.participantId, joined.pseudo);
    if (joined.isNew) announceJoined();
  }, [join, asksName, name, onJoined, announceJoined]);

  const {
    run: submit,
    loading,
    error,
  } = useAsyncAction(joinAction, t('events.join.fallbackError'));

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (asksName && !name.trim()) {
      nameRef.current?.focus();
      return;
    }
    void submit();
  };

  return (
    <>
      <p className={styles.invitation}>{invitation}</p>
      {showIntro ? <p className={styles.intro}>{t('events.join.intro')}</p> : null}
      {votePrompt}
      <form
        onSubmit={handleSubmit}
        className={clsx('form', styles.entry)}
        aria-describedby={error ? 'join-error' : undefined}
      >
        {error && (
          <p id="join-error" className="error" role="alert">
            {error}
          </p>
        )}
        {asksName ? (
          <Field
            label={t('events.join.nameLabel')}
            hint={namesake ? t('events.join.namesake', { name: namesake }) : undefined}
          >
            {({ id, describedBy }) => (
              <input
                ref={nameRef}
                id={id}
                className="input"
                value={name}
                onChange={(e) => setTypedName(e.target.value)}
                aria-describedby={describedBy}
                autoComplete="given-name"
                autoCapitalize="words"
                enterKeyHint="go"
              />
            )}
          </Field>
        ) : null}
        <Button type="submit" variant="primary" className={styles.submit} loading={loading}>
          {joinButtonLabel(t, loading, namesake, pseudoOnJoining(participants, name))}
        </Button>
      </form>
      {asksName ? (
        <p className={styles.accountLine}>
          <span>{t('events.join.haveAccount')}</span>{' '}
          <Link
            to={withReturnTo(ROUTES.login, ROUTES.eventDetailJoin(slug))}
            className={styles.accountLink}
            onClick={onSignIn}
          >
            {t('events.join.signIn')}
          </Link>
        </p>
      ) : null}
    </>
  );
}

function cardTitle(
  t: ReturnType<typeof useTranslation>['t'],
  isFull: boolean,
  offerSystemBrowser: boolean,
  browser: string
): string {
  if (isFull) return t('events.join.fullTitle');
  if (offerSystemBrowser) return t('events.join.inApp.title', { browser });
  return t('events.join.title');
}

export default function JoinForm({
  slug,
  event,
  onJoined,
  isFull = false,
  maxParticipants,
}: Readonly<JoinFormProps>) {
  const { t } = useTranslation();
  const { user, guest, isLoading: authLoading } = useAuth();
  const { track } = useAnalytics();
  const promptCount = useJoinPromptCount();
  const titleId = useId();
  const invitation = useInvitationLine(event);
  const browser = useSystemBrowserName();
  const nameRef = useRef<HTMLInputElement>(null);
  const [stayHere, setStayHere] = useState(false);
  const signedOut = !user && !guest;
  const offerSystemBrowser = signedOut && !stayHere && !isFull && placeIsLostOnClose();

  useEffect(() => {
    if (stayHere) nameRef.current?.focus();
  }, [stayHere]);

  const fullMessage =
    typeof maxParticipants === 'number' && maxParticipants > 0
      ? t('events.join.fullWithCap', { max: maxParticipants })
      : t('events.join.full');

  const trackPromptClick = (cta: JoinPromptCta) =>
    track('join_prompt_clicked', { cta }, { oncePerTab: `join_prompt_clicked:${slug}:${cta}` });

  let body: ReactNode;
  if (isFull) {
    body = <p className={styles.intro}>{fullMessage}</p>;
  } else if (authLoading) {
    body = <p className={styles.invitation}>{invitation}</p>;
  } else if (offerSystemBrowser) {
    body = (
      <InAppJoinChoice
        invitation={invitation}
        pageUrl={`${window.location.origin}${ROUTES.eventDetail(slug)}`}
        onStayHere={() => setStayHere(true)}
      />
    );
  } else {
    body = (
      <JoinEntry
        slug={slug}
        invitation={invitation}
        participants={event.participants ?? []}
        asksName={!user}
        showIntro={!!user}
        votePrompt={
          <output className={styles.votePrompt}>
            {promptCount > 0 ? <span key={promptCount}>{t('events.join.votePrompt')}</span> : null}
          </output>
        }
        onJoined={onJoined}
        nameRef={nameRef}
        onSignIn={() => trackPromptClick('login')}
      />
    );
  }

  return (
    <Card
      as="section"
      id={JOIN_PROMPT_ANCHOR_ID}
      aria-labelledby={titleId}
      padding="lg"
      elevation="sm"
      className={clsx(styles.root, promptCount > 0 && styles.prompted)}
    >
      {promptCount > 0 ? <span key={promptCount} className={styles.pulse} aria-hidden /> : null}
      <h2 className={styles.title} id={titleId}>
        {isFull ? (
          <Users size={ICON_SIZE.lg} aria-hidden className={styles.titleIcon} />
        ) : (
          <UserPlus size={ICON_SIZE.lg} aria-hidden className={styles.titleIcon} />
        )}
        <span className={styles.titleLabel}>
          {cardTitle(t, isFull, offerSystemBrowser, browser)}
        </span>
      </h2>
      {body}
    </Card>
  );
}
