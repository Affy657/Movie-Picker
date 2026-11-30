import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider } from '@/shared/i18n';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import type { ImposedTheme } from '@/features/events/lib/imposedTheme';
import ImposedThemeField from './ImposedThemeField';

function Harness({
  initial = null,
  disabled = false,
}: Readonly<{ initial?: ImposedTheme | null; disabled?: boolean }>) {
  const [theme, setTheme] = useState<ImposedTheme | null>(initial);
  return (
    <LocaleProvider>
      <ImposedThemeField value={theme} onChange={setTheme} disabled={disabled} />
      <p data-testid="theme">{JSON.stringify(theme)}</p>
    </LocaleProvider>
  );
}

const imposed = () => JSON.parse(screen.getByTestId('theme').textContent ?? 'null');

describe('ImposedThemeField', () => {
  afterEach(() => {
    localStorage.removeItem('moviepicker-locale');
  });

  it('reads « Aucun » until the host sets a theme, then its summary', () => {
    stubMatchMedia(false);
    const { unmount } = render(<Harness />);

    expect(screen.getByRole('button', { name: /thème imposé.*aucun/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    unmount();

    render(<Harness initial={{ genreIds: [27, 53], yearFrom: 1980, yearTo: 1989 }} />);

    expect(
      screen.getByRole('button', { name: /horreur ou thriller, années 80/i })
    ).toBeInTheDocument();
  });

  it('sets genres and a decade once the host validates', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    const genres = screen.getByRole('group', { name: 'Genres, 3 au plus' });
    await user.click(within(genres).getByRole('button', { name: 'Horreur' }));
    await user.click(within(genres).getByRole('button', { name: 'Thriller' }));
    await user.click(
      within(screen.getByRole('group', { name: 'Période' })).getByRole('button', { name: '80' })
    );

    expect(imposed()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Valider' }));

    expect(imposed()).toEqual({ genreIds: [27, 53], yearFrom: 1980, yearTo: 1989 });
    expect(screen.queryByRole('group', { name: 'Genres, 3 au plus' })).not.toBeInTheDocument();
  });

  it('stops at three genres', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={{ genreIds: [27, 53, 35], yearFrom: null, yearTo: null }} />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    const genres = screen.getByRole('group', { name: 'Genres, 3 au plus' });

    expect(within(genres).getByRole('button', { name: 'Western' })).toBeDisabled();
    expect(within(genres).getByRole('button', { name: 'Comédie' })).toBeEnabled();
  });

  it('takes a free range of years and refuses one in the wrong order', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.type(screen.getByLabelText('De'), '2005');
    await user.type(screen.getByLabelText('À'), '1995');

    expect(screen.getByRole('alert')).toHaveTextContent('la première avant la seconde');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();

    await user.clear(screen.getByLabelText('De'));
    await user.type(screen.getByLabelText('De'), '1995');
    await user.clear(screen.getByLabelText('À'));
    await user.type(screen.getByLabelText('À'), '2005');
    await user.click(screen.getByRole('button', { name: 'Valider' }));

    expect(imposed()).toEqual({ genreIds: [], yearFrom: 1995, yearTo: 2005 });
  });

  it('lifts the whole theme', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={{ genreIds: [37], yearFrom: null, yearTo: null }} />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.click(screen.getByRole('button', { name: 'Tout retirer' }));

    expect(imposed()).toBeNull();
  });

  it('opens a sheet on a phone', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    const sheet = screen.getByRole('dialog', { name: 'Thème imposé' });
    await user.click(within(sheet).getByRole('button', { name: 'Western' }));
    await user.click(within(sheet).getByRole('button', { name: 'Valider' }));

    expect(imposed()).toEqual({ genreIds: [37], yearFrom: null, yearTo: null });
  });

  it('cannot be changed once locked', () => {
    stubMatchMedia(false);
    render(<Harness initial={{ genreIds: [37], yearFrom: null, yearTo: null }} disabled />);

    expect(screen.getByRole('button', { name: /thème imposé.*western/i })).toBeDisabled();
  });
});
