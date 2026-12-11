import { describe, expect, it } from 'vitest';
import { t as translate, type Translate } from '@/shared/i18n';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';
import { yearReviewAlt, yearReviewCardKinds, yearReviewSpec } from './yearReviewSpec';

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
  averageRating: null,
  ratingCount: 0,
  ...overrides,
});

const pastLives = film('Past Lives', {
  averageRating: 8.67,
  ratingCount: 3,
  genreIds: [18, 10749],
});
const megalopolis = film('Megalopolis', {
  averageRating: 3,
  ratingCount: 3,
  proposerName: null,
  nightDate: '2026-10-09',
  genreIds: [878, 18],
});
const substance = film('The Substance', {
  averageRating: 5.5,
  ratingCount: 4,
  genreIds: [27, 878, 18, 18],
});
const paddington = film('Paddington', { averageRating: 9.67, ratingCount: 4 });

const full: GroupYearReview = {
  year: 2026,
  groupName: 'Jeudis ciné',
  members: [
    { userId: 'lea', displayName: 'Léa Martin', avatarId: null },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null },
  ],
  nightCount: 14,
  filmCount: 3,
  runtimeMinutes: 1860,
  films: [pastLives, substance, megalopolis],
  best: pastLives,
  worst: megalopolis,
  topProposers: [
    { userId: 'lea', displayName: 'Léa Martin', avatarId: null, winningCount: 2 },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null, winningCount: 1 },
  ],
  mostDivisive: { film: substance, ratings: [2, 5, 6, 9] },
  agreed: [paddington, pastLives],
  regulars: [
    { userId: 'lea', displayName: 'Léa Martin', avatarId: null, nightCount: 14 },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null, nightCount: 9 },
  ],
  shareSlug: null,
};

const sparse: GroupYearReview = {
  ...full,
  nightCount: 1,
  filmCount: 1,
  runtimeMinutes: null,
  films: [film('Seul')],
  best: null,
  worst: null,
  topProposers: [],
  mostDivisive: null,
  agreed: [],
  regulars: [],
};

const dated = (title: string, nightDate: string, year: string) => film(title, { nightDate, year });

const rich: GroupYearReview = {
  ...full,
  nightCount: 5,
  filmCount: 6,
  films: [
    dated('Jaws', '2026-01-10', '1975'),
    dated('Heat', '2026-03-06', '1995'),
    dated('Inception', '2026-03-13', '2010'),
    dated('Drive', '2026-03-20', '2011'),
    dated('Her', '2026-03-20', '2013'),
    dated('Anora', '2026-10-09', '2024'),
  ],
};

const options = { t: fr, locale: 'fr' as const, scale: 'ten' as const };

describe('the cards of a year review', () => {
  it('runs from the cover to the summary when every figure is known', () => {
    expect(yearReviewCardKinds(full)).toEqual([
      'cover',
      'films',
      'best',
      'worst',
      'agreed',
      'proposers',
      'regulars',
      'divisive',
      'genres',
      'summary',
    ]);
  });

  it('leaves out a card without enough data', () => {
    expect(yearReviewCardKinds(sparse)).toEqual(['cover', 'films', 'summary']);
  });

  it('adds the busiest month and the time travel when the year has enough nights and eras', () => {
    expect(yearReviewCardKinds(rich)).toEqual([
      'cover',
      'films',
      'months',
      'best',
      'worst',
      'agreed',
      'proposers',
      'regulars',
      'divisive',
      'decades',
      'summary',
    ]);
  });

  it('skips the busiest month when every night falls in the same month', () => {
    const march = ['2026-03-06', '2026-03-13', '2026-03-20'].map((date, index) =>
      dated(`Film ${index}`, date, '2024')
    );

    expect(yearReviewCardKinds({ ...full, films: march })).not.toContain('months');
  });

  it('skips the busiest month when two months tie for the most nights', () => {
    const tied = ['2026-03-06', '2026-03-13', '2026-06-05', '2026-06-12'].map((date, index) =>
      dated(`Film ${index}`, date, '2024')
    );

    expect(yearReviewCardKinds({ ...full, films: tied })).not.toContain('months');
  });

  it('skips the favorite genres when fewer than three films have a genre', () => {
    const twoWithGenres = [pastLives, megalopolis, film('Sans genre')];

    expect(yearReviewCardKinds({ ...full, films: twoWithGenres })).not.toContain('genres');
  });

  it.each([
    ['fewer than two members came', full.regulars.slice(0, 1)],
    [
      'every member came to every night',
      full.regulars.map((person) => ({ ...person, nightCount: full.nightCount })),
    ],
  ])('skips the regulars when %s', (_, regulars) => {
    expect(yearReviewCardKinds({ ...full, regulars })).not.toContain('regulars');
  });

  it('skips the agreed films when the only one is already the best film', () => {
    expect(yearReviewCardKinds({ ...full, agreed: [pastLives] })).not.toContain('agreed');
  });

  it('counts a genre of series as the genres of films it stands for', () => {
    const series = film('Andor', { mediaType: 'tv', genreIds: [10765, 18] });
    const spec = yearReviewSpec({ ...full, films: [...full.films, series] }, 'genres', options);

    expect(spec.bars.map((bar) => [bar.label, bar.value])).toEqual([
      ['Drame', 4],
      ['Science-fiction', 3],
      ['Romance', 1],
    ]);
  });

  it('leaves an unknown genre out of the chart', () => {
    const odd = full.films.map((item) => ({ ...item, genreIds: [...item.genreIds, 99999] }));
    const spec = yearReviewSpec({ ...full, films: odd }, 'genres', options);

    expect(spec.bars.map((bar) => bar.label)).not.toContain('Autre');
  });

  it('skips the time travel when every film comes out the same year', () => {
    expect(
      yearReviewCardKinds({ ...rich, films: rich.films.map((item) => ({ ...item, year: '2024' })) })
    ).not.toContain('decades');
  });
});

describe('the spec of a card', () => {
  it('opens on the year and the name of the group', () => {
    const spec = yearReviewSpec(full, 'cover', options);

    expect(spec.kicker).toBe('Jeudis ciné, 2026');
    expect(spec.headline).toBe('2026');
    expect(spec.subline).toBe('Jeudis ciné');
    expect(spec.detail).toBe('Le bilan de l’année');
    expect(spec.posters).toHaveLength(3);
    expect(spec.posters[0]).toContain('/Past Lives.jpg');
    expect(spec.footer).toBe('Le bilan de l’année sur Movie Picker');
  });

  it('counts the films, the nights and the hours of film', () => {
    const spec = yearReviewSpec(full, 'films', options);

    expect(spec.headline).toBe('3 films');
    expect(spec.subline).toBe('vus ensemble');
    expect(spec.detail).toBe('En 14 soirées et 31 h de film.');
    expect(spec.posters).toHaveLength(3);
  });

  it('speaks in the singular and without a runtime when there is one film', () => {
    const spec = yearReviewSpec(sparse, 'films', options);

    expect(spec.headline).toBe('1 film');
    expect(spec.subline).toBe('vu ensemble');
    expect(spec.detail).toBe('En 1 soirée.');
  });

  it('shows the runtime in minutes under an hour', () => {
    const spec = yearReviewSpec({ ...full, runtimeMinutes: 45 }, 'films', options);

    expect(spec.detail).toBe('En 14 soirées et 45 min de film.');
  });

  it.each([
    [15, 12],
    [11, 6],
    [5, 3],
    [2, 2],
  ])('fills whole rows of the mosaic with %i films', (count, shown) => {
    const many = Array.from({ length: count }, (_, index) => film(`Film ${index}`));
    const spec = yearReviewSpec({ ...full, films: many, filmCount: count }, 'films', options);

    expect(spec.posters).toHaveLength(shown);
  });

  it('keeps the posters of the first twelve films', () => {
    const many = Array.from({ length: 15 }, (_, index) => film(`Film ${index}`));
    const spec = yearReviewSpec({ ...full, films: many, filmCount: 15 }, 'films', options);

    expect(spec.posters).toHaveLength(12);
    expect(spec.posters.at(-1)).toContain('/Film 11.jpg');
  });

  it('describes the best film with its rating on the scale of the viewer', () => {
    const spec = yearReviewSpec(full, 'best', { ...options, scale: 'five' });

    expect(spec.headline).toBe('Meilleure note');
    expect(spec.film).toEqual({ title: 'Past Lives', ratingValue: 8.67, ratingText: '4,3/5' });
    expect(spec.detail).toBe('Proposé par Sarah, vu le 13 mars.');
    expect(spec.posters).toHaveLength(1);
    expect(spec.posters[0]).toContain('/Past Lives.jpg');
  });

  it('asks the relay for posters large enough to fill the top of the card', () => {
    const relayed = film('Past Lives', {
      posterPath: '/api/v1/posters/tmdb/w500/past-lives.jpg',
      averageRating: 8.67,
      ratingCount: 3,
    });
    const year = { ...full, films: [relayed], best: relayed };

    expect(yearReviewSpec(year, 'best', options).posters[0]).toContain('/tmdb/w780/past-lives.jpg');
    expect(yearReviewSpec(year, 'cover', options).posters[0]).toContain('/tmdb/w780/');
    expect(yearReviewSpec(year, 'films', options).posters[0]).toContain('/tmdb/w780/');
    const many = Array.from({ length: 12 }, () => relayed);
    expect(yearReviewSpec({ ...year, films: many }, 'films', options).posters[0]).toContain(
      '/tmdb/w500/'
    );
  });

  it('opens the summary on the posters of the best, the worst and the divisive film', () => {
    const spec = yearReviewSpec(full, 'summary', options);

    expect(spec.posters.map((src) => src?.split('/').pop())).toEqual([
      'Past Lives.jpg',
      'Megalopolis.jpg',
      'The Substance.jpg',
    ]);
  });

  it('falls back on the films of the year above a summary without ratings', () => {
    const spec = yearReviewSpec(sparse, 'summary', options);

    expect(spec.posters.map((src) => src?.split('/').pop())).toEqual(['Seul.jpg']);
  });

  it('does not name the proposer of the worst film when it is secret', () => {
    const spec = yearReviewSpec(full, 'worst', options);

    expect(spec.headline).toBe('Pire note');
    expect(spec.film?.ratingText).toBe('3,0/10');
    expect(spec.detail).toBe('Vu le 9 octobre.');
  });

  it('puts the member with the most winning films first', () => {
    const spec = yearReviewSpec(full, 'proposers', options);

    expect(spec.headline).toBe('Le plus de films gagnants');
    expect(spec.people.map((person) => [person.name, person.countText])).toEqual([
      ['Léa Martin', '2'],
      ['Hugo', '1'],
    ]);
    expect(spec.people[0]?.initials).toBe('LM');
    expect(spec.detail).toBe('2 films choisis sur 3.');
  });

  it('spreads the ratings of the most divisive film', () => {
    const spec = yearReviewSpec(full, 'divisive', options);

    expect(spec.headline).toBe('Le film qui a le plus divisé');
    expect(spec.film?.title).toBe('The Substance');
    expect(spec.spread).toEqual({ values: [2, 5, 6, 9], minText: '2', maxText: '9' });
    expect(spec.detail).toBe('De 2 à 9');
  });

  it('names the month with the most nights and counts the nights of every month', () => {
    const spec = yearReviewSpec(rich, 'months', options);

    expect(spec.headline).toBe('Le mois le plus chargé');
    expect(spec.subline).toBe('Mars');
    expect(spec.detail).toBe('3 soirées');
    expect(spec.bars.map((bar) => bar.value)).toEqual([1, 0, 3, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
    expect(spec.bars.filter((bar) => bar.highlighted).map((bar) => bar.label)).toEqual(['M']);
  });

  it('travels from the oldest to the newest film of the year', () => {
    const spec = yearReviewSpec(rich, 'decades', options);

    expect(spec.headline).toBe('Voyage dans le temps');
    expect(spec.subline).toBe('Les années 2010');
    expect(spec.rows).toEqual([
      { label: 'Le plus ancien', value: 'Jaws', detail: '1975' },
      { label: 'Le plus récent', value: 'Anora', detail: '2024' },
    ]);
    expect(spec.posters.map((src) => src?.split('/').pop())).toEqual(['Jaws.jpg', 'Anora.jpg']);
  });

  it('lists the films everyone agreed on with their number of ratings and their average', () => {
    const spec = yearReviewSpec(full, 'agreed', options);

    expect(spec.headline).toBe('Tout le monde d’accord');
    expect(spec.rows).toEqual([
      { label: '4 notes', value: 'Paddington', detail: '9,7/10' },
      { label: '3 notes', value: 'Past Lives', detail: '8,7/10' },
    ]);
    expect(spec.posters.map((src) => src?.split('/').pop())).toEqual([
      'Paddington.jpg',
      'Past Lives.jpg',
    ]);
  });

  it('shows a single film everyone agreed on like the best film', () => {
    const spec = yearReviewSpec(
      { ...full, agreed: [pastLives], best: substance },
      'agreed',
      options
    );

    expect(spec.headline).toBe('Tout le monde d’accord');
    expect(spec.film).toEqual({ title: 'Past Lives', ratingValue: 8.67, ratingText: '8,7/10' });
    expect(spec.detail).toBe('Proposé par Sarah, vu le 13 mars.');
    expect(spec.rows).toEqual([]);
  });

  it('puts the member who came to the most nights first', () => {
    const spec = yearReviewSpec(full, 'regulars', options);

    expect(spec.headline).toBe('Le plus de soirées');
    expect(spec.people.map((person) => [person.name, person.countText])).toEqual([
      ['Léa Martin', '14'],
      ['Hugo', '9'],
    ]);
    expect(spec.detail).toBe('14 soirées sur 14.');
  });

  it('charts the three genres seen the most and names the first', () => {
    const spec = yearReviewSpec(full, 'genres', options);

    expect(spec.headline).toBe('Genres préférés');
    expect(spec.subline).toBe('Drame');
    expect(spec.detail).toBe('3 films sur 3.');
    expect(spec.bars).toEqual([
      { label: 'Drame', value: 3, highlighted: true },
      { label: 'Science-fiction', value: 2, highlighted: false },
      { label: 'Romance', value: 1, highlighted: false },
    ]);
  });

  it('writes the new cards in English', () => {
    const english = { t: en, locale: 'en' as const, scale: 'ten' as const };

    expect(yearReviewSpec(rich, 'months', english).subline).toBe('March');
    expect(yearReviewSpec(rich, 'decades', english).subline).toBe('The 2010s');
    expect(yearReviewSpec(full, 'agreed', english).headline).toBe('Everyone agreed');
    expect(yearReviewSpec(full, 'regulars', english).detail).toBe('14 nights out of 14.');
    expect(yearReviewSpec(full, 'genres', english).subline).toBe('Drama');
  });

  it('gathers every figure on the summary', () => {
    const spec = yearReviewSpec(full, 'summary', options);

    expect(spec.headline).toBe('2026 en bref');
    expect(spec.rows).toEqual([
      { label: 'Films', value: '3', detail: '14 soirées' },
      { label: 'Meilleure note', value: 'Past Lives', detail: '8,7/10' },
      { label: 'Pire note', value: 'Megalopolis', detail: '3/10' },
      { label: 'A divisé', value: 'The Substance', detail: '2 à 9' },
      { label: 'En tête', value: 'Léa Martin', detail: '2 films gagnants' },
    ]);
  });

  it('keeps only the known figures on a sparse summary', () => {
    const spec = yearReviewSpec(sparse, 'summary', options);

    expect(spec.rows).toEqual([{ label: 'Films', value: '1', detail: '1 soirée' }]);
  });

  it('writes the cards in English', () => {
    const spec = yearReviewSpec(full, 'films', { t: en, locale: 'en', scale: 'ten' });

    expect(spec.detail).toBe('Over 14 nights and 31 h of film.');
  });

  it('describes a card for screen readers', () => {
    const spec = yearReviewSpec(full, 'best', options);

    expect(yearReviewAlt(spec)).toBe(
      'Jeudis ciné, 2026. Meilleure note. Past Lives, 8,7/10. Proposé par Sarah, vu le 13 mars.'
    );
  });
});
