import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { useGlobalShortcuts } from './useGlobalShortcuts';

function Harness({
  paletteOpen = false,
  onPalette,
  onHelp,
}: Readonly<{ paletteOpen?: boolean; onPalette: () => void; onHelp: () => void }>) {
  useGlobalShortcuts({ paletteOpen, onTogglePalette: onPalette, onOpenHelp: onHelp });
  return (
    <>
      <input aria-label="Champ" />
      <button type="button">Bouton</button>
    </>
  );
}

function setup(paletteOpen = false) {
  const onPalette = vi.fn();
  const onHelp = vi.fn();
  const view = render(<Harness paletteOpen={paletteOpen} onPalette={onPalette} onHelp={onHelp} />);
  return { onPalette, onHelp, view };
}

describe('useGlobalShortcuts', () => {
  afterEach(() => document.querySelectorAll('dialog').forEach((dialog) => dialog.remove()));

  it.each([
    ['Cmd+K', { key: 'k', metaKey: true }],
    ['Ctrl+K', { key: 'k', ctrlKey: true }],
    ['Ctrl+K with caps lock', { key: 'K', ctrlKey: true }],
  ])('opens the palette with %s, even from a field', (_, keys) => {
    const { onPalette, view } = setup();
    const field = view.getByLabelText('Champ');

    const handled = !fireEvent.keyDown(field, keys);

    expect(onPalette).toHaveBeenCalledOnce();
    expect(handled).toBe(true);
  });

  it('leaves Cmd+Shift+K and Alt+K to the browser', () => {
    const { onPalette } = setup();

    fireEvent.keyDown(document.body, { key: 'K', metaKey: true, shiftKey: true });
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true, altKey: true });

    expect(onPalette).not.toHaveBeenCalled();
  });

  it('opens the palette with a slash typed outside a field only', () => {
    const { onPalette, view } = setup();

    fireEvent.keyDown(view.getByLabelText('Champ'), { key: '/' });
    expect(onPalette).not.toHaveBeenCalled();

    const handled = !fireEvent.keyDown(view.getByRole('button'), { key: '/' });
    expect(onPalette).toHaveBeenCalledOnce();
    expect(handled).toBe(true);
  });

  it('does not reopen the palette with a slash while it is open', () => {
    const { onPalette } = setup(true);

    fireEvent.keyDown(document.body, { key: '/' });

    expect(onPalette).not.toHaveBeenCalled();
  });

  it('opens the help with a question mark typed outside a field only', () => {
    const { onHelp, view } = setup();

    fireEvent.keyDown(view.getByLabelText('Champ'), { key: '?' });
    expect(onHelp).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: '?', shiftKey: true });
    expect(onHelp).toHaveBeenCalledOnce();
  });

  it('stays quiet while another window is open, but still closes the palette', () => {
    const other = document.createElement('dialog');
    other.setAttribute('open', '');
    document.body.append(other);
    const closed = setup();

    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    fireEvent.keyDown(document.body, { key: '/' });
    fireEvent.keyDown(document.body, { key: '?' });
    expect(closed.onPalette).not.toHaveBeenCalled();
    expect(closed.onHelp).not.toHaveBeenCalled();
    closed.view.unmount();

    const open = setup(true);
    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    expect(open.onPalette).toHaveBeenCalledOnce();
  });

  it('ignores a key already handled or typed while composing', () => {
    const { onPalette, view } = setup();
    const button = view.getByRole('button');
    button.addEventListener('keydown', (event) => event.preventDefault());

    fireEvent.keyDown(button, { key: '/' });
    fireEvent.keyDown(document.body, { key: 'k', metaKey: true, isComposing: true });

    expect(onPalette).not.toHaveBeenCalled();
  });

  it('ignores a keydown without a key, as Safari autofill dispatches on the login form', () => {
    const { onPalette, onHelp, view } = setup();
    const uncaught = vi.fn((event: ErrorEvent) => event.preventDefault());
    window.addEventListener('error', uncaught);

    view.getByLabelText('Champ').dispatchEvent(new Event('keydown', { bubbles: true }));
    window.removeEventListener('error', uncaught);

    expect(uncaught).not.toHaveBeenCalled();
    expect(onPalette).not.toHaveBeenCalled();
    expect(onHelp).not.toHaveBeenCalled();
  });
});
