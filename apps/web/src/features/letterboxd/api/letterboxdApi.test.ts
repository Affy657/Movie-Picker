import { describe, expect, it, vi } from 'vitest';
import { fetchApi } from '@/shared/api/client';
import {
  confirmLetterboxdChoices,
  startLetterboxdSync,
} from '@/features/letterboxd/api/letterboxdApi';

vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  fetchApi: vi.fn().mockResolvedValue({}),
}));

describe('letterboxdApi', () => {
  it.each([true, false])(
    'tells the server whether the sync is automatic (%s)',
    async (automatic) => {
      await startLetterboxdSync(automatic);

      expect(vi.mocked(fetchApi)).toHaveBeenLastCalledWith(
        `/users/me/letterboxd-import/sync?automatic=${automatic}`,
        { method: 'POST' }
      );
    }
  );

  it('keeps the count of films left to confirm when the server does not send it back', async () => {
    const result = await confirmLetterboxdChoices({
      selections: [],
      watchedSelections: [],
      resolvedRows: [],
      remainingUnresolvedCount: 3,
      fromExport: false,
    });

    expect(result.pendingReconciliationCount).toBe(3);
  });
});
