import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider } from '@/shared/i18n';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { QueryClientWrapper } from '@/test-utils/queryWrapper';
import { fetchPersonCredits, searchPeople } from '@/features/events/api/peopleApi';
import type { ImposedTheme } from '@/features/events/lib/imposedTheme';
import ImposedThemeField from './ImposedThemeField';

vi.mock('@/features/events/api/peopleApi', () => ({
  searchPeople: vi.fn(),
  fetchPersonCredits: vi.fn(),
}));

const carpenter = {
  id: 11770,
  name: 'John Carpenter',
  profileUrl: null,
  directs: true,
  knownFor: 'Halloween',
};

const credit = (id: number, title: string, year: string, mediaType: 'movie' | 'tv' = 'movie') => ({
  id,
  mediaType,
  title,
  year,
  posterPath: null,
  voteAverage: null,
  runtimeMinutes: null,
  watchProviders: null,
  tmdbWatchPageUrl: null,
  genreIds: [27],
});

const carpenterCredits = {
  person: carpenter,
  credits: [
    credit(1091, 'The Thing', '1982'),
    credit(948, 'Halloween', '1978'),
    credit(4194, 'Body Bags', '1993', 'tv'),
  ],
};

const theme = (patch: Partial<ImposedTheme>): ImposedTheme => ({
  genreIds: [],
  yearFrom: null,
  yearTo: null,
  person: null,
  ...patch,
});

function Harness({
  initial = null,
  disabled = false,
}: Readonly<{ initial?: ImposedTheme | null; disabled?: boolean }>) {
  const [value, setValue] = useState<ImposedTheme | null>(initial);
  return (
    <QueryClientWrapper>
      <LocaleProvider>
        <ImposedThemeField value={value} onChange={setValue} disabled={disabled} />
        <p data-testid="theme">{JSON.stringify(value)}</p>
      </LocaleProvider>
    </QueryClientWrapper>
  );
}

const imposed = () => JSON.parse(screen.getByTestId('theme').textContent ?? 'null');

describe('ImposedThemeField', () => {
  beforeEach(() => {
    vi.mocked(searchPeople).mockResolvedValue([carpenter]);
    vi.mocked(fetchPersonCredits).mockResolvedValue(carpenterCredits);
  });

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

    render(<Harness initial={theme({ genreIds: [27, 53], yearFrom: 1980, yearTo: 1989 })} />);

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

    expect(imposed()).toEqual(theme({ genreIds: [27, 53], yearFrom: 1980, yearTo: 1989 }));
    expect(screen.queryByRole('group', { name: 'Genres, 3 au plus' })).not.toBeInTheDocument();
  });

  it('stops at three genres', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={theme({ genreIds: [27, 53, 35] })} />);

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

    expect(imposed()).toEqual(theme({ yearFrom: 1995, yearTo: 2005 }));
  });

  it('lifts the whole theme', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={theme({ genreIds: [37] })} />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.click(screen.getByRole('button', { name: 'Tout retirer' }));

    expect(imposed()).toBeNull();
  });

  it('opens in place on a phone too, never in a sheet over the sheet', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /thème imposé/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await user.click(screen.getByRole('button', { name: 'Western' }));
    await user.click(screen.getByRole('button', { name: 'Valider' }));

    expect(imposed()).toEqual(theme({ genreIds: [37] }));
    expect(screen.queryByRole('button', { name: 'Valider' })).not.toBeInTheDocument();
  });

  it('closes on Escape without closing the window around it, and gives the focus back', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness />);
    const chip = screen.getByRole('button', { name: /thème imposé/i });

    await user.click(chip);
    await user.click(screen.getByRole('button', { name: 'Western' }));
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    screen.getByRole('button', { name: 'Western' }).dispatchEvent(escape);

    expect(escape.defaultPrevented).toBe(true);
    expect(await screen.findByRole('button', { name: /thème imposé/i })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Valider' })).not.toBeInTheDocument();
    expect(imposed()).toBeNull();
  });

  it('says what it is for', () => {
    stubMatchMedia(false);
    render(<Harness />);

    expect(screen.getByText('Genres, période, acteur ou réalisateur')).toBeInTheDocument();
  });

  it('cannot be changed once locked', () => {
    stubMatchMedia(false);
    render(<Harness initial={theme({ genreIds: [37] })} disabled />);

    expect(screen.getByRole('button', { name: /thème imposé.*western/i })).toBeDisabled();
  });

  it('imposes a person found by name and counts the films that fit', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={theme({ genreIds: [27] })} />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.type(screen.getByRole('searchbox', { name: 'Acteur ou réalisateur' }), 'carpen');
    await user.click(await screen.findByRole('button', { name: /John Carpenter/ }));

    expect(await screen.findByText('2 films passent le thème')).toBeInTheDocument();
    expect(searchPeople).toHaveBeenCalledWith('carpen', expect.anything());

    await user.click(screen.getByRole('button', { name: 'Valider' }));

    expect(imposed().person).toEqual({
      id: 11770,
      name: 'John Carpenter',
      profileUrl: null,
      directs: true,
      movieIds: [1091, 948],
      seriesIds: [4194],
    });
  });

  it('refuses a person none of whose films fit the theme', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(<Harness initial={theme({ genreIds: [35] })} />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.type(screen.getByRole('searchbox', { name: 'Acteur ou réalisateur' }), 'carpen');
    await user.click(await screen.findByRole('button', { name: /John Carpenter/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Aucun film de John Carpenter ne passe ce thème'
    );
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
  });

  it('says when nobody matches the name', async () => {
    stubMatchMedia(false);
    vi.mocked(searchPeople).mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.type(screen.getByRole('searchbox', { name: 'Acteur ou réalisateur' }), 'zzzz');

    expect(await screen.findByText('Aucune personne trouvée.')).toBeInTheDocument();
  });

  it('lifts the imposed person', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    render(
      <Harness
        initial={theme({
          person: { ...carpenter, movieIds: [1091], seriesIds: [] },
        })}
      />
    );

    expect(
      screen.getByRole('button', { name: /thème imposé.*de john carpenter/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /thème imposé/i }));
    await user.click(screen.getByRole('button', { name: 'Retirer John Carpenter' }));
    await user.click(screen.getByRole('button', { name: 'Valider' }));

    expect(imposed()).toBeNull();
  });
});
