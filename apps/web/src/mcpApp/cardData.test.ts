import { describe, expect, it } from 'vitest';
import {
  avatarToneOf,
  canVote,
  errorTextOf,
  initialsOf,
  nextStars,
  nightWhen,
  payloadOf,
  ratingText,
  readCard,
  runtimeText,
  scoreText,
  shownMovies,
  starsText,
  voteLimitReached,
  votesUsed,
  winnerToRate,
  AVATAR_TONES,
  MAX_SHOWN_MOVIES,
} from './cardData';
import { nightCard, nightMovie } from '@/test-utils/mcpCards';

describe('payloadOf', () => {
  it('prefers the structured content', () => {
    expect(
      payloadOf({ structuredContent: { a: 1 }, content: [{ type: 'text', text: '{"a":2}' }] })
    ).toEqual({ a: 1 });
  });

  it('falls back on the JSON text of the result', () => {
    expect(payloadOf({ content: [{ type: 'text', text: '{"a":2}' }] })).toEqual({ a: 2 });
  });

  it('gives nothing for a text that is not JSON or a result without text', () => {
    expect(payloadOf({ content: [{ type: 'text', text: 'Heat is proposed.' }] })).toBeNull();
    expect(payloadOf({ content: [{ type: 'image' }] })).toBeNull();
    expect(payloadOf('nope')).toBeNull();
  });
});

describe('errorTextOf', () => {
  it('reads the message of a tool error', () => {
    expect(
      errorTextOf({ isError: true, content: [{ type: 'text', text: 'Too many votes' }] })
    ).toBe('Too many votes');
    expect(errorTextOf({ isError: true })).toBe('error');
  });

  it('gives nothing for a result that worked', () => {
    expect(errorTextOf({ content: [] })).toBeNull();
    expect(errorTextOf(null)).toBeNull();
  });
});

describe('readCard', () => {
  it('reads a movie night and its rating scale', () => {
    const card = readCard({
      structuredContent: { ...nightCard({ ratingScale: 'ten' }), kind: undefined },
    });

    expect(card?.kind).toBe('night');
    expect(card?.ratingScale).toBe('ten');
  });

  it('reads search results and falls back on the five star scale', () => {
    const card = readCard({
      structuredContent: { items: [], proposeIn: null, ratingScale: 'other' },
    });

    expect(card).toEqual({ kind: 'search', items: [], proposeIn: null, ratingScale: 'five' });
  });

  it('ignores any other result', () => {
    expect(readCard({ structuredContent: { message: 'Vote removed.' } })).toBeNull();
    expect(readCard({ structuredContent: [] })).toBeNull();
  });
});

describe('formatting', () => {
  it('writes the rating on the scale of the user, and nothing without a rating', () => {
    expect(ratingText(8.4, 'five', 'fr')).toBe('4,2');
    expect(ratingText(8.4, 'ten', 'en')).toBe('8.4');
    expect(ratingText(0, 'five', 'fr')).toBeNull();
    expect(ratingText(null, 'five', 'fr')).toBeNull();
  });

  it('writes the runtime like the app', () => {
    expect(runtimeText(106)).toBe('1h46');
    expect(runtimeText(null)).toBeNull();
  });

  it('writes stars, scores and the date of the night', () => {
    expect(starsText(3.5, 'fr')).toBe('3,5');
    expect(scoreText(4)).toBe('+4');
    expect(scoreText(-1)).toBe('-1');
    expect(scoreText(0)).toBe('0');
    expect(nightWhen('2026-12-26', '21:00', 'fr')).toBe('Samedi 26 décembre, 21\u00a0h');
    expect(nightWhen('2026-12-26', '20:30', 'fr')).toBe('Samedi 26 décembre, 20\u00a0h\u00a030');
    expect(nightWhen('2026-12-26', '20:30', 'en')).toBe('Saturday 26 December, 20:30');
    expect(nightWhen('2026-12-26', '', 'en')).toBe('Saturday 26 December');
    expect(nightWhen('someday', 'soon', 'fr')).toBe('Someday, soon');
  });

  it('gives initials and a steady tone to each face', () => {
    expect(initialsOf(' léa')).toBe('L');
    expect(initialsOf('')).toBe('?');
    expect(avatarToneOf('Léa')).toBe(avatarToneOf('Léa'));
    expect(avatarToneOf('Antoine')).toBeLessThan(AVATAR_TONES);
  });
});

describe('the movies of a night', () => {
  it('shows the winner first, then the best scores, within the cap', () => {
    const movies = Array.from({ length: 10 }, (_, index) =>
      nightMovie({ movieId: `m${index}`, score: index % 3, winner: index === 9 })
    );

    const shown = shownMovies(nightCard({ movies }));

    expect(shown).toHaveLength(MAX_SHOWN_MOVIES);
    expect(shown[0]?.movieId).toBe('m9');
    expect(shown.slice(1, 4).map((movie) => movie.movieId)).toEqual(['m2', 'm5', 'm8']);
  });

  it('counts the votes of the user against the limit of the host', () => {
    const card = nightCard({
      maxVotesPerPerson: 2,
      movies: [nightMovie({ myVote: 1 }), nightMovie({ myVote: -1 }), nightMovie({ myVote: null })],
    });

    expect(votesUsed(card)).toBe(2);
    expect(voteLimitReached(card)).toBe(true);
    expect(voteLimitReached(nightCard())).toBe(false);
  });

  it('lets only a participant vote, until the night is over', () => {
    expect(canVote(nightCard())).toBe(true);
    expect(canVote(nightCard({ iJoined: false }))).toBe(false);
    expect(canVote(nightCard({ status: 'finished' }))).toBe(false);
  });

  it('asks to rate the winner of a finished night only', () => {
    const winner = nightMovie({ movieId: 'won', winner: true });

    expect(winnerToRate(nightCard({ status: 'finished', movies: [nightMovie(), winner] }))).toBe(
      winner
    );
    expect(winnerToRate(nightCard({ status: 'finished' }))).toBeNull();
    expect(winnerToRate(nightCard({ movies: [winner] }))).toBeNull();
  });

  it('takes half a star off when the same star is tapped again', () => {
    expect(nextStars(0, 4)).toBe(4);
    expect(nextStars(4, 4)).toBe(3.5);
    expect(nextStars(3.5, 2)).toBe(2);
  });
});
