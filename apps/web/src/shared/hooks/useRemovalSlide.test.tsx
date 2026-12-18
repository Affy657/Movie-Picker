import { useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import { useRemovalSlide } from './useRemovalSlide';

function List({ initial, removes = true }: Readonly<{ initial: string[]; removes?: boolean }>) {
  const ref = useRef<HTMLUListElement>(null);
  const [keys, setKeys] = useState(initial);
  const [failed, setFailed] = useState(false);
  const leave = useRemovalSlide(ref, keys, failed);
  return (
    <>
      <ul ref={ref}>
        {keys.map((key) => (
          <li key={key} data-flip-key={key}>
            <button
              type="button"
              onClick={() =>
                leave(key, () => {
                  if (removes) setKeys((now) => now.filter((other) => other !== key));
                })
              }
            >
              Retirer {key}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setKeys((now) => [...now].reverse())}>
        Trier
      </button>
      <button type="button" onClick={() => setFailed(true)}>
        Échec
      </button>
    </>
  );
}

function placeRows() {
  Element.prototype.getBoundingClientRect = function rect(this: Element) {
    const item = this.closest('[data-flip-key]');
    const siblings = item ? [...(item.parentElement?.children ?? [])] : [];
    const top = item ? siblings.indexOf(item) * 50 : 0;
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
}

describe('useRemovalSlide', () => {
  const originalRect = Element.prototype.getBoundingClientRect;

  beforeEach(() => {
    placeRows();
  });

  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect;
    restoreElementAnimate();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('fades the film out, removes it, then slides the films below it up into place', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<List initial={['a', 'b', 'c']} />);

    fireEvent.click(screen.getByRole('button', { name: 'Retirer a' }));

    const targets = animate.mock.contexts.map((element) =>
      (element as Element).getAttribute('data-flip-key')
    );
    expect(targets).toEqual(['a', 'b', 'c']);
    expect((animate.mock.calls[0]![0] as Keyframe[]).at(-1)).toMatchObject({ opacity: 0 });
    expect((animate.mock.calls[1]![0] as Keyframe[])[0]).toMatchObject({
      transform: 'translate(0px, 50px)',
    });
  });

  it('only slides after a removal, not when the films are sorted', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<List initial={['a', 'b', 'c']} />);

    fireEvent.click(screen.getByRole('button', { name: 'Trier' }));

    expect(animate).not.toHaveBeenCalled();
  });

  it('brings the film back when it is still there a few seconds later', () => {
    vi.useFakeTimers();
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<List initial={['a', 'b']} removes={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Retirer a' }));
    const exit = animate.mock.results[0]!.value as Animation;
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(exit.cancel).toHaveBeenCalled();
  });

  it('brings the film back at once when the removal fails', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<List initial={['a', 'b']} removes={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Retirer a' }));
    const exit = animate.mock.results[0]!.value as Animation;
    fireEvent.click(screen.getByRole('button', { name: 'Échec' }));

    expect(exit.cancel).toHaveBeenCalled();
  });

  it('just removes the film when motion is reduced', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(true);
    render(<List initial={['a', 'b']} />);

    fireEvent.click(screen.getByRole('button', { name: 'Retirer a' }));

    expect(screen.queryByRole('button', { name: 'Retirer a' })).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });
});
