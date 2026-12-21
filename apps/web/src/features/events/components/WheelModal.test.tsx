import type { ReactNode } from 'react';
import confetti from 'canvas-confetti';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import type { MovieData } from '@/shared/types/movie';
import { LocaleProvider } from '@/shared/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import buttonStyles from '@/shared/components/Button.module.css';
import WheelModal, { confettiPalettes } from './WheelModal';
import { removeVibrate, stubVibrate } from '@/test-utils/motion';

vi.mock('@/features/auth/contexts/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/contexts/AuthContext')>()),
  useRatingScale: () => 'ten',
}));

vi.mock('canvas-confetti', () => ({
  default: Object.assign(vi.fn(), {
    create: vi.fn(() => vi.fn()),
  }),
}));
const sound = vi.hoisted(() => {
  const fake = {
    enabled: true,
    opened: true,
    get active() {
      return fake.enabled && fake.opened;
    },
    setEnabled: vi.fn((enabled: boolean) => {
      fake.enabled = enabled;
      if (enabled) fake.opened = true;
    }),
    unlock: vi.fn(),
    tick: vi.fn(),
    fanfare: vi.fn(),
  };
  return fake;
});
vi.mock('@/features/events/lib/wheelSound', () => ({ wheelSound: sound }));
vi.mock('./SpinningWheel', () => ({
  default: ({
    onDone,
    onStop,
    onSliceChange,
    weights,
    durationMs,
  }: {
    onDone: () => void;
    onStop?: () => void;
    onSliceChange?: (speed: number) => void;
    weights?: readonly number[];
    durationMs?: number;
  }) => (
    <>
      <button
        data-testid="spin-done-trigger"
        data-weights={weights?.join(',')}
        data-duration={durationMs}
        onClick={onDone}
      >
        Fin de roue
      </button>
      <button data-testid="spin-stop-trigger" onClick={onStop}>
        Roue arrêtée
      </button>
      <button data-testid="spin-slice-trigger" onClick={() => onSliceChange?.(0.6)}>
        Part suivante
      </button>
    </>
  ),
  WHEEL_SEGMENT_TOKENS: [],
}));
vi.mock('@/features/movies/components/WatchProviderChips', () => ({
  default: ({ providers }: { providers: unknown[] }) => (
    <div data-testid="provider-chips">{providers.length} providers</div>
  ),
}));

vi.mock('@/features/movies/components/TriggerWarnings', () => ({
  default: ({ tmdbId, mediaType }: { tmdbId: number; mediaType: string }) => (
    <div data-testid="trigger-warnings">
      {tmdbId} {mediaType}
    </div>
  ),
}));

const baseMovie: MovieData = {
  id: 'm1',
  eventId: 'e1',
  participantId: 'p1',
  tmdbId: 1,
  title: 'Interstellar',
  year: '2014',
  posterPath: null,
  proposerPseudo: 'Alice',
  score: 0,
  up: 0,
  down: 0,
};

const alien: MovieData = { ...baseMovie, id: 'm2', tmdbId: 2, title: 'Alien', year: '1979' };

const movies: MovieData[] = [baseMovie, alien];

function wrap(ui: ReactNode) {
  return render(<LocaleProvider>{ui}</LocaleProvider>);
}

function wheelDialog(): HTMLDialogElement {
  const dialog = document.querySelector('dialog');
  if (!dialog) throw new Error('No wheel dialog rendered');
  return dialog;
}

function clickBackdrop(dialog: HTMLDialogElement) {
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 100, y: 100, width: 300, height: 300 })
  );
  fireEvent.pointerDown(dialog, { clientX: 20, clientY: 20 });
  fireEvent.click(dialog, { clientX: 20, clientY: 20 });
}

function pressEscape(dialog: HTMLDialogElement) {
  const cancel = new Event('cancel', { cancelable: true });
  dialog.dispatchEvent(cancel);
  if (!cancel.defaultPrevented) dialog.close();
}

describe('WheelModal', () => {
  it('hands the slice weights to the wheel', () => {
    wrap(
      <WheelModal
        open
        movies={[baseMovie, { ...baseMovie, id: 'm2' }]}
        weights={[5, 1]}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('spin-done-trigger')).toHaveAttribute('data-weights', '5,1');
  });

  it('reveals the only movie of the draw at once, instead of spinning a wheel of one slice', () => {
    const onSpinComplete = vi.fn();
    wrap(
      <WheelModal
        open
        movies={[baseMovie]}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onSpinComplete={onSpinComplete}
      />
    );

    expect(screen.queryByTestId('spin-done-trigger')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /film sélectionné/i })).toBeInTheDocument();
    expect(onSpinComplete).toHaveBeenCalledOnce();
  });

  it('moves the focus onto the result once the wheel stops', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByRole('heading', { name: /film sélectionné/i })).toHaveFocus();
  });

  it('spins for the time it is given', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        spinDurationMs={3200}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('spin-done-trigger')).toHaveAttribute('data-duration', '3200');
  });

  it('never writes a chance, even on a draw weighted by votes', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        weights={[1, 2]}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    expect(document.body).not.toHaveTextContent('%');
  });

  it('names the winner under the wheel as soon as it stops, before the reveal', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={1}
        winner={alien}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Tirage en cours…')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('spin-stop-trigger'));

    expect(screen.queryByText('Tirage en cours…')).not.toBeInTheDocument();
    expect(screen.getByText('Alien', { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /film sélectionné/i })).not.toBeInTheDocument();
  });

  it('opens on the draw status rather than on the sound button', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Tirage en cours…')).toHaveFocus();
  });

  it('clicks at each slice and plays the fanfare when the wheel stops', () => {
    sound.tick.mockClear();
    sound.fanfare.mockClear();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('spin-slice-trigger'));
    expect(sound.tick).toHaveBeenCalledWith(0.6);
    expect(sound.fanfare).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('spin-stop-trigger'));
    expect(sound.fanfare).toHaveBeenCalledOnce();
  });

  it.each([
    { spunHere: true, slice: [4], stop: [[12, 60, 18]] },
    { spunHere: false, slice: [], stop: [] },
  ])(
    'buzzes at each slice and at the stop only for the one who spun (spun here: $spunHere)',
    ({ spunHere, slice, stop }) => {
      const vibrate = stubVibrate();
      wrap(
        <WheelModal
          open
          movies={movies}
          winnerIndex={0}
          winner={baseMovie}
          wheelKey={1}
          onClose={vi.fn()}
          spunHere={spunHere}
        />
      );

      fireEvent.click(screen.getByTestId('spin-slice-trigger'));
      expect(vibrate.mock.calls.map(([pattern]) => pattern)).toEqual(slice);

      vibrate.mockClear();
      fireEvent.click(screen.getByTestId('spin-stop-trigger'));
      expect(vibrate.mock.calls.map(([pattern]) => pattern)).toEqual(stop);
      removeVibrate();
    }
  );

  it('turns the sound off and back on from the wheel', () => {
    sound.enabled = true;
    sound.opened = true;
    sound.setEnabled.mockClear();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    const toggle = screen.getByRole('button', { name: 'Son' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggle);
    expect(sound.setEnabled).toHaveBeenLastCalledWith(false);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(sound.setEnabled).toHaveBeenLastCalledWith(true);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the sound off where it never opened, and turns it on at the first press', () => {
    sound.enabled = true;
    sound.opened = false;
    sound.setEnabled.mockClear();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    const toggle = screen.getByRole('button', { name: 'Son' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(sound.setEnabled).toHaveBeenLastCalledWith(true);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('puts the focus back on the draw status when the next draw starts', () => {
    const props = {
      open: true,
      movies,
      winnerIndex: 0,
      winner: baseMovie,
      onClose: vi.fn(),
    };
    const { rerender } = wrap(<WheelModal {...props} wheelKey={1} />);
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.queryByText('Tirage en cours…')).not.toBeInTheDocument();

    rerender(
      <LocaleProvider>
        <WheelModal {...props} wheelKey={2} />
      </LocaleProvider>
    );

    expect(screen.getByText('Tirage en cours…')).toHaveFocus();
  });

  it('lists the films in the draw for screen readers, since the wheel is a drawing', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual(movies.map((movie) => movie.title));
  });

  it('cannot be dismissed while the wheel spins, so the winner is not announced early', () => {
    const onClose = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={onClose}
      />
    );
    const dialog = wheelDialog();

    pressEscape(dialog);
    clickBackdrop(dialog);

    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('shows the wheel again when the browser closes it anyway during the spin', () => {
    const onClose = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={onClose}
      />
    );
    const dialog = wheelDialog();

    dialog.close();

    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('closes once, on Escape or on the backdrop, when the winner is shown', () => {
    const onClose = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    clickBackdrop(wheelDialog());
    expect(onClose).toHaveBeenCalledOnce();

    pressEscape(wheelDialog());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("affiche le titre 'Tirage en cours' tant que la roue tourne", () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText(/tirage en cours/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /c’est parti/i })).not.toBeInTheDocument();
  });

  it('affiche le titre gagnant et le film apres la fin de la roue', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.getByText(/film sélectionné/i)).toBeInTheDocument();
    expect(screen.getByText('Interstellar')).toBeInTheDocument();
    expect(screen.getByText('2014')).toBeInTheDocument();
  });

  it('gives the runtime and the TMDB rating of the drawn movie next to its year, on the reader scale', () => {
    const drawn: MovieData = { ...baseMovie, runtimeMinutes: 169, voteAverage: 8.4 };
    wrap(
      <WheelModal
        open
        movies={[drawn, alien]}
        winnerIndex={0}
        winner={drawn}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.getByTitle('Durée du film')).toHaveTextContent('2h49');
    expect(screen.getByTitle('Note moyenne TMDB (indicatif)')).toHaveTextContent('8,4/10');
  });

  it('gives the Letterboxd rating of the drawn movie when the night shows Letterboxd ratings', () => {
    const drawn: MovieData = { ...baseMovie, tmdbId: 157336, voteAverage: 8.4 };
    const client = new QueryClient();
    client.setQueryData(queryKeys.movies.letterboxdRating(157336), {
      average: 4.4,
      count: 1000,
      url: 'https://letterboxd.com/film/interstellar/',
    });
    render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <WheelModal
            open
            movies={[drawn, alien]}
            winnerIndex={0}
            winner={drawn}
            wheelKey={1}
            onClose={vi.fn()}
            letterboxdRatings
          />
        </LocaleProvider>
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByTitle('Note moyenne Letterboxd')).toHaveTextContent('8,8/10');
    expect(screen.queryByTitle('Note moyenne TMDB (indicatif)')).toBeNull();
  });

  it('leaves out the facts TMDB does not know', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.queryByTitle('Durée du film')).toBeNull();
    expect(screen.queryByTitle('Note moyenne TMDB (indicatif)')).toBeNull();
  });

  it('appelle onClose quand on clique sur le bouton de fermeture', () => {
    const onClose = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    fireEvent.click(screen.getByRole('button', { name: /c’est parti/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows the trigger warnings of the winner once it is revealed', () => {
    const series: MovieData = { ...alien, mediaType: 'tv' };
    wrap(
      <WheelModal
        open
        movies={[baseMovie, series]}
        winnerIndex={1}
        winner={series}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByTestId('trigger-warnings')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByTestId('trigger-warnings')).toHaveTextContent('2 tv');
  });

  it('affiche les plateformes streaming si watchProviders present', () => {
    const movieWithProviders: MovieData = {
      ...baseMovie,
      watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
    };
    wrap(
      <WheelModal
        open
        movies={[movieWithProviders, alien]}
        winnerIndex={0}
        winner={movieWithProviders}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.getByTestId('provider-chips')).toBeInTheDocument();
  });

  it('n’affiche pas les chips si watchProviders absent', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.queryByTestId('provider-chips')).not.toBeInTheDocument();
  });

  it('makes the next draw the primary action as long as a slot remains', () => {
    const onRelaunch = vi.fn();
    const onClose = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={onClose}
        onRelaunch={onRelaunch}
        winnerCount={3}
        remainingDraws={2}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByRole('heading', { name: /film 1 sur 3 sélectionné/i })).toBeInTheDocument();
    expect(screen.getByText(/encore 2 films à tirer/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /c’est parti/i })).not.toBeInTheDocument();

    const finishHere = screen.getByRole('button', { name: /terminer ici/i });
    expect(finishHere).not.toHaveClass(buttonStyles.ghost!);
    fireEvent.click(finishHere);
    expect(onClose).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: /tirer le suivant/i }));
    expect(onRelaunch).toHaveBeenCalledOnce();
  });

  it('shows inside the modal why the next draw failed, instead of behind the backdrop', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onRelaunch={vi.fn()}
        relaunchError="Tirage impossible"
        winnerCount={3}
        remainingDraws={2}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Tirage impossible');
    expect(wheelDialog()).toContainElement(alert);
  });

  it('shows the next draw as pending and refuses a second click while it is requested', () => {
    const onRelaunch = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onRelaunch={onRelaunch}
        relaunching
        winnerCount={3}
        remainingDraws={2}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    const relaunchButton = screen.getByRole('button', { name: /tirer le suivant/i });
    expect(relaunchButton).toHaveAttribute('aria-busy', 'true');
    expect(relaunchButton).toBeDisabled();
    fireEvent.click(relaunchButton);
    expect(onRelaunch).not.toHaveBeenCalled();
  });

  it('shows no alert while the next draw has not failed', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onRelaunch={vi.fn()}
        relaunchError={null}
        winnerCount={3}
        remainingDraws={2}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it(`goes back to "Let’s go" without a possible rerun`, () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        winnerCount={3}
        remainingDraws={0}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByRole('heading', { name: /film 3 sur 3 sélectionné/i })).toBeInTheDocument();
    expect(screen.queryByText(/à tirer/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tirer le suivant/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /c’est parti/i })).toBeInTheDocument();
  });

  it('keeps the title simple for a single-winner movie night', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(screen.getByRole('heading', { name: /^film sélectionné/i })).toBeInTheDocument();
  });

  it('remet l’etat a spinning quand wheelKey change', () => {
    const { rerender } = wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(screen.getByText(/film sélectionné/i)).toBeInTheDocument();

    rerender(
      <LocaleProvider>
        <WheelModal
          open
          movies={movies}
          winnerIndex={0}
          winner={baseMovie}
          wheelKey={2}
          onClose={vi.fn()}
        />
      </LocaleProvider>
    );
    expect(screen.getByText(/tirage en cours/i)).toBeInTheDocument();
  });

  it('names each wheel after its own title, even with two on the page', () => {
    wrap(
      <>
        <WheelModal
          open
          movies={movies}
          winnerIndex={0}
          winner={baseMovie}
          wheelKey={1}
          onClose={vi.fn()}
        />
        <WheelModal
          open
          movies={movies}
          winnerIndex={0}
          winner={baseMovie}
          wheelKey={1}
          onClose={vi.fn()}
          skipSpin
        />
      </>
    );

    const [spinning, revealed] = Array.from(document.querySelectorAll('dialog'));
    expect(spinning).toHaveAccessibleName(/tirage en cours/i);
    expect(revealed).toHaveAccessibleName(/choisi par l.hôte/i);
  });

  it('skipSpin: reveals the winner straight away with the "picked by the host" title', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        skipSpin
      />
    );
    expect(screen.queryByText(/tirage en cours/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('spin-done-trigger')).not.toBeInTheDocument();
    expect(screen.getByText(/choisi par l.hôte/i)).toBeInTheDocument();
    expect(screen.getByText('Interstellar')).toBeInTheDocument();
  });

  it('calls onSpinComplete at the end of the rotation', () => {
    const onSpinComplete = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onSpinComplete={onSpinComplete}
      />
    );
    expect(onSpinComplete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    expect(onSpinComplete).toHaveBeenCalledOnce();
  });

  it('skipSpin : appelle onSpinComplete sans attendre la rotation', () => {
    const onSpinComplete = vi.fn();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onSpinComplete={onSpinComplete}
        skipSpin
      />
    );
    expect(onSpinComplete).toHaveBeenCalledOnce();
  });

  it('skipSpin : n’appelle onSpinComplete qu’une fois si le parent rerend', () => {
    const onSpinComplete = vi.fn();
    const { rerender } = wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
        onSpinComplete={onSpinComplete}
        skipSpin
      />
    );
    expect(onSpinComplete).toHaveBeenCalledOnce();

    rerender(
      <LocaleProvider>
        <WheelModal
          open
          movies={movies}
          winnerIndex={0}
          winner={baseMovie}
          wheelKey={1}
          onClose={vi.fn()}
          onSpinComplete={() => onSpinComplete()}
          skipSpin
        />
      </LocaleProvider>
    );
    expect(onSpinComplete).toHaveBeenCalledOnce();
  });
});

describe('WheelModal and the Popover API', () => {
  type PopoverMethods = Partial<Pick<HTMLElement, 'showPopover' | 'hidePopover'>>;
  const popoverDescriptors = {
    showPopover: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'showPopover'),
    hidePopover: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidePopover'),
  };

  beforeEach(() => {
    const nativeMatches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function matchesWithoutPopover(
      this: Element,
      selector: string
    ) {
      if (selector.includes(':popover-open')) {
        throw new DOMException('The string did not match the expected pattern.', 'SyntaxError');
      }
      return nativeMatches.call(this, selector);
    });
    delete (HTMLElement.prototype as PopoverMethods).showPopover;
    delete (HTMLElement.prototype as PopoverMethods).hidePopover;
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    for (const [name, descriptor] of Object.entries(popoverDescriptors)) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
      else Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  });

  it('opens the wheel and reveals the winner without crashing the page on Safari before 17', () => {
    const { unmount } = wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    expect(wheelDialog()).toHaveAttribute('open');

    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    act(() => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(5000);
    });

    expect(screen.getByRole('heading', { name: /film sélectionné/i })).toBeInTheDocument();
    expect(() => unmount()).not.toThrow();
  });

  it('announces the drawn movie to screen readers only once the wheel has stopped', () => {
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );
    const announcement = wheelDialog().querySelector('output');
    expect(announcement).toBeEmptyDOMElement();

    fireEvent.click(screen.getByTestId('spin-done-trigger'));

    expect(wheelDialog().querySelector('output')).toBe(announcement);
    expect(announcement).toHaveTextContent('Film tiré : Interstellar');
  });

  it('asks canvas-confetti to stay still when the reader prefers reduced motion', () => {
    vi.mocked(confetti.create).mockClear();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    act(() => {
      vi.advanceTimersToNextFrame();
    });

    expect(confetti.create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ disableForReducedMotion: true })
    );
  });

  it('draws the confetti inside the modal on Safari before 17, where no popover can rise above it', () => {
    vi.mocked(confetti.create).mockClear();
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    act(() => {
      vi.advanceTimersToNextFrame();
    });

    const canvas = vi.mocked(confetti.create).mock.calls[0]?.[0];
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);
    expect(wheelDialog()).toContainElement(canvas as HTMLCanvasElement);
  });

  it('still raises the confetti above the modal where the Popover API exists', () => {
    const showPopover = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: showPopover,
    });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
      configurable: true,
      value: vi.fn(),
    });
    vi.mocked(Element.prototype.matches).mockImplementation(() => false);
    wrap(
      <WheelModal
        open
        movies={movies}
        winnerIndex={0}
        winner={baseMovie}
        wheelKey={1}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('spin-done-trigger'));
    act(() => {
      vi.advanceTimersToNextFrame();
    });

    expect(showPopover).toHaveBeenCalledOnce();
  });
});

describe('confettiPalettes', () => {
  it('splits the wheel colours between the two side bursts', () => {
    const colors = Array.from({ length: 12 }, (_, index) => `c${index}`);
    expect(confettiPalettes(colors)).toEqual({
      burst: colors,
      left: colors.slice(0, 6),
      right: colors.slice(6),
    });
  });

  it('never hands an empty palette to a side burst', () => {
    expect(confettiPalettes(['a'])).toEqual({ burst: ['a'], left: ['a'], right: ['a'] });
    expect(confettiPalettes(['a', 'b', 'c'])).toEqual({
      burst: ['a', 'b', 'c'],
      left: ['a', 'b'],
      right: ['c'],
    });
  });

  it('lets canvas-confetti pick its own colours when no token resolves', () => {
    expect(confettiPalettes([])).toEqual({ burst: undefined, left: undefined, right: undefined });
  });
});
