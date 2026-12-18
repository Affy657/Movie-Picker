import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import {
  RAPID_TAP_WINDOW_MS,
  usePopcornOpen,
  usePopcornTap,
} from '@/shared/contexts/PopcornTapContext';
import PopcornHost from './PopcornHost';

const gameFails = vi.hoisted(() => ({ next: false }));

vi.mock('@/features/popcorn/PopcornGame', () => ({
  default: function FakeGame() {
    if (gameFails.next) throw new Error('jeu cassé');
    return (
      <>
        <p>Partie en cours</p>
        <Link to="/u/lea">Léa</Link>
      </>
    );
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Tapper() {
  const tap = usePopcornTap();
  return (
    <button type="button" onClick={() => tap()}>
      Logo
    </button>
  );
}

function Opener() {
  const open = usePopcornOpen();
  return (
    <button type="button" onClick={open}>
      Mini-jeu
    </button>
  );
}

function renderHost() {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <PopcornHost>
          <Tapper />
          <Opener />
        </PopcornHost>
      </LocaleProvider>
    </MemoryRouter>
  );
}

describe('PopcornHost', () => {
  it('opens the game after three quick taps and closes it on request', async () => {
    const user = userEvent.setup();
    renderHost();
    const logo = screen.getByRole('button', { name: 'Logo' });
    await user.click(logo);
    await user.click(logo);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(logo);
    expect(await screen.findByRole('dialog', { name: 'Pop-corn' })).toBeInTheDocument();
    expect(screen.getByText('Partie en cours')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /fermer/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the game with a single click on a visible entry point', async () => {
    const user = userEvent.setup();
    renderHost();
    await user.click(screen.getByRole('button', { name: 'Mini-jeu' }));
    expect(await screen.findByRole('dialog', { name: 'Pop-corn' })).toBeInTheDocument();
    expect(screen.getByText('Partie en cours')).toBeInTheDocument();
  });

  it('closes the game when a link in it leads to another page', async () => {
    const user = userEvent.setup();
    renderHost();
    await user.click(screen.getByRole('button', { name: 'Mini-jeu' }));
    await user.click(await screen.findByRole('link', { name: 'Léa' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the game closed when the taps are spread out', () => {
    vi.useFakeTimers();
    renderHost();
    const logo = screen.getByRole('button', { name: 'Logo' });
    for (let tap = 0; tap < 3; tap += 1) {
      act(() => logo.click());
      act(() => vi.advanceTimersByTime(RAPID_TAP_WINDOW_MS + 1));
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('leaves the page alone when the game breaks and lets it start again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    gameFails.next = true;
    const user = userEvent.setup();
    renderHost();
    const logo = screen.getByRole('button', { name: 'Logo' });
    await user.tripleClick(logo);
    expect(screen.queryByText('Partie en cours')).not.toBeInTheDocument();
    expect(logo).toBeInTheDocument();
    gameFails.next = false;
    await user.tripleClick(logo);
    expect(await screen.findByText('Partie en cours')).toBeInTheDocument();
  });
});
