import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canShareImageFile, shareImageFile } from './shareImageFile';
import * as download from '@/shared/utils/downloadBlob';

const blob = new Blob(['png'], { type: 'image/png' });

const input = {
  blob,
  fileName: 'movie-picker-story-abc-films.jpg',
};

let share: ReturnType<typeof vi.fn>;
let canShare: ReturnType<typeof vi.fn>;
let downloaded: ReturnType<typeof vi.spyOn>;

function withShare(canShareFiles: boolean) {
  share = vi.fn(async () => undefined);
  canShare = vi.fn(() => canShareFiles);
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true });
}

beforeEach(() => {
  downloaded = vi.spyOn(download, 'downloadBlob').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});

describe('canShareImageFile', () => {
  it('is false without a browser share sheet', () => {
    expect(canShareImageFile(blob, 'story.jpg')).toBe(false);
  });

  it('is false when the sheet refuses files', () => {
    withShare(false);

    expect(canShareImageFile(blob, 'story.jpg')).toBe(false);
  });

  it('is true when the sheet takes files', () => {
    withShare(true);

    expect(canShareImageFile(blob, 'story.jpg')).toBe(true);
  });
});

describe('shareImageFile', () => {
  it('sends the image alone, so the story apps of the phone take it', async () => {
    withShare(true);

    expect(await shareImageFile(input)).toBe('shared');
    const call = share.mock.calls[0]?.[0] as Record<string, unknown> & { files: File[] };
    expect(Object.keys(call)).toEqual(['files']);
    expect(call.files[0]?.name).toBe('movie-picker-story-abc-films.jpg');
    expect(call.files[0]?.type).toBe('image/png');
    expect(downloaded).not.toHaveBeenCalled();
  });

  it('does nothing else when the sheet is dismissed', async () => {
    withShare(true);
    share.mockRejectedValueOnce(Object.assign(new Error('nope'), { name: 'AbortError' }));

    expect(await shareImageFile(input)).toBe('cancelled');
    expect(downloaded).not.toHaveBeenCalled();
  });

  it('downloads nothing on a second tap while the sheet is still opening', async () => {
    withShare(true);
    share.mockRejectedValueOnce(
      Object.assign(new Error('An earlier share has not yet completed.'), {
        name: 'InvalidStateError',
      })
    );

    expect(await shareImageFile(input)).toBe('cancelled');
    expect(downloaded).not.toHaveBeenCalled();
  });

  it('downloads the image when the sheet fails', async () => {
    withShare(true);
    share.mockRejectedValueOnce(new Error('boom'));

    expect(await shareImageFile(input)).toBe('downloaded');
    expect(downloaded).toHaveBeenCalledWith(blob, input.fileName);
  });

  it('downloads the image when the browser cannot share files', async () => {
    expect(await shareImageFile(input)).toBe('downloaded');
    expect(downloaded).toHaveBeenCalledWith(blob, input.fileName);
  });
});
