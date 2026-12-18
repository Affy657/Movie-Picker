import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  GROUP_QUERY_PARAM,
  PROPOSED_MEDIA_TYPE_QUERY_PARAM,
  PROPOSED_MOVIE_QUERY_PARAM,
  ROUTES,
} from '@/app/routes';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  useDismissCreateEvent,
  useOpenCreateEvent,
} from '@/features/events/components/create-event/createEventDialogContext';
import type { CreateEventProposedTitle } from '@/features/events/components/create-event/createEventDialogState';
import MyEventsPage from './MyEventsPage';

type ReuseState = { reuseEventSlug?: string; reuseEventTitle?: string } | null;

function proposedTitleFrom(search: URLSearchParams): CreateEventProposedTitle | null {
  const tmdbId = Number(search.get(PROPOSED_MOVIE_QUERY_PARAM));
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;
  const mediaType = search.get(PROPOSED_MEDIA_TYPE_QUERY_PARAM) === 'tv' ? 'tv' : 'movie';
  return { tmdbId, mediaType };
}

export default function CreateEvent() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const signedIn = !!useAuth().user;
  const openCreateEvent = useOpenCreateEvent();
  const dismissCreateEvent = useDismissCreateEvent();
  const reuseState = location.state as ReuseState;
  const reuseSlug = reuseState?.reuseEventSlug;
  const reuseTitle = reuseState?.reuseEventTitle ?? '';
  const [search] = useSearchParams();
  const opened = useRef(false);

  useEffect(() => {
    if (!signedIn || opened.current) return;
    opened.current = true;
    openCreateEvent({
      reuse: reuseSlug ? { slug: reuseSlug, title: reuseTitle } : null,
      groupId: search.get(GROUP_QUERY_PARAM),
      proposedTitle: proposedTitleFrom(search),
      onClosed: () => navigate(ROUTES.myEvents, { replace: true }),
    });
  }, [signedIn, openCreateEvent, navigate, reuseSlug, reuseTitle, search]);

  useEffect(
    () => () => {
      opened.current = false;
      dismissCreateEvent();
    },
    [dismissCreateEvent]
  );

  useNoindexPage(pageTitle(t('nav.createEvent')), ROUTES.createEvent);

  return <MyEventsPage />;
}
