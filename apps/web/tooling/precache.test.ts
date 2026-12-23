import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { INVITATION_DOCUMENTS } from './invitationDocuments';
import { launchScreenFiles } from './launchScreens';
import { NOT_FOUND_DOCUMENT } from './notFoundDocument';
import { PRECACHE_IGNORES, chunkFileName } from './precache';

const precached = (file: string) =>
  !PRECACHE_IGNORES.some((pattern) => path.matchesGlob(file, pattern));

describe('chunkFileName', () => {
  it('names the telemetry chunks after their vendor, so the precache can leave them out', () => {
    expect(
      chunkFileName({ facadeModuleId: '/repo/node_modules/@sentry/react/build/esm/index.js' })
    ).toBe('assets/sentry-[hash].js');
    expect(
      chunkFileName({
        facadeModuleId:
          'C:\\repo\\node_modules\\.pnpm\\posthog-js@1.0.0\\node_modules\\posthog-js\\dist\\module.js',
      })
    ).toBe('assets/posthog-[hash].js');
  });

  it('gives the Sentry entry point the vendor name, so the slimmed SDK chunk stays out of the precache', () => {
    expect(
      chunkFileName({ facadeModuleId: '/repo/apps/web/src/shared/observability/sentrySdk.ts' })
    ).toBe('assets/sentry-[hash].js');
    expect(
      chunkFileName({
        facadeModuleId: 'C:\\repo\\apps\\web\\src\\shared\\observability\\sentrySdk.ts',
      })
    ).toBe('assets/sentry-[hash].js');
  });

  it('keeps the usual name for every other chunk', () => {
    expect(chunkFileName({ facadeModuleId: '/repo/apps/web/src/app/pages/HomePage.tsx' })).toBe(
      'assets/[name]-[hash].js'
    );
    expect(chunkFileName({ facadeModuleId: null })).toBe('assets/[name]-[hash].js');
  });
});

describe('PRECACHE_IGNORES', () => {
  it('leaves out the character portraits, fetched only when an avatar shows one', () => {
    expect(precached('avatars/characters/sheriff.svg')).toBe(false);
    expect(precached('favicon.svg')).toBe(true);
  });

  it('leaves out telemetry, the share image and the release notes', () => {
    for (const file of [
      'assets/sentry-AbC12345.js',
      'assets/posthog-AbC12345.js',
      'assets/ReleaseNotesPage-ClSfBtTp.js',
      'assets/ReleaseNotesPage-B1c2D3e4.css',
      'og-image.png',
    ]) {
      expect(precached(file), file).toBe(false);
    }
  });

  it('leaves out the invitation documents, which only Hosting serves', () => {
    expect(INVITATION_DOCUMENTS.length).toBeGreaterThan(0);
    for (const { fileName } of INVITATION_DOCUMENTS) {
      expect(precached(fileName), fileName).toBe(false);
    }
  });

  it('leaves out the launch screens, which iOS reads once when the app is added to the home screen', () => {
    for (const { fileName } of launchScreenFiles()) {
      expect(precached(fileName), fileName).toBe(false);
    }
  });

  it('leaves out the 404 document, a copy of the shell that only Hosting serves', () => {
    expect(precached(NOT_FOUND_DOCUMENT)).toBe(false);
  });

  it('leaves out the dark logo, which only the emails show', () => {
    expect(precached('icons/clap-dark-192x192.png')).toBe(false);
  });

  it('keeps what the application needs offline, both locales included', () => {
    for (const file of [
      'index.html',
      'assets/i18n-fr-Dcw1Pgee.js',
      'assets/i18n-en-fZeYRtel.js',
      'assets/App-Yv7It8Ow.js',
      'assets/HomePage-CJF7KFts.js',
      'icons/clap-192x192.png',
      'favicon.svg',
    ]) {
      expect(precached(file), file).toBe(true);
    }
  });
});
