import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { previousPage, recordCurrentPage, trailLabel, watchPageTrail } from './pageTrail';

function visit(idx: number, path: string, title: string) {
  globalThis.history.replaceState({ idx }, '', path);
  document.title = title;
  recordCurrentPage();
}

describe('pageTrail', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    globalThis.history.replaceState(null, '', '/');
    document.title = '';
  });

  it('knows the page one step back in the history, with its path and title', () => {
    visit(0, '/', 'Movie Picker : choisir le film de la soirée, ensemble');
    visit(1, '/my-events', 'Mes soirées | Movie Picker');
    visit(2, '/films/movie/27205', 'Inception | Movie Picker');

    expect(previousPage()).toEqual({ path: '/my-events', title: 'Mes soirées | Movie Picker' });
  });

  it('has no previous page on the first page of the tab', () => {
    visit(0, '/e/soiree', 'Soirée chez Léa | Movie Picker');

    expect(previousPage()).toBeNull();
  });

  it('names a page by its title without the site name, and the home page Accueil', () => {
    expect(trailLabel({ path: '/my-events', title: 'Mes soirées | Movie Picker' }, 'Accueil')).toBe(
      'Mes soirées'
    );
    expect(trailLabel({ path: '/', title: 'Movie Picker : choisir le film' }, 'Accueil')).toBe(
      'Accueil'
    );
    expect(trailLabel({ path: '/statut', title: 'Movie Picker' }, 'Accueil')).toBeNull();
  });

  it('follows the title a page sets after the route has changed', async () => {
    const stop = watchPageTrail();
    globalThis.history.replaceState({ idx: 0 }, '', '/groupes');
    document.title = 'Mes groupes | Movie Picker';
    await Promise.resolve();
    globalThis.history.pushState({ idx: 1 }, '', '/groupes/g1');
    document.title = 'Les copains | Movie Picker';
    await Promise.resolve();
    stop();

    expect(previousPage()).toEqual({ path: '/groupes', title: 'Mes groupes | Movie Picker' });
  });
});
