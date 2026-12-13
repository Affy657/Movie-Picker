import { describe, expect, it } from 'vitest';

import {
  mapEventData,
  mapMovieData,
  mapParticipantData,
  type RawEventData,
  type RawMovieData,
  type RawParticipantData,
} from '@/shared/api/apiMapping';

describe('mapMovieData', () => {
  it('maps _id to id and keeps a string participantId', () => {
    const res = mapMovieData({
      _id: 'm1',
      participantId: 'p1',
      title: 'A',
    } as unknown as RawMovieData);

    expect(res.id).toBe('m1');
    expect(res.participantId).toBe('p1');
    expect(res.title).toBe('A');
  });
});

describe('mapParticipantData', () => {
  it('maps _id to id and keeps the rest', () => {
    const res = mapParticipantData({ _id: 'p1', pseudo: 'Bob' } as unknown as RawParticipantData);

    expect(res.id).toBe('p1');
    expect(res.pseudo).toBe('Bob');
  });
});

describe('mapEventData', () => {
  const base = { _id: 'e1', title: 'Soirée' } as unknown as RawEventData;

  it('applies defaults for absent optional fields', () => {
    const res = mapEventData(base);

    expect(res.id).toBe('e1');
    expect(res.isFinished).toBe(false);
    expect(res.myParticipant).toBeUndefined();
    expect(res.winners).toEqual([]);
    expect(res.participants).toBeUndefined();
  });

  it('maps nested participant, winner and participant list', () => {
    const res = mapEventData({
      _id: 'e1',
      isFinished: true,
      myParticipant: { _id: 'p1', pseudo: 'Bob' },
      winners: [
        {
          movieId: 'm1',
          pickMethod: 'wheel',
          pickedAt: '2030-01-01T20:00:00Z',
        },
      ],
      participants: [{ _id: 'p1', pseudo: 'Bob' }],
    } as unknown as RawEventData);

    expect(res.isFinished).toBe(true);
    expect(res.myParticipant).toEqual({ id: 'p1', pseudo: 'Bob' });
    expect(res.winners?.[0]?.movieId).toBe('m1');
    expect(res.participants).toEqual([
      {
        id: 'p1',
        pseudo: 'Bob',
        isCreator: false,
        isCoHost: false,
        isGuest: false,
        avatarId: undefined,
        handle: null,
        accentColor: null,
        avatarFrame: null,
      },
    ]);
  });

  it('keeps the colour each member picked, a guest without account having none', () => {
    const res = mapEventData({
      _id: 'e1',
      participants: [
        { _id: 'p1', pseudo: 'Léa', accentColor: 'pink' },
        { _id: 'p2', pseudo: 'Invité', accentColor: null },
      ],
    } as unknown as RawEventData);

    expect(res.participants?.map((p) => p.accentColor)).toEqual(['pink', null]);
  });

  it('keeps the frame each member chose, an older API sending none', () => {
    const res = mapEventData({
      _id: 'e1',
      participants: [
        { _id: 'p1', pseudo: 'Léa', avatarFrame: 'flame' },
        { _id: 'p2', pseudo: 'Invité' },
      ],
    } as unknown as RawEventData);

    expect(res.participants?.map((p) => p.avatarFrame)).toEqual(['flame', null]);
  });

  it('keeps who is co-host of the night', () => {
    const res = mapEventData({
      _id: 'e1',
      participants: [
        { _id: 'p1', pseudo: 'Léa', isCoHost: true },
        { _id: 'p2', pseudo: 'Tom', isCoHost: false },
      ],
    } as unknown as RawEventData);

    expect(res.participants?.map((p) => p.isCoHost)).toEqual([true, false]);
  });
});
