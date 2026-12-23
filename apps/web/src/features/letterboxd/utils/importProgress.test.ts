import { describe, expect, it } from 'vitest';
import { letterboxdImport, letterboxdListReport } from '@/mocks/handlers';
import { importPercent, importPercentOfList } from './importProgress';

describe('importProgress', () => {
  it('rounds down, so that 100 % means the end', () => {
    expect(importPercent({ done: 206, total: 726 })).toBe(28);
    expect(importPercent({ done: 725, total: 726 })).toBe(99);
    expect(importPercent({ done: 0, total: 0 })).toBe(0);
  });

  const running = letterboxdImport({
    status: 'running',
    done: 1,
    total: 4,
    lists: [letterboxdListReport('watchlist')],
  });

  it('follows a list while an import asked for by the member fills it', () => {
    expect(importPercentOfList({ sync: running, export: null }, 'watchlist')).toBe(25);
    expect(importPercentOfList({ sync: running, export: null }, 'watched')).toBeNull();
    expect(
      importPercentOfList(
        { sync: letterboxdImport(), export: { ...running, kind: 'export', status: 'waiting' } },
        'watchlist'
      )
    ).toBe(25);
  });

  it('stays silent during the daily sync, once the import is over, and before the first answer', () => {
    expect(
      importPercentOfList({ sync: { ...running, automatic: true }, export: null }, 'watchlist')
    ).toBeNull();
    expect(
      importPercentOfList({ sync: { ...running, status: 'succeeded' }, export: null }, 'watchlist')
    ).toBeNull();
    expect(importPercentOfList(undefined, 'watchlist')).toBeNull();
  });
});
