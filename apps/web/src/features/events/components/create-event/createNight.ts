import { createEvent as createEventApi, patchEventConfig } from '@/features/events/api/eventsApi';
import type { draftToConfigPatch } from '@/features/events/lib/eventTemplateDraft';
import { addProposalToEvent } from '@/features/events/hooks/useProposeMovieToEvent';
import { setStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import type { TitleSummary } from '@/shared/types/movie';
import { ROUTES } from '@/app/routes';
import type { CreatedNight, CreatedNightGroup } from './CreateEventInvitation';

export type NightToCreate = {
  title: string;
  date: string;
  time: string;
  clientRequestId: string;
  groupId: string | null;
  keptPollId: string | null;
  configPatch: ReturnType<typeof draftToConfigPatch>;
  titleToPropose: TitleSummary | null;
  group: CreatedNightGroup | null;
};

async function proposeOnCreatedNight(
  slug: string,
  participantId: string | undefined,
  title: TitleSummary | null
): Promise<string | null> {
  if (!title) return null;
  try {
    if (!participantId) throw new Error('missing creator participant');
    await addProposalToEvent(slug, title, participantId);
    return null;
  } catch {
    return title.title;
  }
}

export async function createNight(
  night: NightToCreate,
  onEventCreated: () => void
): Promise<CreatedNight> {
  const res = await createEventApi({
    title: night.title,
    date: night.date,
    time: night.time,
    clientRequestId: night.clientRequestId,
    groupId: night.groupId,
    ...(night.keptPollId ? { availabilityPollId: night.keptPollId } : {}),
  });
  onEventCreated();
  if (res.creatorParticipant) {
    setStoredParticipant(res.slug, res.creatorParticipant.id, res.creatorParticipant.pseudo);
  }
  let configNotSaved = false;
  try {
    await patchEventConfig(res.slug, night.configPatch);
  } catch {
    configNotSaved = true;
  }
  const titleNotProposed = await proposeOnCreatedNight(
    res.slug,
    res.creatorParticipant?.id,
    night.titleToPropose
  );
  return {
    slug: res.slug,
    title: night.title,
    date: night.date,
    time: night.time,
    url: `${globalThis.location.origin}${ROUTES.eventDetail(res.slug)}`,
    configNotSaved,
    titleNotProposed,
    group: night.group,
  };
}
