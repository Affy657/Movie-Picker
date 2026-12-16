import { describe, expect, it } from 'vitest';
import {
  HOME_THEME_ORDER,
  LETTERBOXD_TOP_ENTRY,
  THEME_FAMILIES,
  THEME_KEYS,
  homeThemeEntries,
  seasonalTheme,
} from './showcaseSections';

function on(month: number, day: number) {
  return new Date(2026, month - 1, day, 12);
}

describe('THEME_FAMILIES', () => {
  it('places every theme and the Letterboxd top 500 in exactly one family', () => {
    const placed = THEME_FAMILIES.flatMap((family) => family.entries);

    expect(placed).toHaveLength(THEME_KEYS.length + 1);
    expect(new Set(placed)).toEqual(new Set([...THEME_KEYS, LETTERBOXD_TOP_ENTRY]));
  });
});

describe('seasonalTheme', () => {
  it.each([
    [on(12, 1), 'noel'],
    [on(12, 31), 'noel'],
    [on(2, 1), 'saint-valentin'],
    [on(2, 14), 'saint-valentin'],
    [on(7, 1), 'vacances'],
    [on(8, 31), 'vacances'],
    [on(10, 1), 'frissons'],
    [on(10, 31), 'frissons'],
  ] as const)('puts the season of %s first: %s', (date, theme) => {
    expect(seasonalTheme(date)).toBe(theme);
  });

  it.each([on(2, 15), on(3, 10), on(6, 30), on(9, 1), on(11, 30), on(1, 15)])(
    'has no season on %s',
    (date) => {
      expect(seasonalTheme(date)).toBeNull();
    }
  );
});

describe('homeThemeEntries', () => {
  it('opens on the theme of the season, then the Letterboxd top 500', () => {
    const entries = homeThemeEntries(on(12, 16));

    expect(entries.slice(0, 2)).toEqual(['noel', LETTERBOXD_TOP_ENTRY]);
    expect(entries.filter((entry) => entry === 'noel')).toHaveLength(1);
  });

  it('opens on the Letterboxd top 500 out of season, in the home order', () => {
    const entries = homeThemeEntries(on(3, 10));

    expect(entries[0]).toBe(LETTERBOXD_TOP_ENTRY);
    expect(entries.slice(1)).toEqual(HOME_THEME_ORDER);
  });

  it('moves a seasonal theme already in the home order to the front', () => {
    const entries = homeThemeEntries(on(10, 12));

    expect(entries[0]).toBe('frissons');
    expect(entries.filter((entry) => entry === 'frissons')).toHaveLength(1);
  });
});
