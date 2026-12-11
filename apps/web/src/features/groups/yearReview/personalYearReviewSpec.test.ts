import { describe, expect, it } from 'vitest';
import { t as translate, type Translate } from '@/shared/i18n';
import type { PersonalYearReview } from './personalYearReviewApi';
import { personalYearReviewDeck } from './personalYearReviewSpec';
import type { YearReviewFilm } from './yearReviewApi';

const fr: Translate = (key, vars) => translate(key, vars, 'fr');
const en: Translate = (key, vars) => translate(key, vars, 'en');

const film = (title: string, overrides: Partial<YearReviewFilm> = {}): YearReviewFilm => ({
  movieId: title,
  tmdbId: title.length,
  mediaType: 'movie',
  title,
  year: '2024',
  posterPath: `/${title}.jpg`,
  genreIds: [],
  nightDate: '2026-03-13',
  proposerName: 'Sarah',
  averageRating: 6,
  ratingCount: 3,
  ...overrides,
});

const pastLives = film('Past Lives', { averageRating: 8.67, genreIds: [18, 10749] });
const megalopolis = film('Megalopolis', {
  averageRating: 3,
  nightDate: '2026-10-09',
  genreIds: [878, 18],
});
const substance = film('The Substance', { averageRating: 5.5, genreIds: [27, 878] });

const full: PersonalYearReview = {
  year: 2026,
  me: { userId: 'me', displayName: 'Alice Martin', avatarId: null },
  nightCount: 9,
  filmCount: 3,
  runtimeMinutes: 360,
  films: [pastLives, substance, megalopolis],
  best: { film: pastLives, rating: 9 },
  worst: { film: megalopolis, rating: 2 },
  contrarian: { film: substance, rating: 9, othersAverage: 4.25 },
  companions: [
    { userId: 'lea', displayName: 'Léa', avatarId: null, nightCount: 6 },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null, nightCount: 1 },
  ],
};

const sparse: PersonalYearReview = {
  ...full,
  nightCount: 1,
  filmCount: 1,
  runtimeMinutes: null,
  films: [film('Seul')],
  best: null,
  worst: null,
  contrarian: null,
  companions: [],
};

const options = { t: fr, locale: 'fr' as const, scale: 'ten' as const };

describe('the cards of a personal year review', () => {
  it('runs from the cover to the summary when every figure is known', () => {
    expect(personalYearReviewDeck(full).kinds).toEqual([
      'cover',
      'films',
      'best',
      'worst',
      'companions',
      'contrarian',
      'genres',
      'summary',
    ]);
  });

  it('leaves out a card without enough data', () => {
    expect(personalYearReviewDeck(sparse).kinds).toEqual(['cover', 'films', 'summary']);
  });

  it('signs every card with the name of the member and the year', () => {
    const spec = personalYearReviewDeck(full).spec('cover', options);

    expect(spec.kicker).toBe('Alice Martin, 2026');
    expect(spec.headline).toBe('2026');
    expect(spec.subline).toBe('Alice Martin');
    expect(spec.posters).toHaveLength(3);
  });

  it('counts the films seen at movie nights', () => {
    const spec = personalYearReviewDeck(full).spec('films', options);

    expect(spec.headline).toBe('3 films');
    expect(spec.subline).toBe('vus en soirée');
    expect(spec.detail).toBe('En 9 soirées et 6 h de film.');
    expect(personalYearReviewDeck(sparse).spec('films', options).subline).toBe('vu en soirée');
  });

  it('shows the rating of the member on the best and the worst film', () => {
    const deck = personalYearReviewDeck(full);

    expect(deck.spec('best', options).film).toEqual({
      title: 'Past Lives',
      ratingValue: 9,
      ratingText: '9/10',
    });
    expect(deck.spec('worst', { ...options, scale: 'five' }).film?.ratingText).toBe('1/5');
  });

  it('lists the companions with the nights spent together', () => {
    const spec = personalYearReviewDeck(full).spec('companions', options);

    expect(spec.headline).toBe('Partenaires de ciné');
    expect(spec.people.map((person) => [person.name, person.countText])).toEqual([
      ['Léa', '6'],
      ['Hugo', '1'],
    ]);
    expect(spec.detail).toBe('6 soirées ensemble.');
  });

  it('sets the rating of the member against the others on the contrarian film', () => {
    const spec = personalYearReviewDeck(full).spec('contrarian', options);

    expect(spec.headline).toBe('À contre-courant');
    expect(spec.film).toEqual({ title: 'The Substance', ratingValue: 9, ratingText: '9/10' });
    expect(spec.detail).toBe('Les autres\u00a0: 4,3/10.');
  });

  it('charts the genres the member saw the most', () => {
    const spec = personalYearReviewDeck(full).spec('genres', options);

    expect(spec.headline).toBe('Genres préférés');
    expect(spec.subline).toBe('Drame');
    expect(spec.detail).toBe('2 films sur 3.');
    expect(spec.bars.map((bar) => [bar.label, bar.value])).toEqual([
      ['Drame', 2],
      ['Science-fiction', 2],
      ['Romance', 1],
    ]);
  });

  it('sums the year up with the ratings of the member and the first companion', () => {
    const spec = personalYearReviewDeck(full).spec('summary', options);

    expect(spec.headline).toBe('2026 en bref');
    expect(spec.rows).toEqual([
      { label: 'Films', value: '3', detail: '9 soirées' },
      { label: 'Meilleure note', value: 'Past Lives', detail: '9/10' },
      { label: 'Pire note', value: 'Megalopolis', detail: '2/10' },
      { label: 'À contre-courant', value: 'The Substance', detail: '9 contre 4,3' },
      { label: 'Le plus souvent avec', value: 'Léa', detail: '6 soirées' },
    ]);
  });

  it('speaks English', () => {
    const english = { t: en, locale: 'en' as const, scale: 'ten' as const };
    const deck = personalYearReviewDeck(full);

    expect(deck.spec('films', english).subline).toBe('seen at movie nights');
    expect(deck.spec('companions', english).headline).toBe('Movie night partners');
    expect(deck.spec('contrarian', english).detail).toBe('The others: 4.3/10.');
  });
});
