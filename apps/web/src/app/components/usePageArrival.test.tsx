import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { usePageArrival } from '@/app/components/usePageArrival';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';

let navigateTo: ReturnType<typeof useNavigate>;

function Shell({ flightRunning = false }: Readonly<{ flightRunning?: boolean }>) {
  navigateTo = useNavigate();
  const ref = usePageArrival<HTMLDivElement>(() => flightRunning);
  return <div ref={ref} data-testid="content" />;
}

function renderShell(flightRunning = false) {
  render(
    <MemoryRouter initialEntries={['/soirees']}>
      <Shell flightRunning={flightRunning} />
    </MemoryRouter>
  );
  return screen.getByTestId('content');
}

describe('usePageArrival', () => {
  afterEach(() => {
    restoreElementAnimate();
  });

  it('leaves the first page still', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    renderShell();

    expect(animate).not.toHaveBeenCalled();
  });

  it('brings the next page in when I open it', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const content = renderShell();

    act(() => {
      void navigateTo('/amis');
    });

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(content);
  });

  it('stays still when I go back, when the address is replaced or only its query changes', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    renderShell();

    act(() => {
      void navigateTo('/amis');
    });
    animate.mockClear();
    act(() => {
      void navigateTo(-1);
    });
    act(() => {
      void navigateTo('/profil', { replace: true });
    });
    act(() => {
      void navigateTo('/profil?tab=listes');
    });

    expect(animate).not.toHaveBeenCalled();
  });

  it('lets the poster fly alone', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    renderShell(true);

    act(() => {
      void navigateTo('/film/1-dune');
    });

    expect(animate).not.toHaveBeenCalled();
  });
});
