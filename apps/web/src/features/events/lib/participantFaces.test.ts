import { describe, expect, it } from 'vitest';
import {
  participantFacesById,
  participantFacesByPseudo,
} from '@/features/events/lib/participantFaces';

const PARTICIPANTS = [
  { id: 'p1', pseudo: 'Léa', avatarId: 'sheriff', avatarFrame: 'flame' as const },
  { id: 'p2', pseudo: 'Hugo', avatarId: 'witch', avatarFrame: null },
  { id: 'p3', pseudo: 'Invité' },
  { id: 'p4', pseudo: 'Inès', avatarId: '', avatarFrame: 'clap' as const },
];

describe('participantFaces', () => {
  it('gives each participant with an avatar or a frame their face, by id', () => {
    expect(participantFacesById(PARTICIPANTS)).toEqual({
      p1: { avatarId: 'sheriff', frame: 'flame' },
      p2: { avatarId: 'witch', frame: null },
      p4: { avatarId: '', frame: 'clap' },
    });
  });

  it('gives the same faces by pseudo', () => {
    expect(participantFacesByPseudo(PARTICIPANTS)).toEqual({
      Léa: { avatarId: 'sheriff', frame: 'flame' },
      Hugo: { avatarId: 'witch', frame: null },
      Inès: { avatarId: '', frame: 'clap' },
    });
  });

  it('gives nothing for a night without participants', () => {
    expect(participantFacesById(undefined)).toEqual({});
  });
});
