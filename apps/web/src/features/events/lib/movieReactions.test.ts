import { describe, expect, it } from 'vitest';
import {
  MOVIE_REACTIONS,
  reactionPeople,
  toggleMovieReaction,
  type MovieReactionSummary,
} from '@/features/events/lib/movieReactions';
import { t } from '@/shared/i18n';

function summary(over: Partial<MovieReactionSummary>): MovieReactionSummary {
  return { reaction: 'fire', count: 1, pseudos: ['Léa'], mine: false, ...over };
}

describe('MOVIE_REACTIONS', () => {
  it('lists the six reactions in the palette order', () => {
    expect(MOVIE_REACTIONS.map((r) => `${r.kind} ${r.emoji}`)).toEqual([
      'love ❤️',
      'fire 🔥',
      'laugh 😂',
      'scared 😱',
      'bored 😴',
      'unsure 🤔',
    ]);
  });
});

describe('toggleMovieReaction', () => {
  it('adds my reaction to an existing one', () => {
    const next = toggleMovieReaction([summary({})], 'fire', 'Moi');

    expect(next).toEqual([summary({ count: 2, pseudos: ['Léa', 'Moi'], mine: true })]);
  });

  it('creates a new reaction in palette order', () => {
    const next = toggleMovieReaction([summary({ reaction: 'bored' })], 'love', 'Moi');

    expect(next.map((r) => r.reaction)).toEqual(['love', 'bored']);
    expect(next[0]).toEqual({ reaction: 'love', count: 1, pseudos: ['Moi'], mine: true });
  });

  it('takes my reaction back and drops the ones nobody has left', () => {
    const next = toggleMovieReaction(
      [
        summary({ reaction: 'love', pseudos: ['Moi'], mine: true }),
        summary({ count: 2, pseudos: ['Léa', 'Moi'], mine: true }),
      ],
      'love',
      'Moi'
    );

    expect(next).toEqual([summary({ count: 2, pseudos: ['Léa', 'Moi'], mine: true })]);
  });

  it('removes only one occurrence of my pseudo when someone shares it', () => {
    const next = toggleMovieReaction(
      [summary({ count: 2, pseudos: ['Moi', 'Moi'], mine: true })],
      'fire',
      'Moi'
    );

    expect(next).toEqual([summary({ count: 1, pseudos: ['Moi'], mine: false })]);
  });
});

describe('reactionPeople', () => {
  it('names me as « vous »', () => {
    expect(
      reactionPeople(summary({ count: 2, pseudos: ['Léa', 'Moi'], mine: true }), 'Moi', 'fr', t)
    ).toBe('Léa et vous');
  });

  it('counts the people beyond the first three', () => {
    expect(
      reactionPeople(
        summary({ count: 6, pseudos: ['Léa', 'Hugo', 'Sam', 'Inès', 'Malik', 'Tom'] }),
        null,
        'fr',
        t
      )
    ).toBe('Léa, Hugo, Sam et 3 autres');
  });

  it('names me first when the list is cut', () => {
    expect(
      reactionPeople(
        summary({ count: 5, pseudos: ['Léa', 'Hugo', 'Moi', 'Sam', 'Inès'], mine: true }),
        'Moi',
        'fr',
        t
      )
    ).toBe('vous, Léa, Hugo et 2 autres');
  });

  it('counts people whose names were not served', () => {
    expect(reactionPeople(summary({ count: 40, pseudos: ['Léa'] }), null, 'fr', t)).toBe(
      'Léa et 39 autres'
    );
  });

  it('says one other in the singular', () => {
    expect(
      reactionPeople(summary({ count: 4, pseudos: ['Léa', 'Hugo', 'Sam', 'Inès'] }), null, 'fr', t)
    ).toBe('Léa, Hugo, Sam et 1 autre');
  });
});
