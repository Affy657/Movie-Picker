import { useEffect, type ReactNode, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { Translate } from '@/shared/i18n';
import { renderWithBold } from '@/shared/utils/renderWithBold';
import { fetchMyEventsList } from '@/features/events/api/eventsApi';
import {
  eventStartIssue,
  eventStartIssueMessage,
  isPastEventDateTime,
} from '@/features/events/lib/createEventValidation';
import type { TemplateFormFields } from '@/features/events/lib/eventTemplateDraft';
import { useMovieDetails } from '@/features/movies/hooks/useMovieDetails';
import type { MovieDetails } from '@/features/movies/api/moviesApi';
import type { MovieMediaType, TitleSummary } from '@/shared/types/movie';
import {
  readCreateEventDraft,
  startingCreateEventDraft,
  startingDraftFromPoll,
} from './createEventDraftStorage';

export type CreateEventReuse = { slug: string; title: string };

export type CreateEventFromPoll = {
  pollId: string;
  title: string | null;
  date: string;
  time: string;
};

export type CreateEventProposedTitle = { tmdbId: number; mediaType: MovieMediaType };

export function distinctNights(nights: ReadonlyArray<CreateEventReuse | null>): CreateEventReuse[] {
  const listed: CreateEventReuse[] = [];
  for (const night of nights) {
    if (night && !listed.some((other) => other.slug === night.slug)) listed.push(night);
  }
  return listed;
}

export function useCloseUnlessCreating(
  creating: boolean,
  onClose: () => void,
  insideRef: RefObject<HTMLElement | null>
): () => void {
  useEffect(() => {
    const dialog = insideRef.current?.closest('dialog');
    if (!creating || !dialog) return;
    const keepOpen = (event: Event) => event.preventDefault();
    dialog.addEventListener('cancel', keepOpen);
    return () => dialog.removeEventListener('cancel', keepOpen);
  }, [creating, insideRef]);

  return () => {
    if (!creating) {
      onClose();
      return;
    }
    const dialog = insideRef.current?.closest('dialog');
    if (dialog && !dialog.open) dialog.showModal();
  };
}

export function whenFeedback(
  date: string,
  time: string,
  typedError: string | undefined,
  t: Translate
) {
  const now = new Date();
  const issue = eventStartIssue(date, time, now);
  const issueMessage = issue ? eventStartIssueMessage(issue, t, 'create') : undefined;
  const past = !issue && isPastEventDateTime(date, time, now);
  return {
    dateError: typedError ?? issueMessage,
    pastDateHint: past ? t('events.create.pastDateHint') : undefined,
  };
}

export function useLastHostedNight(enabled: boolean): CreateEventReuse | null {
  const { data } = useQuery({
    queryKey: queryKeys.myEvents.lastHosted,
    queryFn: () => fetchMyEventsList('finished', 0),
    enabled,
  });
  const hosted = (data?.events ?? []).filter((night) => night.isCreator);
  const latest = [...hosted].sort((left, right) =>
    `${right.date}T${right.time}`.localeCompare(`${left.date}T${left.time}`)
  )[0];
  return latest ? { slug: latest.slug, title: latest.title } : null;
}

export function openingDraft(
  fromPoll: CreateEventFromPoll | null,
  reusing: boolean,
  presetGroupId: string | null
) {
  const now = Date.now();
  if (fromPoll) return startingDraftFromPoll(fromPoll, presetGroupId, now);
  return startingCreateEventDraft(readCreateEventDraft(), reusing, presetGroupId, now);
}

export function openToProposedSeries(
  fields: TemplateFormFields,
  proposedTitle: CreateEventProposedTitle | null
): TemplateFormFields {
  return proposedTitle?.mediaType === 'tv' ? { ...fields, allowSeries: true } : fields;
}

function titleSummary(details: MovieDetails): TitleSummary {
  return {
    tmdbId: details.tmdbId,
    mediaType: details.mediaType,
    title: details.title,
    year: details.releaseDate?.slice(0, 4) ?? '',
    posterPath: details.posterPath,
  };
}

export function useTitleToPropose(proposed: CreateEventProposedTitle | null): TitleSummary | null {
  const details = useMovieDetails(proposed?.tmdbId, proposed !== null, proposed?.mediaType).data;
  return details?.title ? titleSummary(details) : null;
}

export function dateNotice(
  {
    pastDateHint,
    keptPollId,
    titleToPropose,
  }: Readonly<{
    pastDateHint: string | undefined;
    keptPollId: string | null;
    titleToPropose: TitleSummary | null;
  }>,
  t: Translate
): ReactNode {
  if (pastDateHint) return pastDateHint;
  if (keptPollId) return t('events.create.fromPoll');
  if (titleToPropose)
    return renderWithBold(t('events.create.titleProposed', { title: titleToPropose.title }));
  return undefined;
}

export function pollKeptIn(
  fromPoll: CreateEventFromPoll | null,
  groupIdToSend: string | null,
  presetGroupId: string | null
): string | null {
  if (!fromPoll || groupIdToSend === null || groupIdToSend !== presetGroupId) return null;
  return fromPoll.pollId;
}
