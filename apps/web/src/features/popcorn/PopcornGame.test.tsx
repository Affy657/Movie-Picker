import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { resetSessionHintMemoryForTests } from '@/features/auth/session-hint';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import { buildUserProfile } from '@/test-utils/userProfile';
import PopcornGame from './PopcornGame';
import PopcornScreen from './PopcornScreen';
import type { PopcornLabels } from './drawPopcornRun';
import { POPCORN_BEST_KEY } from './popcornBest';
import { startPopcornLoop, type PopcornResult } from './popcornLoop';
import type { PopcornPlayer, PopcornScores } from './popcornApi';
import { renderPopcornShareImage } from './popcornShare';
import { POPCORN_SKIN_KEY } from './popcornSkins';
import { createPopcornSound, POPCORN_MUSIC_KEY, POPCORN_SOUND_KEY } from './popcornSound';

vi.mock('./popcornLoop', () => ({ startPopcornLoop: vi.fn() }));
vi.mock('./popcornShare', () => ({
  POPCORN_SHARE_FILE: 'pop-corn.png',
  renderPopcornShareImage: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
}));

const loop = {
  press: vi.fn(),
  release: vi.fn(),
  drop: vi.fn(),
  togglePause: vi.fn(),
  pause: vi.fn(),
  setBest: vi.fn(),
  setRivals: vi.fn(),
  setSkin: vi.fn(),
  setLabels: vi.fn(),
  stop: vi.fn(),
};

const server = setupServer();

function player(overrides: Partial<PopcornPlayer>): PopcornPlayer {
  return {
    id: 'p1',
    displayName: 'Hugo',
    avatarId: 'bolt',
    avatarFrame: null,
    handle: null,
    accentColor: 'default',
    best: 0,
    weekBest: 0,
    isMe: false,
    ...overrides,
  };
}

const BOARD: PopcornScores = {
  week: '2026-12-07',
  players: [
    player({ id: 'me', displayName: 'Léa', best: 900, weekBest: 120, isMe: true }),
    player({
      id: 'hugo',
      displayName: 'Hugo',
      best: 4210,
      weekBest: 0,
      handle: 'hugo',
      avatarFrame: 'popcorn',
    }),
    player({ id: 'ines', displayName: 'Inès', best: 300, weekBest: 860 }),
  ],
};

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
afterAll(() => server.close());

beforeEach(() => {
  resetSessionHintMemoryForTests();
  localStorage.setItem('moviepicker-locale', 'fr');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.mocked(startPopcornLoop).mockReturnValue({
    state: {} as ReturnType<typeof startPopcornLoop>['state'],
    ...loop,
  });
  server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiErrorJson(401, 'unauthorized')));
});

afterEach(() => {
  server.resetHandlers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  localStorage.clear();
  resetSessionHintMemoryForTests();
});

function signIn(board: PopcornScores = BOARD) {
  localStorage.setItem('mp.session-hint', '1');
  const recorded: unknown[] = [];
  server.use(
    http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(buildUserProfile())),
    http.get(`${TEST_API_V1}/users/me/popcorn-scores`, () =>
      apiJson<'PopcornScoresResponse'>(board)
    ),
    http.post(`${TEST_API_V1}/users/me/popcorn-scores`, async ({ request }) => {
      recorded.push(await request.json());
      return apiJson<'PopcornScoresResponse'>(board);
    })
  );
  return recorded;
}

function renderGame() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/films']}>
        <PopcornGame />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function gameButton() {
  return screen.getByRole('button', { name: 'Jeu Pop-corn' });
}

function lastLoopOptions() {
  return vi.mocked(startPopcornLoop).mock.calls.at(-1)![0];
}

function labelsWith(best: string): PopcornLabels {
  return {
    best,
    start: 'Espace pour commencer',
    replay: 'Espace pour rejouer',
    resume: 'Espace pour reprendre',
    pause: 'Pause',
    over: 'Fin de la séance',
    newBest: 'Nouveau record',
    behindBest: (points) => `À ${points} points de votre record`,
    equalBest: 'Égal à votre record',
    streak: (multiplier) => `Série x${multiplier}`,
    passed: (name) => `Vous passez devant ${name}`,
    stages: { lobby: 'a', trailers: 'b', feature: 'c', finale: 'd', credits: 'e' },
    feature: (genre) => `Le film : ${genre}`,
    genres: {
      adventure: 'aventure',
      western: 'western',
      horror: 'horreur',
      scifi: 'science-fiction',
      saga: 'saga spatiale',
      pirates: 'pirates',
      dinosaurs: 'dinosaures',
      noir: 'film noir',
      romance: 'romance',
    },
    stats: {
      kernels: (count) => (count > 1 ? 'pop-corns' : 'pop-corn'),
      bestStreak: 'meilleure série',
      reached: 'partie atteinte',
    },
    bonuses: { vip: 'Ticket VIP', magnet: 'Aimant' },
    crawl: {
      intro: 'Il y a bien longtemps',
      episode: 'ÉPISODE XII',
      title: 'LE RETOUR',
      text: 'Un pot.',
    },
  };
}

function result(overrides: Partial<PopcornResult> = {}): PopcornResult {
  return {
    score: 42,
    seconds: 9,
    newBest: false,
    passed: null,
    ...overrides,
  };
}

describe('PopcornGame', () => {
  it('offers the touch controls on a screen without a mouse', () => {
    renderGame();
    expect(gameButton()).toHaveAttribute('data-autofocus');
    expect(gameButton()).toHaveAccessibleDescription(
      'Touchez pour sauter, maintenez pour aller plus haut, glissez vers le bas pour retomber.'
    );
    expect(lastLoopOptions().labels).toMatchObject({
      start: 'Touchez pour commencer',
      replay: 'Touchez pour rejouer',
      resume: 'Touchez pour reprendre',
    });
    expect(lastLoopOptions().labels.streak(2)).toBe('Série x2');
    expect(lastLoopOptions().labels.passed('Hugo')).toBe('Vous passez devant Hugo');
  });

  it('jumps, drops and pauses from the keyboard on a screen with a mouse', () => {
    stubHoverCapability();
    renderGame();
    expect(lastLoopOptions().labels.start).toBe('Espace pour commencer');
    for (const key of [' ', 'ArrowUp', 'Enter']) {
      expect(fireEvent.keyDown(gameButton(), { key })).toBe(false);
      expect(fireEvent.keyUp(gameButton(), { key })).toBe(false);
    }
    fireEvent.keyDown(gameButton(), { key: 'ArrowDown' });
    fireEvent.keyDown(gameButton(), { key: 'p' });
    fireEvent.keyDown(gameButton(), { key: ' ', repeat: true });
    expect(fireEvent.keyDown(gameButton(), { key: 'Tab' })).toBe(true);
    expect(loop.press).toHaveBeenCalledTimes(3);
    expect(loop.release).toHaveBeenCalledTimes(3);
    expect(loop.drop).toHaveBeenCalledTimes(1);
    expect(loop.togglePause).toHaveBeenCalledTimes(1);
  });

  it('jumps on a touch, drops on a swipe down and lets go when the finger lifts', () => {
    renderGame();
    fireEvent.pointerDown(gameButton(), { clientY: 100 });
    expect(loop.press).toHaveBeenCalledTimes(1);
    expect(gameButton()).toHaveFocus();
    fireEvent.pointerMove(gameButton(), { clientY: 110 });
    expect(loop.drop).not.toHaveBeenCalled();
    fireEvent.pointerMove(gameButton(), { clientY: 140 });
    fireEvent.pointerMove(gameButton(), { clientY: 160 });
    expect(loop.drop).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(gameButton());
    fireEvent.pointerLeave(gameButton());
    expect(loop.release).toHaveBeenCalledTimes(2);
  });

  it('puts a jump pad under the screen of a phone, so the thumb leaves the game in view', () => {
    renderGame();
    const pad = within(gameButton()).getByTestId('popcorn-pad');
    fireEvent.pointerDown(pad, { clientY: 300 });
    expect(loop.press).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(pad, { clientY: 340 });
    expect(loop.drop).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(pad);
    expect(loop.release).toHaveBeenCalledTimes(1);
  });

  it('keeps the whole screen for the game on a computer', () => {
    stubHoverCapability();
    renderGame();
    expect(screen.queryByTestId('popcorn-pad')).not.toBeInTheDocument();
  });

  it('keeps the record of a visitor on the device and invites to create an account', async () => {
    localStorage.setItem(POPCORN_BEST_KEY, '700');
    renderGame();
    expect(lastLoopOptions().best).toBe(700);
    expect(screen.getByRole('heading', { name: 'Entre amis' })).toBeInTheDocument();
    expect(screen.queryByText(/cet appareil/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      expect.stringContaining('returnTo=%2Ffilms')
    );
    act(() => lastLoopOptions().onOver(result({ score: 1200, newBest: true })));
    expect(localStorage.getItem(POPCORN_BEST_KEY)).toBe('1200');
    expect(screen.getByRole('status')).toHaveTextContent('Nouveau record, 1200 points.');
    expect(await screen.findByRole('button', { name: 'Partager le score' })).toBeInTheDocument();
  });

  it('compares the runs of a signed-in player with friends', async () => {
    signIn();
    renderGame();
    await screen.findAllByRole('listitem');
    const board = screen.getByRole('region', { name: 'Entre amis' });
    const rows = within(board).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Hugo'),
      expect.stringContaining('Vous'),
      expect.stringContaining('Inès'),
    ]);
    expect(within(board).getByRole('link', { name: /Hugo/ })).toHaveAttribute('href', '/u/hugo');
    expect(rows[0]!.querySelector('[data-frame]')).toHaveAttribute('data-frame', 'popcorn');
    await waitFor(() => expect(loop.setBest).toHaveBeenLastCalledWith(900));
    expect(loop.setRivals).toHaveBeenLastCalledWith([
      { name: 'Hugo', best: 4210 },
      { name: 'Inès', best: 300 },
    ]);
  });

  it('sends only a run that beats the record of the account, without any week', async () => {
    const recorded = signIn();
    renderGame();
    await waitFor(() => expect(loop.setBest).toHaveBeenLastCalledWith(900));
    act(() => lastLoopOptions().onOver(result({ score: 640 })));
    act(() => lastLoopOptions().onOver(result({ score: 1000, seconds: 30 })));
    await waitFor(() => expect(recorded).toHaveLength(1));
    expect(recorded[0]).toEqual({ score: 1000, seconds: 30 });
  });

  it('plays against the records of the device until the account answers', async () => {
    localStorage.setItem(POPCORN_BEST_KEY, '700');
    signIn();
    server.use(
      http.get(`${TEST_API_V1}/users/me/popcorn-scores`, () => apiErrorJson(500, 'internal'))
    );
    renderGame();
    expect(await screen.findByText('Le classement n’a pas pu être chargé.')).toBeInTheDocument();
    expect(lastLoopOptions().best).toBe(700);
    expect(loop.setBest).not.toHaveBeenCalledWith(0);
  });

  it('keeps the run going when the labels change', () => {
    const props = {
      skin: 'classic' as const,
      best: 0,
      rivals: [],
      sound: createPopcornSound({ enabled: false, musicEnabled: false }, () => null),
      hintId: 'hint',
      reducedMotion: false,
      touchPad: true,
      onOver: vi.fn(),
    };
    const first = labelsWith('Record');
    const { rerender } = render(<PopcornScreen {...props} labels={first} />, {
      wrapper: AppTestProviders,
    });
    const next = labelsWith('Best');
    rerender(<PopcornScreen {...props} labels={next} />);
    expect(startPopcornLoop).toHaveBeenCalledTimes(1);
    expect(loop.setLabels).toHaveBeenLastCalledWith(next);
  });

  it('says so when no friend has played yet', async () => {
    signIn({ week: '2026-12-07', players: [player({ id: 'me', isMe: true, best: 50 })] });
    renderGame();
    expect(await screen.findByText('Aucun ami n’a encore joué.')).toBeInTheDocument();
  });

  it('tells the player when a score could not be saved', async () => {
    signIn();
    server.use(
      http.post(`${TEST_API_V1}/users/me/popcorn-scores`, () =>
        apiErrorJson(400, 'popcorn_score_implausible')
      )
    );
    renderGame();
    await screen.findAllByRole('listitem');
    act(() => lastLoopOptions().onOver(result({ score: 1000 })));
    expect(await screen.findByText('Ce score n’a pas pu être enregistré.')).toBeInTheDocument();
  });

  it('unlocks the buckets with the record and remembers the one chosen', async () => {
    localStorage.setItem(POPCORN_BEST_KEY, '3000');
    const user = userEvent.setup();
    renderGame();
    expect(screen.getByRole('radio', { name: /Lunettes 3D/ })).toBeDisabled();
    expect(screen.getByText('Au grand final')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Caramel/ }));
    expect(localStorage.getItem(POPCORN_SKIN_KEY)).toBe('caramel');
    expect(loop.setSkin).toHaveBeenLastCalledWith('caramel');
  });

  it.each([
    ['Bruitages', POPCORN_SOUND_KEY],
    ['Musique', POPCORN_MUSIC_KEY],
  ])('starts with %s on, then turns it off and remembers it', async (name, key) => {
    const user = userEvent.setup();
    renderGame();
    const toggle = screen.getByRole('button', { name });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(localStorage.getItem(key)).toBe('0');
    expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name }));
    expect(localStorage.getItem(key)).toBe('1');
  });

  it('keeps the music off when it was turned off before', () => {
    localStorage.setItem(POPCORN_MUSIC_KEY, '0');
    renderGame();
    expect(lastLoopOptions().sound.musicEnabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Musique' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('shows the picture of the last run when an older one finishes late', async () => {
    let finish: (blob: Blob) => void = () => undefined;
    vi.mocked(renderPopcornShareImage).mockImplementationOnce(
      () => new Promise<Blob>((resolve) => (finish = resolve))
    );
    vi.mocked(renderPopcornShareImage).mockImplementationOnce(
      () => new Promise<Blob>(() => undefined)
    );
    renderGame();
    act(() => lastLoopOptions().onOver(result()));
    act(() => lastLoopOptions().onOver(result({ score: 60 })));
    await act(async () => finish(new Blob(['png'], { type: 'image/png' })));
    expect(screen.queryByRole('button', { name: 'Partager le score' })).not.toBeInTheDocument();
  });

  it('stops the game when it closes', () => {
    const { unmount } = renderGame();
    unmount();
    expect(loop.stop).toHaveBeenCalled();
  });
});
