import { downloadBlob } from './downloadBlob';

export type ShareImageOutcome = 'shared' | 'downloaded' | 'cancelled';

export type ShareImageInput = {
  blob: Blob;
  fileName: string;
};

const NOT_A_FAILURE = new Set(['AbortError', 'InvalidStateError']);

function imageFile(blob: Blob, fileName: string): File {
  return new File([blob], fileName, { type: blob.type });
}

function canShareFile(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  try {
    return navigator.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
}

export function canShareImageFile(blob: Blob, fileName: string): boolean {
  return canShareFile(imageFile(blob, fileName));
}

export async function shareImageFile({
  blob,
  fileName,
}: ShareImageInput): Promise<ShareImageOutcome> {
  const file = imageFile(blob, fileName);
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (NOT_A_FAILURE.has((error as { name?: string })?.name ?? '')) return 'cancelled';
    }
  }
  downloadBlob(blob, fileName);
  return 'downloaded';
}
