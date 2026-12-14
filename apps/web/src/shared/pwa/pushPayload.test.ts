import { describe, expect, it } from 'vitest';
import { readPushedNotification } from '@/shared/pwa/pushPayload';

describe('readPushedNotification', () => {
  it('reads the flat payload of the previous API', () => {
    expect(
      readPushedNotification({ title: 'Soirée ce soir', body: '20h30', tag: 'evt-1', url: '/e/x' })
    ).toEqual({ title: 'Soirée ce soir', body: '20h30', tag: 'evt-1', url: '/e/x' });
  });

  it('reads a declarative push message', () => {
    expect(
      readPushedNotification({
        web_push: 8030,
        mutable: true,
        notification: {
          title: 'Soirée ce soir',
          body: '20h30',
          tag: 'evt-1',
          navigate: 'https://www.movie-picker.fr/e/x',
        },
      })
    ).toEqual({
      title: 'Soirée ce soir',
      body: '20h30',
      tag: 'evt-1',
      url: 'https://www.movie-picker.fr/e/x',
    });
  });

  it('prefers the relative link of the flat fields when both are sent', () => {
    expect(
      readPushedNotification({
        web_push: 8030,
        notification: {
          title: 'Titre',
          body: 'Corps',
          navigate: 'https://www.movie-picker.fr/e/x',
        },
        title: 'Titre',
        body: 'Corps',
        url: '/e/x',
      })
    ).toEqual({ title: 'Titre', body: 'Corps', tag: undefined, url: '/e/x' });
  });

  it('rejects a payload without title', () => {
    expect(readPushedNotification({ body: 'Corps' })).toBeNull();
    expect(readPushedNotification(null)).toBeNull();
    expect(readPushedNotification({ web_push: 8030, notification: { body: 'x' } })).toBeNull();
  });
});
