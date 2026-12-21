import { describe, expect, it } from 'vitest';
import { movieFacts } from '@/features/movies/utils/movieFacts';

describe('movieFacts', () => {
  it('lists the year, the runtime and the rating, always in that order', () => {
    const facts = movieFacts({ year: '2021', runtimeMinutes: 155, voteAverage: 8.1 }, 'five', 'fr');

    expect(facts.map((fact) => fact.kind)).toEqual(['year', 'length', 'rating']);
    expect(facts.map((fact) => fact.label)).toEqual(['2021', '2h35', '4,1/5']);
  });

  it('writes the rating on the reader scale, with its maximum', () => {
    const facts = movieFacts({ year: '2021', runtimeMinutes: 155, voteAverage: 8.1 }, 'ten', 'en');

    expect(facts.at(-1)?.label).toBe('8.1/10');
  });

  it('leaves out what the movie does not have', () => {
    expect(movieFacts({ year: '2026', runtimeMinutes: 0, voteAverage: 0 }, 'five', 'fr')).toEqual([
      { kind: 'year', label: '2026' },
    ]);
    expect(movieFacts({}, 'five', 'fr')).toEqual([]);
  });

  it('takes a length other than the runtime, such as a season count', () => {
    const facts = movieFacts({ year: '2019', runtimeMinutes: 50, voteAverage: 8 }, 'five', 'fr', {
      length: '3 saisons',
    });

    expect(facts.map((fact) => fact.label)).toEqual(['2019', '3 saisons', '4,0/5']);
  });
});
