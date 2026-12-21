import { describe, expect, it } from 'vitest';
import { cardLocaleOf, copyFor, type CardCopy } from './copy';

const textsOf = (copy: CardCopy) =>
  Object.entries(copy).flatMap(([key, value]) => {
    if (typeof value === 'string') return [[key, value]];
    return [
      [`${key}(1)`, (value as (...args: unknown[]) => string)(1, 3)],
      [`${key}(2)`, (value as (...args: unknown[]) => string)(2, 3)],
      [`${key}(title)`, (value as (...args: unknown[]) => string)('Heat', 3)],
    ];
  });

describe('the words of the card', () => {
  it('speaks English to an English host and French to any other', () => {
    expect(cardLocaleOf('en-US')).toBe('en');
    expect(cardLocaleOf('EN')).toBe('en');
    expect(cardLocaleOf('fr-FR')).toBe('fr');
    expect(cardLocaleOf('de')).toBe('fr');
    expect(cardLocaleOf(undefined)).toBe('fr');
  });

  it('says the same things in both languages', () => {
    expect(Object.keys(copyFor('en')).sort()).toEqual(Object.keys(copyFor('fr')).sort());
    for (const [key, text] of [...textsOf(copyFor('fr')), ...textsOf(copyFor('en'))]) {
      expect(text, key).not.toBe('');
      expect(text, key).not.toMatch(/[—–·]/);
    }
  });

  it('counts in the singular and the plural', () => {
    const fr = copyFor('fr');
    const en = copyFor('en');
    expect([fr.people(1), fr.people(2), fr.results(1), fr.results(2)]).toEqual([
      '1 participant',
      '2 participants',
      '1 résultat',
      '2 résultats',
    ]);
    expect([en.people(1), en.people(2), en.results(1), en.results(2)]).toEqual([
      '1 person',
      '2 people',
      '1 result',
      '2 results',
    ]);
  });

  it('keeps French punctuation apart from its word with a no-break space', () => {
    for (const [key, text] of textsOf(copyFor('fr'))) {
      expect(text, key).not.toMatch(/[^\u00a0][:;!?»]|«[^\u00a0]/);
    }
  });
});
