import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useHeaderAutoHide } from '@/app/components/useHeaderAutoHide';

const HEADER_HEIGHT = 56;
const VIEWPORT_HEIGHT = 800;
const PAGE_HEIGHT = 5000;
const MAX_SCROLL = PAGE_HEIGHT - VIEWPORT_HEIGHT;

function stubViewport({ mobile }: { mobile: boolean }) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: mobile,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: VIEWPORT_HEIGHT,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: PAGE_HEIGHT,
  });
}

function stubAnimationFrames() {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
    frames[handle - 1] = () => undefined;
  });
  return () => {
    const pending = frames.splice(0);
    act(() => {
      for (const frame of pending) frame(0);
    });
  };
}

let flushFrames: () => void;

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: y });
  fireEvent.scroll(window);
  flushFrames();
}

function scrollThrough(...positions: number[]) {
  for (const y of positions) scrollTo(y);
}

function Harness() {
  const headerRef = useRef<HTMLElement>(null);
  const hidden = useHeaderAutoHide(headerRef);
  return (
    <>
      <header ref={headerRef} data-testid="header" data-hidden={hidden ? 'true' : 'false'}>
        <button type="button">Bell</button>
      </header>
      <label>
        Comment
        <input type="text" />
      </label>
      <label>
        Seen
        <input type="checkbox" />
      </label>
    </>
  );
}

function renderHarness() {
  render(<Harness />);
  Object.defineProperty(screen.getByTestId('header'), 'offsetHeight', {
    configurable: true,
    value: HEADER_HEIGHT,
  });
}

function headerHidden() {
  return screen.getByTestId('header').dataset.hidden === 'true';
}

beforeEach(() => {
  flushFrames = stubAnimationFrames();
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useHeaderAutoHide on a phone', () => {
  beforeEach(() => {
    stubViewport({ mobile: true });
  });

  it('hides the header once the page scrolls down past it', () => {
    renderHarness();

    scrollThrough(100, 200);

    expect(headerHidden()).toBe(true);
  });

  it('shows the header again as soon as the page scrolls back up', () => {
    renderHarness();
    scrollThrough(100, 600);

    scrollTo(580);

    expect(headerHidden()).toBe(false);
  });

  it('ignores a small upward nudge', () => {
    renderHarness();
    scrollThrough(100, 600);

    scrollTo(590);

    expect(headerHidden()).toBe(true);
  });

  it('ignores a small downward nudge', () => {
    renderHarness();
    scrollThrough(100, 600, 500);

    scrollTo(510);

    expect(headerHidden()).toBe(false);
  });

  it('adds up small movements in the same direction', () => {
    renderHarness();
    scrollThrough(100, 600, 500);

    scrollThrough(510, 520, 530);

    expect(headerHidden()).toBe(true);
  });

  it('keeps the header visible while it still covers the top of the page', () => {
    renderHarness();

    scrollThrough(20, HEADER_HEIGHT);

    expect(headerHidden()).toBe(false);
  });

  it('shows the header when the page comes back to the top, whatever the travel', () => {
    renderHarness();
    scrollThrough(100, 600);

    scrollTo(0);

    expect(headerHidden()).toBe(false);
  });

  it('ignores the rubber band past the bottom of the page', () => {
    renderHarness();
    scrollThrough(MAX_SCROLL - 200, MAX_SCROLL);

    scrollThrough(MAX_SCROLL + 60, MAX_SCROLL + 20, MAX_SCROLL);

    expect(headerHidden()).toBe(true);
  });

  it('shows the header when the page becomes too short to scroll', () => {
    renderHarness();
    scrollThrough(100, 600);
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: VIEWPORT_HEIGHT,
    });

    scrollTo(0);

    expect(headerHidden()).toBe(false);
  });

  it('keeps its state across a jump that no finger made', () => {
    renderHarness();
    scrollThrough(100, 200, 150);

    scrollTo(3000);

    expect(headerHidden()).toBe(false);
  });

  it('stays put while a text field has the focus', () => {
    renderHarness();
    screen.getByLabelText('Comment').focus();

    scrollThrough(100, 600);

    expect(headerHidden()).toBe(false);
  });

  it('still hides when the focus is on a checkbox', () => {
    renderHarness();
    screen.getByLabelText('Seen').focus();

    scrollThrough(100, 600);

    expect(headerHidden()).toBe(true);
  });

  it('comes back when something inside it takes the focus', () => {
    renderHarness();
    scrollThrough(100, 600);

    act(() => screen.getByRole('button', { name: 'Bell' }).focus());

    expect(headerHidden()).toBe(false);
  });

  it('stays visible while something inside it has the focus', () => {
    renderHarness();
    act(() => screen.getByRole('button', { name: 'Bell' }).focus());

    scrollThrough(100, 600, 1200);

    expect(headerHidden()).toBe(false);
  });

  it('stays visible while one of its menus is open', () => {
    renderHarness();
    screen.getByRole('button', { name: 'Bell' }).setAttribute('aria-expanded', 'true');

    scrollThrough(100, 600);

    expect(headerHidden()).toBe(false);
  });

  it('reads the scroll position once per frame', () => {
    renderHarness();

    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 300 });
    fireEvent.scroll(window);
    fireEvent.scroll(window);
    fireEvent.scroll(window);

    expect(headerHidden()).toBe(false);
    flushFrames();
    expect(headerHidden()).toBe(true);
  });
});

describe('useHeaderAutoHide on a larger screen', () => {
  it('never hides the header', () => {
    stubViewport({ mobile: false });
    renderHarness();

    scrollThrough(100, 600, 1200);

    expect(headerHidden()).toBe(false);
  });
});
