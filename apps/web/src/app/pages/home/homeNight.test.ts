import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyEventSummary } from '@/features/events/types';
import { buildMyEventSummary, buildMyEventWinner } from '@/test-utils/myEventSummary';
import { t } from '@/shared/i18n';
import {
  homeNightStage,
  homeNightWhen,
  pickActiveHomeNight,
  pickFinishedHomeNight,
} from './homeNight';

function night(overrides: Partial<MyEventSummary>): MyEventSummary {
  return buildMyEventSummary({
    id: overrides.slug ?? 'e',
    slug: 'e',
    date: '2026-12-20',
    time: '20:30',
    lifecycle: 'upcoming',
    ...overrides,
  });
}

const winner = buildMyEventWinner({ title: 'Dune', tmdbId: 438631, year: '2021' });

describe('pickActiveHomeNight', () => {
  it('returns null without any night', () => {
    expect(pickActiveHomeNight([])).toBeNull();
  });

  it('picks the nearest upcoming night, whatever the list order, and a same-day tie on the time', () => {
    const later = night({ slug: 'later', date: '2026-12-28' });
    const late = night({ slug: 'late', date: '2026-12-21', time: '22:00' });
    const early = night({ slug: 'early', date: '2026-12-21', time: '18:00' });

    expect(pickActiveHomeNight([later, late, early])?.slug).toBe('early');
  });

  it('prefers a night in progress, then a pending night the viewer hosts, then the next one', () => {
    const upcoming = night({ slug: 'upcoming', date: '2026-12-18' });
    const hostedPending = night({ slug: 'pending', lifecycle: 'pending', isCreator: true });
    const live = night({ slug: 'live', lifecycle: 'live' });

    expect(pickActiveHomeNight([upcoming, hostedPending, live])?.slug).toBe('live');
    expect(pickActiveHomeNight([upcoming, hostedPending])?.slug).toBe('pending');
  });

  it('leaves a pending night to its host', () => {
    const joinedPending = night({ slug: 'pending', lifecycle: 'pending', isCreator: false });

    expect(pickActiveHomeNight([joinedPending])).toBeNull();
  });
});

describe('pickFinishedHomeNight', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 17, 18, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('picks the latest night of the last seven days whose film is still to rate', () => {
    const rated = night({ slug: 'rated', lifecycle: 'finished', date: '2026-12-16' });
    const toRate = night({
      slug: 'to-rate',
      lifecycle: 'finished',
      date: '2026-12-12',
      hasWinnerToRate: true,
    });
    const older = night({
      slug: 'older',
      lifecycle: 'finished',
      date: '2026-12-11',
      hasWinnerToRate: true,
    });

    expect(pickFinishedHomeNight([rated, toRate, older])?.slug).toBe('to-rate');
  });

  it('lets a film to rate go after a week', () => {
    const stale = night({
      slug: 'stale',
      lifecycle: 'finished',
      date: '2026-12-09',
      hasWinnerToRate: true,
    });

    expect(pickFinishedHomeNight([stale])).toBeNull();
  });
});

describe('homeNightStage', () => {
  it('asks for a first film while nobody proposed one', () => {
    expect(homeNightStage(night({ movieCount: 0 }))).toBe('propose');
    expect(homeNightStage(night({ movieCount: 0, lifecycle: 'live' }))).toBe('propose');
  });

  it('asks for a vote until the viewer voted, then opens the night', () => {
    expect(homeNightStage(night({ movieCount: 3, hasVoted: false }))).toBe('vote');
    expect(homeNightStage(night({ movieCount: 3, hasVoted: true }))).toBe('open');
  });

  it('lets the host spin the wheel of a night in progress, and a guest vote', () => {
    const live = { movieCount: 3, lifecycle: 'live' as const };

    expect(homeNightStage(night({ ...live, isCreator: true }))).toBe('spin');
    expect(homeNightStage(night({ ...live, hasVoted: false }))).toBe('vote');
    expect(homeNightStage(night({ ...live, hasVoted: true }))).toBe('open');
  });

  it('shows the chosen film of a night to come or in progress', () => {
    expect(homeNightStage(night({ movieCount: 3, winnerMovies: [winner] }))).toBe('winner');
    expect(
      homeNightStage(night({ movieCount: 3, lifecycle: 'live', winnerMovies: [winner] }))
    ).toBe('winner');
  });

  it('keeps a pending night and a finished night to rate apart', () => {
    expect(homeNightStage(night({ lifecycle: 'pending', isCreator: true, movieCount: 2 }))).toBe(
      'pending'
    );
    expect(
      homeNightStage(
        night({ lifecycle: 'finished', hasWinnerToRate: true, winnerMovies: [winner] })
      )
    ).toBe('rate');
  });
});

describe('homeNightWhen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 17, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const when = (overrides: Partial<MyEventSummary>) =>
    homeNightWhen(night(overrides), 'fr', (key, params) => t(key, params, 'fr'));

  it('says Ce soir for an evening today, Aujourd’hui for a day screening', () => {
    expect(when({ date: '2026-12-17', time: '21:00' })).toBe('Ce soir, 21h');
    expect(when({ date: '2026-12-17', time: '14:30' })).toBe('Aujourd’hui, 14h30');
  });

  it('says Demain and Hier around today, and the short date further away', () => {
    expect(when({ date: '2026-12-18', time: '21:00' })).toBe('Demain, 21h');
    expect(when({ date: '2026-12-16', time: '21:00', lifecycle: 'pending' })).toBe('Hier, 21h');
    expect(when({ date: '2026-12-19', time: '21:00' })).toBe('Sam. 19 déc., 21h');
  });

  it('drops the time once the night is over', () => {
    expect(when({ date: '2026-12-16', lifecycle: 'finished' })).toBe('Hier');
    expect(when({ date: '2026-12-12', lifecycle: 'finished' })).toBe('Sam. 12 déc.');
  });
});
