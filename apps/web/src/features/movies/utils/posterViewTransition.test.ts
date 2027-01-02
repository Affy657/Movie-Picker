import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import {
  HERO_POSTER_ATTRIBUTE,
  openWithPosterTransition,
  posterFlightRunning,
} from './posterViewTransition';

type StartViewTransition = (update: () => Promise<void> | void) => ViewTransition;

function stubViewTransitions() {
  const seen: { sourceNamed?: string; heroNamed?: string } = {};
  const start = vi.fn<StartViewTransition>((update) => {
    seen.sourceNamed =
      document.querySelector<HTMLElement>('[data-card] img')?.style.viewTransitionName;
    const done = Promise.resolve(update()).then(() => {
      seen.heroNamed = document.querySelector<HTMLElement>(`[${HERO_POSTER_ATTRIBUTE}]`)?.style
        .viewTransitionName;
    });
    return { finished: done, updateCallbackDone: done, ready: done } as unknown as ViewTransition;
  });
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    writable: true,
    value: start,
  });
  return { start, seen };
}

function pressCard() {
  document.body.innerHTML =
    '<article data-card><img src="https://api.test/posters/tmdb/w185/dune.jpg" alt="" /><h3><button type="button">Dune</button></h3></article>';
  const button = document.querySelector('button')!;
  button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
}

function showHero() {
  document.body.innerHTML = `<img ${HERO_POSTER_ATTRIBUTE} src="https://api.test/posters/tmdb/w500/dune.jpg" alt="" />`;
}

describe('openWithPosterTransition', () => {
  afterEach(() => {
    delete (document as Partial<Document>).startViewTransition;
    restoreElementAnimate();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('flies the pressed poster to the poster of the film page', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const { start, seen } = stubViewTransitions();
    pressCard();
    const go = vi.fn(showHero);

    openWithPosterTransition('/posters/tmdb/w342/dune.jpg', go);

    expect(start).toHaveBeenCalledOnce();
    expect(posterFlightRunning()).toBe(true);
    await start.mock.results[0]?.value.finished;
    expect(go).toHaveBeenCalledOnce();
    expect(seen).toEqual({ sourceNamed: 'movie-poster', heroNamed: 'movie-poster' });
    await vi.waitFor(() =>
      expect(
        document.querySelector<HTMLElement>(`[${HERO_POSTER_ATTRIBUTE}]`)?.style.viewTransitionName
      ).toBe('')
    );
    expect(posterFlightRunning()).toBe(false);
  });

  it('still opens the page when the browser skips the flight', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const { start } = stubViewTransitions();
    const skipped = Promise.reject(new DOMException('Viewport size changed', 'InvalidStateError'));
    const caught = vi.spyOn(skipped, 'catch');
    start.mockImplementation((update) => {
      const done = Promise.resolve(update());
      return {
        finished: done,
        updateCallbackDone: done,
        ready: skipped,
      } as unknown as ViewTransition;
    });
    pressCard();
    const go = vi.fn(showHero);

    openWithPosterTransition('/posters/tmdb/w342/dune.jpg', go);

    expect(go).toHaveBeenCalledOnce();
    expect(caught).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(posterFlightRunning()).toBe(false));
  });

  it('opens the page plainly when nothing pressed shows that poster', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const { start } = stubViewTransitions();
    pressCard();
    const go = vi.fn();

    openWithPosterTransition('/posters/tmdb/w342/alien.jpg', go);

    expect(start).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledOnce();
  });

  it('opens the page plainly under reduced motion', () => {
    stubElementAnimate();
    stubMatchMedia(true);
    const { start } = stubViewTransitions();
    pressCard();
    const go = vi.fn();

    openWithPosterTransition('/posters/tmdb/w342/dune.jpg', go);

    expect(start).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledOnce();
  });

  it('opens the page plainly where the browser has no view transitions', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    pressCard();
    const go = vi.fn();

    openWithPosterTransition('/posters/tmdb/w342/dune.jpg', go);

    expect(go).toHaveBeenCalledOnce();
  });
});
