import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import CountUp from '@/shared/components/CountUp';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';

const format = (n: number) => new Intl.NumberFormat('fr-FR').format(n);

function stubFrames() {
  let now = 0;
  const callbacks: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  return (ms: number) => {
    now += ms;
    const due = callbacks.splice(0);
    act(() => {
      for (const callback of due) callback(now);
    });
  };
}

describe('CountUp', () => {
  afterEach(() => {
    restoreElementAnimate();
    vi.unstubAllGlobals();
  });

  it('shows the figure as it is when motion is off', () => {
    render(<CountUp value={1240} format={format} />);

    expect(screen.getByText('1 240')).toBeInTheDocument();
  });

  it('counts up from zero to the figure on arrival', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const advance = stubFrames();
    const { container } = render(<CountUp value={40} format={format} />);
    const shown = container.firstElementChild!;

    advance(0);
    expect(shown.textContent).toBe('0');
    advance(350);
    const midway = Number(shown.textContent);
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(40);
    advance(400);
    expect(shown.textContent).toBe('40');
  });

  it('counts on from the figure already shown when it grows', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const advance = stubFrames();
    const { container, rerender } = render(<CountUp value={3} format={format} />);
    advance(0);
    advance(800);

    rerender(<CountUp value={5} format={format} />);
    advance(0);

    expect(container.textContent).toBe('3');
  });

  it('follows a new figure once counted', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const advance = stubFrames();
    const { container, rerender } = render(<CountUp value={3} format={format} />);
    advance(0);
    advance(800);

    rerender(<CountUp value={5} format={format} />);
    advance(0);
    advance(800);
    expect(container.textContent).toBe('5');

    rerender(<CountUp value={2} format={format} />);
    expect(container.textContent).toBe('2');
  });
});
