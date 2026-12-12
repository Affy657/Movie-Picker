import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';
import type { EventParticipantSummary } from '@/shared/types/event';

export interface ParticipantFace {
  avatarId: string;
  frame: AvatarFrameId | null;
}

export type ParticipantFaces = Readonly<Record<string, ParticipantFace>>;

type FacedParticipant = Pick<EventParticipantSummary, 'id' | 'pseudo' | 'avatarId' | 'avatarFrame'>;

function facesKeyedBy(
  participants: readonly FacedParticipant[] | undefined,
  keyOf: (participant: FacedParticipant) => string
): ParticipantFaces {
  return Object.fromEntries(
    (participants ?? []).flatMap((participant) =>
      participant.avatarId || participant.avatarFrame
        ? [
            [
              keyOf(participant),
              { avatarId: participant.avatarId ?? '', frame: participant.avatarFrame ?? null },
            ],
          ]
        : []
    )
  );
}

export function participantFacesById(participants: readonly FacedParticipant[] | undefined) {
  return facesKeyedBy(participants, (participant) => participant.id);
}

export function participantFacesByPseudo(participants: readonly FacedParticipant[] | undefined) {
  return facesKeyedBy(participants, (participant) => participant.pseudo);
}
