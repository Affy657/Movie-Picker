import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { setHomeSearchHidden, useHomeSearchHidden } from './homeSearchVisibility';
import VisitorHero from './VisitorHero';

function SearchVisibilityProbe() {
  return <output data-testid="search-hidden">{String(useHomeSearchHidden())}</output>;
}

function renderHero() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <VisitorHero />
        <SearchVisibilityProbe />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function runIdleCallbacksAtOnce() {
  vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
    callback();
    return 1;
  });
  vi.stubGlobal('cancelIdleCallback', vi.fn());
}

function teaser(): HTMLVideoElement {
  const video = document.querySelector('video');
  expect(video).not.toBeNull();
  return video!;
}

describe('VisitorHero', () => {
  beforeEach(() => {
    setHomeSearchHidden(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens on what the app does, with the night creation and the video', () => {
    renderHero();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Choisissez le film de la soirée, sans y passer la soirée.',
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Vos amis rejoignent par un lien, sans compte\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer une soirée' })).toHaveAttribute('href', '/new');
    expect(screen.getByRole('button', { name: 'Voir la vidéo (2 min)' })).toBeInTheDocument();
    expect(screen.getByText('Gratuit, sans publicité.')).toBeInTheDocument();
  });

  it('loops a muted preview inline, loaded only once the page is idle', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    renderHero();

    const video = teaser();
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('loop');
    expect(video).toHaveAttribute('playsinline');
    expect(video).toHaveAttribute('preload', 'none');
    expect(video).toHaveAttribute('poster');
    expect(play).not.toHaveBeenCalled();
  });

  it('starts the preview when the browser is idle', async () => {
    runIdleCallbacksAtOnce();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    renderHero();

    await act(async () => {});

    expect(play).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Mettre l’extrait en pause' })).toBeInTheDocument();
  });

  it('serves the lighter preview to a phone', () => {
    renderHero();

    const sources = [...teaser().querySelectorAll('source')];
    expect(sources).toHaveLength(2);
    expect(sources[0]).toHaveAttribute('media', '(max-width: 47.9375rem)');
    expect(sources[1]).not.toHaveAttribute('media');
    expect(sources.every((source) => source.getAttribute('type') === 'video/mp4')).toBe(true);
  });

  it('pauses and plays the preview again from its button', async () => {
    runIdleCallbacksAtOnce();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
    const user = userEvent.setup();
    renderHero();
    await act(async () => {});

    await user.click(screen.getByRole('button', { name: 'Mettre l’extrait en pause' }));

    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Lancer l’extrait' })).toBeInTheDocument();
  });

  it('leaves the preview still when the visitor asks for reduced motion', async () => {
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'));
    runIdleCallbacksAtOnce();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    renderHero();
    await act(async () => {});

    expect(play).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Lancer l’extrait' })).toBeInTheDocument();
  });

  it('opens the whole video with its controls in a window', async () => {
    const user = userEvent.setup();
    renderHero();

    await user.click(screen.getByRole('button', { name: 'Voir la vidéo (2 min)' }));

    const dialog = screen.getByRole('dialog', { name: 'Movie Picker en 2 minutes' });
    const video = dialog.querySelector('video');
    expect(video).toHaveAttribute('controls');
    expect(video).toHaveAttribute('playsinline');
    expect(video?.getAttribute('src')).toMatch(/\.mp4$/);
    await user.click(within(dialog).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('holds the preview while the whole video plays, then takes it up again', async () => {
    runIdleCallbacksAtOnce();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
    const user = userEvent.setup();
    renderHero();
    await act(async () => {});
    play.mockClear();

    await user.click(screen.getByRole('button', { name: 'Voir la vidéo (2 min)' }));
    expect(pause).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Fermer' }));

    expect(play).toHaveBeenCalled();
  });

  it('lets the header carry the search, since the visitor top has none', () => {
    const { unmount } = renderHero();

    expect(screen.getByTestId('search-hidden')).toHaveTextContent('true');
    unmount();

    render(<SearchVisibilityProbe />);
    expect(screen.getByTestId('search-hidden')).toHaveTextContent('false');
  });
});
