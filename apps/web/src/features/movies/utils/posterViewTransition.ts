import { flushSync } from 'react-dom';
import { motionAllowed } from '@/shared/utils/motion';

export const HERO_POSTER_ATTRIBUTE = 'data-hero-poster';

const POSTER_TRANSITION_NAME = 'movie-poster';
const HERO_WAIT_MS = 300;
const HERO_POLL_MS = 16;
const MAX_CARD_DEPTH = 8;

let lastPressed: Element | null = null;
let flightRunning = false;

export function posterFlightRunning(): boolean {
  return flightRunning;
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      lastPressed = event.target instanceof Element ? event.target : null;
    },
    { capture: true, passive: true }
  );
}

function posterFileName(posterPath: string | null | undefined): string | null {
  const file = posterPath?.split('/').pop()?.split('?')[0];
  return file || null;
}

function pressedPoster(file: string): HTMLImageElement | null {
  let node = lastPressed?.isConnected ? lastPressed : null;
  for (let depth = 0; node && depth < MAX_CARD_DEPTH; depth += 1) {
    for (const image of node.querySelectorAll('img')) {
      if ((image.currentSrc || image.src).includes(file)) return image;
    }
    node = node.parentElement;
  }
  return null;
}

function heroPoster(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${HERO_POSTER_ATTRIBUTE}]`);
}

function waitForHeroPoster(): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + HERO_WAIT_MS;
    const look = () => {
      const hero = heroPoster();
      if (hero || Date.now() >= deadline) resolve(hero);
      else globalThis.setTimeout(look, HERO_POLL_MS);
    };
    look();
  });
}

export function openWithPosterTransition(
  posterPath: string | null | undefined,
  go: () => void
): void {
  const file = posterFileName(posterPath);
  const source = file ? pressedPoster(file) : null;
  const canTransition =
    typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
  if (!source || !canTransition || !motionAllowed() || heroPoster()) {
    go();
    return;
  }
  lastPressed = null;
  flightRunning = true;
  source.style.viewTransitionName = POSTER_TRANSITION_NAME;
  let hero: HTMLElement | null = null;
  const transition = document.startViewTransition(async () => {
    source.style.viewTransitionName = '';
    flushSync(go);
    hero = await waitForHeroPoster();
    if (hero) hero.style.viewTransitionName = POSTER_TRANSITION_NAME;
  });
  transition.ready.catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      flightRunning = false;
      if (hero) hero.style.viewTransitionName = '';
    });
}
