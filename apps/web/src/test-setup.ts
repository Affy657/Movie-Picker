import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { listenFailingUnhandledRequests, server, takeUnhandledRequests } from '@/mocks/server';
import { loadLocale } from '@/shared/i18n';

function failOnUnhandledRequests(): void {
  const unhandled = takeUnhandledRequests();
  if (unhandled.length > 0) {
    throw new Error(`Requests that no mock handler answered:\n${unhandled.join('\n')}`);
  }
}

beforeAll(() => listenFailingUnhandledRequests());
afterEach(() => {
  server.resetHandlers();
  failOnUnhandledRequests();
});
afterAll(() => {
  server.close();
  failOnUnhandledRequests();
});

if (!('AnimationEvent' in window)) {
  class AnimationEventStub extends Event {
    readonly animationName: string;
    readonly elapsedTime: number;
    readonly pseudoElement: string;

    constructor(type: string, init: AnimationEventInit = {}) {
      super(type, init);
      this.animationName = init.animationName ?? '';
      this.elapsedTime = init.elapsedTime ?? 0;
      this.pseudoElement = init.pseudoElement ?? '';
    }
  }
  Object.defineProperty(window, 'AnimationEvent', {
    writable: true,
    configurable: true,
    value: AnimationEventStub,
  });
}

const { configure } = await import('@testing-library/react');
configure({ asyncUtilTimeout: 10000 });

await loadLocale('fr');
await loadLocale('en');

const getComputedStyleOrig = window.getComputedStyle.bind(window);
window.getComputedStyle = (elt: Element, _pseudoElt?: string | null): CSSStyleDeclaration =>
  getComputedStyleOrig(elt);

const noop = (): void => {};

const canvas2dStub = {
  measureText: () => ({ width: 0 }),
  clearRect: noop,
  fillRect: noop,
  rect: noop,
  arcTo: noop,
  clip: noop,
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
  beginPath: noop,
  closePath: noop,
  moveTo: noop,
  lineTo: noop,
  bezierCurveTo: noop,
  arc: noop,
  fill: noop,
  stroke: noop,
  save: noop,
  restore: noop,
  translate: noop,
  rotate: noop,
  scale: noop,
  fillText: noop,
  drawImage: noop,
  setTransform: noop,
} as unknown as CanvasRenderingContext2D;

HTMLCanvasElement.prototype.getContext = function mockCanvasGetContext(
  ...args: Parameters<HTMLCanvasElement['getContext']>
) {
  const [contextId] = args;
  if (contextId === '2d') return canvas2dStub;
  return null;
} as HTMLCanvasElement['getContext'];

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

HTMLMediaElement.prototype.play = function play() {
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function pause() {};

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
}
if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

localStorage.setItem('moviepicker-locale', 'fr');

beforeEach(() => {
  localStorage.setItem('mp.session-hint', '1');
  localStorage.setItem('moviepicker-locale', 'fr');
  localStorage.removeItem('mp.offline-last-event');
  localStorage.removeItem('mp.offline-votes');
  localStorage.removeItem('mp.account-traces-owner');
  localStorage.removeItem('mp.account-queries');
  localStorage.removeItem('mp.home-hero-height');
  localStorage.removeItem('mp.home-for-you');
  sessionStorage.removeItem('mp.create-event-draft');
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('mp.history-entry:')) sessionStorage.removeItem(key);
  }
});

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
