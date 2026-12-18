import { describe, expect, it, vi } from 'vitest';
import { addPageSections, loadLocale, loadedLocale } from '@/shared/i18n/locales';
import { translate } from '@/shared/i18n/t';
import { techFr } from './techFr';
import { techEn } from './techEn';
import { apiDocsEn } from './apiDocsEn';

describe('page sections', () => {
  it('leaves the texts of a page out of the language until the page brings them', async () => {
    await loadLocale('fr');

    expect(translate(loadedLocale('fr'), 'tech.hero.title')).toBe('tech.hero.title');
  });

  it('translates the texts of a page in the languages loaded before and after it', async () => {
    await loadLocale('fr');

    addPageSections({ fr: { tech: techFr }, en: { tech: techEn } });
    await loadLocale('en');

    expect(translate(loadedLocale('fr'), 'tech.hero.title')).toBe(techFr.hero.title);
    expect(translate(loadedLocale('en'), 'tech.hero.title')).toBe(techEn.hero.title);
  });

  it('keeps the texts of a page brought earlier when another page brings its own', async () => {
    vi.resetModules();
    const fresh = await import('@/shared/i18n/locales');

    fresh.addPageSections({ fr: { tech: techFr }, en: { tech: techEn } });
    fresh.addPageSections({ fr: { apiDocs: apiDocsEn }, en: { apiDocs: apiDocsEn } });
    await fresh.loadLocale('en');

    expect(translate(fresh.loadedLocale('en'), 'tech.hero.title')).toBe(techEn.hero.title);
    expect(translate(fresh.loadedLocale('en'), 'apiDocs.title')).toBe(apiDocsEn.title);
  });
});
