import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import BackLink from '@/shared/components/BackLink';
import { recordCurrentPage } from './pageTrail';
import { useBackDestination } from './useBackDestination';

function Back() {
  const back = useBackDestination({ to: '/', label: 'Accueil' });
  return <BackLink onClick={back.onClick}>{back.label}</BackLink>;
}

function renderBack() {
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={['/', '/films/movie/1']} initialIndex={1}>
        <Routes>
          <Route path="/" element={<p>Page d’accueil</p>} />
          <Route path="/films/movie/1" element={<Back />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>
  );
}

describe('useBackDestination', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.setItem('moviepicker-locale', 'fr');
  });
  afterEach(() => globalThis.history.replaceState(null, '', '/'));

  it('names the page it goes back to when the tab came from it', () => {
    globalThis.history.replaceState({ idx: 0 }, '', '/groupes/g1');
    document.title = 'Les copains | Movie Picker';
    recordCurrentPage();
    globalThis.history.replaceState({ idx: 1 }, '', '/films/movie/1');

    renderBack();

    expect(screen.getByRole('button', { name: 'Les copains' })).toBeInTheDocument();
  });

  it('falls back to the parent page, named, when the tab opened on this page', async () => {
    globalThis.history.replaceState({ idx: 0 }, '', '/films/movie/1');

    renderBack();
    await userEvent.click(screen.getByRole('button', { name: 'Accueil' }));

    expect(screen.getByText('Page d’accueil')).toBeInTheDocument();
  });
});
