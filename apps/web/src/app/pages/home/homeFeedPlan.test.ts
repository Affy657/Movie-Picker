import { describe, expect, it } from 'vitest';
import {
  planFilteredFeed,
  planHomeFeed,
  shuffledForDay,
  type HeadingWords,
  type HomeRowPlan,
  type PersonalSources,
} from './homeFeedPlan';

const DECEMBER_DAY = new Date(2026, 11, 18, 10);
const NEXT_DAY = new Date(2026, 11, 19, 10);
const MAY_DAY = new Date(2026, 4, 12, 10);

const NOBODY: PersonalSources = { seeds: [], hasWatchlist: false, hasFriends: false };
const MEMBER: PersonalSources = {
  seeds: [
    { tmdbId: 157336, title: 'Interstellar' },
    { tmdbId: 27205, title: 'Inception' },
    { tmdbId: 155, title: 'The Dark Knight' },
  ],
  hasWatchlist: true,
  hasFriends: true,
};

const WORDS: HeadingWords = {
  t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key),
  genre: (id) => `genre ${id}`,
  provider: (provider) => provider,
  theme: (theme) => `theme ${theme}`,
  decade: (decade) => `decade ${decade}`,
};

function kinds(rows: readonly HomeRowPlan[]): string[] {
  return rows.map((row) => row.kind);
}

function queryOf(rows: readonly HomeRowPlan[], key: string) {
  const row = rows.find((candidate) => candidate.key === key);
  if (!row || !('query' in row)) throw new Error(`no row ${key}`);
  return row.query;
}

describe('planHomeFeed', () => {
  it('opens on the top ten, then the film the member liked, the platforms and the cinema', () => {
    const rows = planHomeFeed(DECEMBER_DAY, MEMBER);

    expect(kinds(rows).slice(0, 5)).toEqual([
      'top10',
      'showcase',
      'providerFans',
      'showcase',
      'spotlight',
    ]);
    expect(rows[1]!.key).toBe('recommendations-0-157336');
    expect(rows[3]!.key).toBe('now-playing');
  });

  it('spreads the personal rows among the catalogue rows', () => {
    const rows = planHomeFeed(DECEMBER_DAY, MEMBER);
    const personal = rows
      .map((row, index) => ({ row, index }))
      .filter(
        ({ row }) =>
          ['watchlist', 'friends'].includes(row.kind) || row.key.startsWith('recommendations')
      );

    expect(personal).toHaveLength(5);
    personal.slice(1).forEach(({ index }, position) => {
      expect(index - personal[position]!.index).toBeGreaterThan(1);
    });
  });

  it('shows a visitor only catalogue rows', () => {
    const rows = planHomeFeed(DECEMBER_DAY, NOBODY);

    expect(kinds(rows)).not.toContain('watchlist');
    expect(kinds(rows)).not.toContain('friends');
    expect(rows.some((row) => row.key.startsWith('recommendations'))).toBe(false);
  });

  it('puts the season theme in the first rows', () => {
    const december = planHomeFeed(DECEMBER_DAY, NOBODY).slice(0, 10);
    const may = planHomeFeed(MAY_DAY, NOBODY);

    expect(december.map((row) => row.key)).toContain('theme-noel');
    expect(may.map((row) => row.key)).not.toContain('theme-noel');
  });

  it('keeps the same order all day and changes it the next day', () => {
    const keys = (date: Date) => planHomeFeed(date, MEMBER).map((row) => row.key);

    expect(keys(new Date(2026, 11, 18, 23))).toEqual(keys(DECEMBER_DAY));
    expect(keys(NEXT_DAY)).not.toEqual(keys(DECEMBER_DAY));
  });

  it('holds about sixty rows, each one once', () => {
    const keys = planHomeFeed(DECEMBER_DAY, MEMBER).map((row) => row.key);

    expect(keys.length).toBeGreaterThan(60);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('brings back a large spotlight every few rows, never twice on the same film', () => {
    const spotlights = planHomeFeed(DECEMBER_DAY, NOBODY).filter((row) => row.kind === 'spotlight');
    const picks = spotlights.map((row) => `${row.candidates[0]!.provider}#${row.skip}`);

    expect(spotlights.length).toBeGreaterThan(5);
    expect(new Set(picks).size).toBe(picks.length);
  });

  it('opens a row on a fan cover only when its posters are not the large ones', () => {
    const covered = planHomeFeed(DECEMBER_DAY, NOBODY).filter(
      (row) => row.kind === 'showcase' && row.cover
    );

    expect(covered.length).toBeGreaterThan(3);
    expect(covered.every((row) => row.kind === 'showcase' && row.format !== 'large')).toBe(true);
  });

  it('names a platform row after its platform', () => {
    const row = planHomeFeed(DECEMBER_DAY, NOBODY).find((candidate) =>
      candidate.key.startsWith('provider-netflix')
    );

    expect(row && 'heading' in row ? row.heading(WORDS) : '').toMatch(/^home\.feed\.onProvider/);
  });
});

describe('planFilteredFeed', () => {
  it('crosses a genre with each platform, each decade and its themes', () => {
    const rows = planFilteredFeed({ genre: 27 }, DECEMBER_DAY);
    const keys = rows.map((row) => row.key);

    expect(keys.slice(0, 3)).toEqual(['spotlight', 'top10', 'provider-fans']);
    expect(queryOf(rows, 'top10')).toEqual({ section: 'discover', genreIds: [27] });
    expect(queryOf(rows, 'provider-netflix')).toEqual({
      section: 'discover',
      genreIds: [27],
      provider: 'netflix',
    });
    expect(queryOf(rows, 'decade-1980')).toEqual({
      section: 'discover',
      genreIds: [27],
      decade: '1980',
    });
    expect(queryOf(rows, 'theme-zombies')).toEqual({ section: 'discover', theme: 'zombies' });
    expect(keys.some((key) => key.startsWith('genre-'))).toBe(false);
    expect(keys.at(-1)).toBe('all');
  });

  it('spotlights the recent films of the five platforms in turn', () => {
    const [spotlight] = planFilteredFeed({ genre: 27 }, DECEMBER_DAY);

    expect(spotlight?.kind).toBe('spotlight');
    if (spotlight?.kind !== 'spotlight') return;
    expect(spotlight.candidates).toHaveLength(5);
    expect(spotlight.candidates[0]!.query).toMatchObject({
      section: 'discover',
      genreIds: [27],
      recent: true,
    });
  });

  it('stays on the chosen platform and leaves out what it cannot filter', () => {
    const rows = planFilteredFeed({ provider: 'canal-plus' }, DECEMBER_DAY);
    const keys = rows.map((row) => row.key);
    const [spotlight] = rows;

    expect(spotlight?.kind === 'spotlight' && spotlight.candidates).toHaveLength(1);
    expect(keys).not.toContain('provider-fans');
    expect(keys).not.toContain('letterboxd');
    expect(keys.some((key) => key.startsWith('provider-'))).toBe(false);
    expect(keys).toContain('genre-35');
  });

  it('keeps a grid of every film when all three filters narrow the page', () => {
    const rows = planFilteredFeed(
      { genre: 37, provider: 'apple-tv-plus', decade: '1980' },
      DECEMBER_DAY
    );

    expect(rows.map((row) => row.key)).toEqual([
      'spotlight',
      'top10',
      'recent',
      'top-rated',
      'theme-westerns',
      'all',
    ]);
  });
});

describe('shuffledForDay', () => {
  it('keeps every item', () => {
    expect([...shuffledForDay([1, 2, 3, 4, 5], 'seed')].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
