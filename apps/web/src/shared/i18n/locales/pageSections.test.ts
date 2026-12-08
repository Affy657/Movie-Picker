import { describe, expect, it } from 'vitest';
import { addPageSections, loadLocale, loadedLocale } from '@/shared/i18n/locales';
import { translate } from '@/shared/i18n/t';
import { techFr } from './techFr';
import { techEn } from './techEn';

describe('page sections', () => {
  it('leaves the texts of a page out of the language until the page brings them', async () => {
    await loadLocale('fr');

    expect(translate(loadedLocale('fr'), 'tech.summary.title')).toBe('tech.summary.title');
  });

  it('translates the texts of a page in the languages loaded before and after it', async () => {
    await loadLocale('fr');

    addPageSections({ fr: { tech: techFr }, en: { tech: techEn } });
    await loadLocale('en');

    expect(translate(loadedLocale('fr'), 'tech.summary.title')).toBe(techFr.summary.title);
    expect(translate(loadedLocale('en'), 'tech.summary.title')).toBe(techEn.summary.title);
  });
});
