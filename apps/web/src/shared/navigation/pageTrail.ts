import { APP_DOCUMENT_TITLE } from '@/shared/hooks/useDocumentTitle';

export type TrailPage = { path: string; title: string };

const STORAGE_KEY = 'mp.page-trail';
const TITLE_SUFFIX = ` | ${APP_DOCUMENT_TITLE}`;
const HOME_PATH = '/';

function historyIndex(): number | null {
  const state: unknown = globalThis.history?.state;
  if (typeof state !== 'object' || state === null || !('idx' in state)) return null;
  return typeof state.idx === 'number' ? state.idx : null;
}

function readTrail(): Record<string, TrailPage> {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    return typeof stored === 'object' && stored !== null
      ? (stored as Record<string, TrailPage>)
      : {};
  } catch {
    return {};
  }
}

export function recordCurrentPage(): void {
  const idx = historyIndex();
  if (idx === null) return;
  const trail = readTrail();
  trail[String(idx)] = { path: globalThis.location.pathname, title: document.title };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trail));
  } catch {
    return;
  }
}

export function previousPage(): TrailPage | null {
  const idx = historyIndex();
  if (idx === null || idx === 0) return null;
  return readTrail()[String(idx - 1)] ?? null;
}

export function trailLabel(page: TrailPage, homeLabel: string): string | null {
  if (page.path === HOME_PATH) return homeLabel;
  if (!page.title.endsWith(TITLE_SUFFIX)) return null;
  return page.title.slice(0, -TITLE_SUFFIX.length).trim() || null;
}

export function watchPageTrail(): () => void {
  recordCurrentPage();
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(recordCurrentPage);
  observer.observe(document.head, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}
