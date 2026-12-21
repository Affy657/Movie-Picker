import { afterEach, describe, expect, it, vi } from 'vitest';
import * as cardApp from './cardApp';

describe('the card entry', () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
    document.head.replaceChildren();
    document.body.replaceChildren();
  });

  it('starts the card in its root with the logo of the page', async () => {
    const start = vi.spyOn(cardApp, 'startCardApp').mockReturnValue({} as cardApp.CardApp);
    document.head.innerHTML = '<meta name="movie-picker-logo" content="data:logo">';
    document.body.innerHTML = '<main id="card"></main>';

    await import('./main');

    expect(start).toHaveBeenCalledWith(window, document.getElementById('card'), 'data:logo');
  });

  it('does nothing without a root', async () => {
    const start = vi.spyOn(cardApp, 'startCardApp');

    await import('./main');

    expect(start).not.toHaveBeenCalled();
  });
});
