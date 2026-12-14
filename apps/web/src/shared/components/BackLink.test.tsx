import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import { recordCurrentPage } from '@/shared/navigation/pageTrail';
import BackLink from '@/shared/components/BackLink';
import styles from '@/shared/components/BackLink.module.css';

describe('BackLink', () => {
  it('renders a link back to a route, its label nudged as capitals without descender', () => {
    render(
      <MemoryRouter>
        <BackLink to="/my-events">Mes soirées</BackLink>
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'Mes soirées' });
    expect(link).toHaveAttribute('href', '/my-events');
    expect(link.className).toContain(styles.root);
    expect(screen.getByText('Mes soirées').className.split(' ').sort()).toEqual(
      [styles.label, styles.labelCaps].sort()
    );
  });

  it('sits on a dark scrim when it lies over a poster', () => {
    render(
      <MemoryRouter>
        <BackLink to="/groupes" tone="onPoster">
          Mes groupes
        </BackLink>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Mes groupes' }).className).toContain(styles.onPoster);
  });

  it('renders a button that goes back in history when it has no route', async () => {
    const onClick = vi.fn();
    render(<BackLink onClick={onClick}>Retour</BackLink>);

    await userEvent.click(screen.getByRole('button', { name: 'Retour' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Retour').className.split(' ').sort()).toEqual(
      [styles.label, styles.labelCaps].sort()
    );
  });

  it('keeps the class of its caller for placement and nudges a label with a descender less', () => {
    render(
      <MemoryRouter>
        <BackLink to="/settings" className="placed">
          Ma page
        </BackLink>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Ma page' }).className).toContain('placed');
    expect(screen.getByText('Ma page').className).toBe(styles.label);
  });

  describe('when the tab came from another page', () => {
    afterEach(() => {
      sessionStorage.clear();
      globalThis.history.replaceState(null, '', '/');
    });

    it('names that page and goes back to it instead of the parent route', async () => {
      globalThis.history.replaceState({ idx: 0 }, '', '/films/movie/1');
      document.title = 'Inception (2010) | Movie Picker';
      recordCurrentPage();
      globalThis.history.replaceState({ idx: 1 }, '', '/listes/l1');

      render(
        <LocaleProvider>
          <MemoryRouter initialEntries={['/films/movie/1', '/listes/l1']} initialIndex={1}>
            <Routes>
              <Route path="/films/movie/1" element={<p>Fiche du film</p>} />
              <Route path="/listes/l1" element={<BackLink to="/listes">Mes listes</BackLink>} />
            </Routes>
          </MemoryRouter>
        </LocaleProvider>
      );

      await userEvent.click(screen.getByRole('button', { name: 'Inception (2010)' }));
      expect(screen.getByText('Fiche du film')).toBeInTheDocument();
    });

    it('keeps the parent route when the previous page has no title of its own', () => {
      globalThis.history.replaceState({ idx: 0 }, '', '/somewhere');
      document.title = 'Movie Picker';
      recordCurrentPage();
      globalThis.history.replaceState({ idx: 1 }, '', '/listes/l1');

      render(
        <LocaleProvider>
          <MemoryRouter initialEntries={['/listes/l1']}>
            <BackLink to="/listes">Mes listes</BackLink>
          </MemoryRouter>
        </LocaleProvider>
      );

      expect(screen.getByRole('link', { name: 'Mes listes' })).toHaveAttribute('href', '/listes');
    });
  });
});
