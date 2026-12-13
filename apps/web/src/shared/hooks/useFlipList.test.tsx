import { useRef } from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import { useFlipList } from './useFlipList';

const rowTop: Record<string, number> = {};

function List({ order }: Readonly<{ order: string[] }>) {
  const ref = useRef<HTMLUListElement>(null);
  useFlipList(ref, order);
  return (
    <ul ref={ref}>
      {order.map((key) => (
        <li key={key} data-flip-key={key}>
          {key}
        </li>
      ))}
    </ul>
  );
}

function placeRows(order: string[]) {
  order.forEach((key, index) => {
    rowTop[key] = index * 50;
  });
}

function slidesOf(animate: ReturnType<typeof stubElementAnimate>) {
  return animate.mock.calls.map((call, index) => ({
    key: (animate.mock.contexts[index] as Element).getAttribute('data-flip-key'),
    from: (call as unknown as [Keyframe[]])[0][0]?.transform,
  }));
}

describe('useFlipList', () => {
  const originalRect = Element.prototype.getBoundingClientRect;

  beforeEach(() => {
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      const key = this.getAttribute('data-flip-key');
      const top = key ? (rowTop[key] ?? 0) : 0;
      return {
        top,
        left: 0,
        x: 0,
        y: top,
        width: 100,
        height: 50,
        right: 100,
        bottom: top + 50,
      } as DOMRect;
    };
  });

  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect;
    restoreElementAnimate();
    vi.unstubAllGlobals();
  });

  it('slides the rows that changed place from where they were', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    placeRows(['a', 'b', 'c']);
    const { rerender } = render(<List order={['a', 'b', 'c']} />);

    placeRows(['b', 'a', 'c']);
    rerender(<List order={['b', 'a', 'c']} />);

    expect(slidesOf(animate)).toEqual([
      { key: 'b', from: 'translate(0px, 50px)' },
      { key: 'a', from: 'translate(0px, -50px)' },
    ]);
  });

  it('slides the rows pushed down by a new one, and leaves the new one alone', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    placeRows(['a', 'b']);
    const { rerender } = render(<List order={['a', 'b']} />);

    placeRows(['n', 'a', 'b']);
    rerender(<List order={['n', 'a', 'b']} />);

    expect(slidesOf(animate).map((slide) => slide.key)).toEqual(['a', 'b']);
  });

  it('keeps still when the order did not change', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    placeRows(['a', 'b']);
    const { rerender } = render(<List order={['a', 'b']} />);

    rowTop.a = 20;
    rerender(<List order={['a', 'b']} />);

    expect(animate).not.toHaveBeenCalled();
  });

  it('keeps still under reduced motion', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(true);
    placeRows(['a', 'b']);
    const { rerender } = render(<List order={['a', 'b']} />);

    placeRows(['b', 'a']);
    rerender(<List order={['b', 'a']} />);

    expect(animate).not.toHaveBeenCalled();
  });
});
