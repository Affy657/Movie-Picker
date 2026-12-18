import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCopyFeedback } from '@/shared/hooks/useCopyFeedback';
import { removeVibrate, stubVibrate } from '@/test-utils/motion';
import * as clipboard from '@/shared/utils/copyTextToClipboard';

describe('useCopyFeedback', () => {
  afterEach(() => {
    removeVibrate();
    vi.restoreAllMocks();
  });

  it('says the text is copied and taps the phone', async () => {
    vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(true);
    const vibrate = stubVibrate();
    const { result } = renderHook(() => useCopyFeedback());

    await act(() => result.current.copy('https://www.movie-picker.fr/film/1'));

    expect(result.current.copied).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([12, 60, 18]);
  });

  it('stays quiet when the copy fails', async () => {
    vi.spyOn(clipboard, 'copyTextToClipboard').mockResolvedValue(false);
    const vibrate = stubVibrate();
    const { result } = renderHook(() => useCopyFeedback());

    await act(() => result.current.copy('x'));

    expect(result.current.copied).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });
});
