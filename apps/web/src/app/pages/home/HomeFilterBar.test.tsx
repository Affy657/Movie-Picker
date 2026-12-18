import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { ROUTES } from '@/app/routes';
import HomeFilterBar from './HomeFilterBar';
import type { HomeFilters } from './homeFilters';

function renderBar(filters: HomeFilters, onChange = vi.fn()) {
  render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeFilterBar filters={filters} onChange={onChange} />
      </MemoryRouter>
    </AppTestProviders>
  );
  return onChange;
}

describe('HomeFilterBar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers one menu per family and a link to the sagas', () => {
    renderBar({});
    for (const name of ['Genres', 'Thèmes', 'Plateformes', 'Décennies']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Sagas' })).toHaveAttribute(
      'href',
      ROUTES.movieCollections
    );
  });

  it('adds the chosen genre to the current filters', async () => {
    const onChange = renderBar({ provider: 'netflix' });
    await userEvent.click(screen.getByRole('button', { name: 'Genres' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Horreur' }));
    expect(onChange).toHaveBeenCalledWith({ provider: 'netflix', genre: 27 });
  });

  it('replaces the genre when a theme is chosen', async () => {
    const onChange = renderBar({ genre: 27 });
    await userEvent.click(screen.getByRole('button', { name: 'Thèmes' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Zombies' }));
    expect(onChange).toHaveBeenCalledWith({ theme: 'zombies' });
  });

  it('shows an active filter as a chip that removes it', async () => {
    const onChange = renderBar({ genre: 27, decade: '1990' });
    expect(screen.queryByRole('button', { name: 'Décennies' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Années 90' }));
    expect(onChange).toHaveBeenCalledWith({ genre: 27 });
  });

  it('names each platform by its logo alone', async () => {
    const onChange = renderBar({});
    await userEvent.click(screen.getByRole('button', { name: 'Plateformes' }));
    expect(screen.queryByText('Netflix')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Netflix' }));
    expect(onChange).toHaveBeenCalledWith({ provider: 'netflix' });
  });

  it('opens the choices in a sheet on a phone', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    const onChange = renderBar({});
    await userEvent.click(screen.getByRole('button', { name: 'Plateformes' }));
    expect(screen.getByRole('dialog', { name: 'Plateformes' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Netflix' }));
    expect(onChange).toHaveBeenCalledWith({ provider: 'netflix' });
  });
});
