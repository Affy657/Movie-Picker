import { fetchApi, SLOW_REQUEST_TIMEOUT_MS } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import type { TitleSummary } from '@/shared/types/movie';
import { blobToBase64 } from '@/shared/utils/blobToBase64';

export type LetterboxdList = ApiSchemas['LetterboxdImportTarget'];

export type LetterboxdCandidate = ApiSchemas['LetterboxdImportCandidateResponse'];

export type LetterboxdPendingChoice = ApiSchemas['LetterboxdImportRowResponse'];

export type LetterboxdListReport = ApiSchemas['LetterboxdListSyncResponse'];

export type LetterboxdImport = ApiSchemas['LetterboxdImportResponse'];

export type LetterboxdImports = ApiSchemas['LetterboxdImportsResponse'];

export type LetterboxdImportStart = ApiSchemas['LetterboxdImportStartResponse'];

export type LetterboxdSyncReport = Pick<LetterboxdImport, 'lists'>;

export type LetterboxdSelection = TitleSummary & { letterboxdSlug: string | null };

export interface LetterboxdWatchedSelection extends TitleSummary {
  letterboxdSlug: string | null;
  rating?: number | null;
  watchedOn?: string | null;
}

export type LetterboxdConfirmResult = ApiSchemas['LetterboxdImportConfirmResponse'];

export type LetterboxdExport = ApiSchemas['LetterboxdExportResponse'];

export type LetterboxdExportStart = ApiSchemas['LetterboxdExportStartRequest'];

const LETTERBOXD_IMPORT_PATH = '/users/me/letterboxd-import';

export function fetchLetterboxdImports(signal?: AbortSignal): Promise<LetterboxdImports> {
  return fetchApi<LetterboxdImports>(LETTERBOXD_IMPORT_PATH, { signal });
}

export function startLetterboxdSync(automatic: boolean): Promise<LetterboxdImportStart> {
  return fetchApi<LetterboxdImportStart>(
    `${LETTERBOXD_IMPORT_PATH}/sync?automatic=${automatic ? 'true' : 'false'}`,
    { method: 'POST' }
  );
}

export function startLetterboxdExportImport(
  films: LetterboxdExportStart
): Promise<LetterboxdImportStart> {
  return fetchApi<LetterboxdImportStart>(`${LETTERBOXD_IMPORT_PATH}/export`, {
    method: 'POST',
    body: JSON.stringify(films),
    timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
  });
}

export interface LetterboxdConfirmation {
  selections: LetterboxdSelection[];
  watchedSelections: LetterboxdWatchedSelection[];
  resolvedRows: number[];
  remainingUnresolvedCount: number;
  fromExport: boolean;
}

export async function confirmLetterboxdChoices({
  fromExport,
  ...confirmation
}: LetterboxdConfirmation): Promise<LetterboxdConfirmResult> {
  const result = await fetchApi<Partial<LetterboxdConfirmResult>>('/letterboxd/confirm', {
    method: 'POST',
    body: JSON.stringify({ ...confirmation, ...(fromExport ? { fromExport } : {}) }),
    timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
  });
  return {
    added: result.added ?? 0,
    alreadyPresent: result.alreadyPresent ?? 0,
    watchedAdded: result.watchedAdded ?? 0,
    watchedAlreadyPresent: result.watchedAlreadyPresent ?? 0,
    pendingReconciliationCount:
      result.pendingReconciliationCount ?? confirmation.remainingUnresolvedCount,
  };
}

export async function readLetterboxdExport(files: readonly File[]): Promise<LetterboxdExport> {
  const encoded = await Promise.all(
    files.map(async (file) => ({ name: file.name, base64Content: await blobToBase64(file) }))
  );
  const exported = await fetchApi<Partial<LetterboxdExport>>('/letterboxd/export/read', {
    method: 'POST',
    body: JSON.stringify({ files: encoded }),
    timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
  });
  return { watchlist: exported.watchlist ?? [], watched: exported.watched ?? [] };
}
