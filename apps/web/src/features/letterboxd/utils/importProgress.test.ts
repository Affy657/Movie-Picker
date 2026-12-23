import { describe, expect, it } from 'vitest';
import type { LetterboxdImports } from '@/features/letterboxd/api/letterboxdApi';
import { letterboxdImport, letterboxdListReport } from '@/mocks/handlers';
import { importPercent, importPercentOfList } from './importProgress';

function imports(known: Partial<LetterboxdImports>): LetterboxdImports {
  return { sync: null, export: null, watchedFileImported: false, ...known };
}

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
    expect(importPercentOfList(imports({ sync: running }), 'watchlist')).toBe(25);
    expect(importPercentOfList(imports({ sync: running }), 'watched')).toBeNull();
    expect(
      importPercentOfList(
        imports({
          sync: letterboxdImport(),
          export: { ...running, kind: 'export', status: 'waiting' },
        }),
        'watchlist'
      )
    ).toBe(25);
  });

  it('stays silent during the daily sync, once the import is over, and before the first answer', () => {
    expect(
      importPercentOfList(imports({ sync: { ...running, automatic: true } }), 'watchlist')
    ).toBeNull();
    expect(
      importPercentOfList(imports({ sync: { ...running, status: 'succeeded' } }), 'watchlist')
    ).toBeNull();
    expect(importPercentOfList(undefined, 'watchlist')).toBeNull();
  });
});
