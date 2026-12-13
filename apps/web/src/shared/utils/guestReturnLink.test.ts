import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  captureGuestReturnToken,
  forgetGuestReturnToken,
  guestReturnUrl,
  lastGuestName,
  rememberGuestName,
  rememberGuestReturnToken,
  storedGuestReturnToken,
  takeCapturedGuestReturnToken,
} from '@/shared/utils/guestReturnLink';

describe('captureGuestReturnToken', () => {
  beforeEach(() => {
    takeCapturedGuestReturnToken();
  });

  it('takes the token out of the fragment before anything reads the address', () => {
    const replaceUrl = vi.fn();

    captureGuestReturnToken(
      { pathname: '/e/Ab3d', search: '?tab=movies', hash: '#revenir=tok_1' },
      replaceUrl
    );

    expect(replaceUrl).toHaveBeenCalledWith('/e/Ab3d?tab=movies');
    expect(takeCapturedGuestReturnToken()).toBe('tok_1');
    expect(takeCapturedGuestReturnToken()).toBeNull();
  });

  it('also reads the query, where an Android intent has to carry it', () => {
    const replaceUrl = vi.fn();

    captureGuestReturnToken(
      { pathname: '/e/Ab3d', search: '?revenir=tok_2&tab=movies', hash: '' },
      replaceUrl
    );

    expect(replaceUrl).toHaveBeenCalledWith('/e/Ab3d?tab=movies');
    expect(takeCapturedGuestReturnToken()).toBe('tok_2');
  });

  it('leaves an address without a token untouched', () => {
    const replaceUrl = vi.fn();

    captureGuestReturnToken({ pathname: '/e/Ab3d', search: '', hash: '#films' }, replaceUrl);

    expect(replaceUrl).not.toHaveBeenCalled();
    expect(takeCapturedGuestReturnToken()).toBeNull();
  });
});

describe('guestReturnUrl', () => {
  it('puts the token in the fragment, which never reaches a server', () => {
    expect(guestReturnUrl('https://www.movie-picker.fr', '/e/Ab3d', 'tok_1')).toBe(
      'https://www.movie-picker.fr/e/Ab3d#revenir=tok_1'
    );
  });

  it('puts it in the query when asked, for an Android intent that drops the fragment', () => {
    expect(guestReturnUrl('https://www.movie-picker.fr', '/e/Ab3d', 'tok_1', 'query')).toBe(
      'https://www.movie-picker.fr/e/Ab3d?revenir=tok_1'
    );
  });
});

describe('stored guest traces', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps the return token until it is forgotten', () => {
    rememberGuestReturnToken('tok_1');
    expect(storedGuestReturnToken()).toBe('tok_1');

    forgetGuestReturnToken();
    expect(storedGuestReturnToken()).toBeNull();
  });

  it('keeps the last first name used on this device', () => {
    expect(lastGuestName()).toBe('');

    rememberGuestName('  Hugo ');

    expect(lastGuestName()).toBe('Hugo');
  });
});
