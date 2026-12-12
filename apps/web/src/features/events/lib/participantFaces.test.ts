import { describe, expect, it } from 'vitest';
import {
  participantFacesById,
  participantFacesByPseudo,
} from '@/features/events/lib/participantFaces';

const PARTICIPANTS = [
  { id: 'p1', pseudo: 'Léa', avatarId: 'sheriff', avatarFrame: 'flame' as const },
  { id: 'p2', pseudo: 'Hugo', avatarId: 'witch', avatarFrame: null },
  { id: 'p3', pseudo: 'Invité' },
];

describe('participantFaces', () => {
  it('gives each participant with an avatar their face and frame, by id', () => {
    expect(participantFacesById(PARTICIPANTS)).toEqual({
      p1: { avatarId: 'sheriff', frame: 'flame' },
      p2: { avatarId: 'witch', frame: null },
    });
  });

  it('gives the same faces by pseudo', () => {
    expect(participantFacesByPseudo(PARTICIPANTS)).toEqual({
      Léa: { avatarId: 'sheriff', frame: 'flame' },
      Hugo: { avatarId: 'witch', frame: null },
    });
  });

  it('gives nothing for a night without participants', () => {
    expect(participantFacesById(undefined)).toEqual({});
  });
});
