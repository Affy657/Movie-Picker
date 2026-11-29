import { describe, expect, it } from 'vitest';
import type { GroupPoll, GroupPollChoice, GroupPollSlot } from '@/features/groups/api/groupsApi';
import {
  answerOf,
  bestSlotIds,
  peopleWho,
  respondentIds,
  slotTally,
} from '@/features/groups/utils/groupPoll';

function slot(
  id: string,
  answers: Record<string, GroupPollChoice>,
  hasStarted = false
): GroupPollSlot {
  return {
    id,
    date: '2030-12-05',
    time: '20:30',
    note: null,
    hasStarted,
    answers: Object.entries(answers).map(([userId, choice]) => ({ userId, choice })),
  };
}

function poll(...slots: GroupPollSlot[]): GroupPoll {
  return {
    id: 'p1',
    authorId: 'u2',
    title: null,
    canDecide: false,
    createdAt: '2030-12-01T10:00:00Z',
    closesAt: '2030-12-06T17:00:00Z',
    slots,
  };
}

describe('the answers to a slot', () => {
  it('counts each answer, finds the viewer’s own and who gave each', () => {
    const counted = slot('s1', {
      u1: 'available',
      u2: 'available',
      u3: 'maybe',
      u4: 'unavailable',
    });

    expect(slotTally(counted)).toEqual({ available: 2, maybe: 1, unavailable: 1 });
    expect(answerOf(counted, 'u3')).toBe('maybe');
    expect(answerOf(counted, 'u9')).toBeNull();
    expect(peopleWho(counted, 'available')).toEqual(['u1', 'u2']);
  });

  it('knows everyone who answered at least one slot', () => {
    expect(
      respondentIds(poll(slot('s1', { u1: 'maybe' }), slot('s2', { u2: 'available' })))
    ).toEqual(new Set(['u1', 'u2']));
  });
});

describe('the slot that gathers the most people', () => {
  it('is the one with the most free people, the maybes breaking a tie', () => {
    const asked = poll(
      slot('s1', { u1: 'available', u2: 'maybe' }),
      slot('s2', { u1: 'available', u2: 'available' }),
      slot('s3', { u1: 'available', u2: 'available', u3: 'unavailable' })
    );

    expect(bestSlotIds(asked)).toEqual(new Set(['s2', 's3']));
  });

  it('leaves out the slots that started, and is none while nobody is free', () => {
    expect(bestSlotIds(poll(slot('s1', { u1: 'available' }, true), slot('s2', {})))).toEqual(
      new Set()
    );
    expect(bestSlotIds(poll(slot('s1', { u1: 'unavailable' })))).toEqual(new Set());
    expect(bestSlotIds(poll(slot('s1', { u1: 'maybe' }), slot('s2', {})))).toEqual(new Set(['s1']));
  });
});
