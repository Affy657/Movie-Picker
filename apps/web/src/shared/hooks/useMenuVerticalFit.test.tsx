import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { fitMenuVertically, useMenuVerticalFit } from './useMenuVerticalFit';

const VIEWPORT_HEIGHT = 900;
const HEADER_HEIGHT = 56;

function rect(top: number, bottom: number): DOMRect {
  return new DOMRect(0, top, 100, bottom - top);
}

function Probe() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fit = useMenuVerticalFit(true, anchorRef, panelRef);
  return (
    <>
      <button
        type="button"
        ref={(node) => {
          if (node) node.getBoundingClientRect = () => rect(500, 550);
          anchorRef.current = node;
        }}
      >
        Listes
      </button>
      <div
        ref={(node) => {
          if (node) vi.spyOn(node, 'scrollHeight', 'get').mockReturnValue(470);
          panelRef.current = node;
        }}
        data-testid="panel"
        data-placement={fit.placement}
        data-max-height={fit.maxHeight}
      />
    </>
  );
}

function AppHeader() {
  return (
    <header
      data-app-header
      ref={(node) => {
        if (node) node.getBoundingClientRect = () => rect(0, HEADER_HEIGHT);
      }}
    />
  );
}

describe('fitMenuVertically', () => {
  it('opens above when the panel only fits there', () => {
    expect(fitMenuVertically({ top: 500, bottom: 550 }, 470, VIEWPORT_HEIGHT)).toEqual({
      placement: 'top',
      maxHeight: null,
    });
  });

  it('leaves out the room that the header covers', () => {
    expect(
      fitMenuVertically({ top: 500, bottom: 550 }, 470, VIEWPORT_HEIGHT, 'auto', HEADER_HEIGHT)
    ).toEqual({ placement: 'top', maxHeight: 430 });
  });

  it('stays below when the header leaves less room above', () => {
    expect(
      fitMenuVertically({ top: 400, bottom: 450 }, 470, VIEWPORT_HEIGHT, 'auto', HEADER_HEIGHT)
    ).toEqual({ placement: 'bottom', maxHeight: 436 });
  });
});

describe('useMenuVerticalFit', () => {
  it('keeps the panel clear of the page header', () => {
    vi.stubGlobal('innerHeight', VIEWPORT_HEIGHT);
    render(
      <>
        <AppHeader />
        <Probe />
      </>
    );

    expect(screen.getByTestId('panel')).toHaveAttribute('data-max-height', '430');
    vi.unstubAllGlobals();
  });

  it('ignores the header behind a dialog', () => {
    vi.stubGlobal('innerHeight', VIEWPORT_HEIGHT);
    render(
      <>
        <AppHeader />
        <dialog open>
          <Probe />
        </dialog>
      </>
    );

    expect(screen.getByTestId('panel')).not.toHaveAttribute('data-max-height');
    vi.unstubAllGlobals();
  });
});
