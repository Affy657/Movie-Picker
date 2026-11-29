import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useNarrowerThan } from './useNarrowerThan';

type Callback = (entries: { contentRect: { width: number } }[]) => void;

let notify: Callback = () => {};
const disconnect = vi.fn();

function stubResizeObserver() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: Callback) {
        notify = callback;
      }
      observe() {}
      disconnect = disconnect;
    }
  );
}

function Probe() {
  const { ref, narrow } = useNarrowerThan<HTMLDivElement>(300);
  return (
    <div ref={ref} data-testid="probe">
      {narrow ? 'narrow' : 'wide'}
    </div>
  );
}

describe('useNarrowerThan', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports whether the element is narrower than the threshold', () => {
    stubResizeObserver();
    const { unmount } = render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('wide');

    act(() => notify([{ contentRect: { width: 280 } }]));
    expect(screen.getByTestId('probe')).toHaveTextContent('narrow');

    act(() => notify([{ contentRect: { width: 340 } }]));
    expect(screen.getByTestId('probe')).toHaveTextContent('wide');

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('gives the measured width and follows a threshold that changes', () => {
    stubResizeObserver();
    function Measured({ threshold }: Readonly<{ threshold: number }>) {
      const { ref, width, narrow } = useNarrowerThan<HTMLDivElement>(threshold);
      return (
        <div ref={ref} data-testid="measured">
          {`${width ?? 'unknown'} ${narrow ? 'narrow' : 'wide'}`}
        </div>
      );
    }
    const { rerender } = render(<Measured threshold={300} />);
    expect(screen.getByTestId('measured')).toHaveTextContent('unknown wide');

    act(() => notify([{ contentRect: { width: 320 } }]));
    expect(screen.getByTestId('measured')).toHaveTextContent('320 wide');

    rerender(<Measured threshold={360} />);
    expect(screen.getByTestId('measured')).toHaveTextContent('320 narrow');
  });

  it('stays wide where ResizeObserver does not exist', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('wide');
  });
});
