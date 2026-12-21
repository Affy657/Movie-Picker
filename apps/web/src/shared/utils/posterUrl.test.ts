import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api/client', () => ({
  apiUrl: (path: string) => `https://api.test${path.startsWith('/') ? path : `/${path}`}`,
  publicImageUrl: (path: string) => `https://api.test${path}`,
}));

import {
  posterImageSrc,
  tmdbPosterSrcForListDisplay,
  tmdbPosterSrcSetForList,
  posterSrcAtSize,
  tmdbBackdropSrcSet,
} from '@/shared/utils/posterUrl';

describe('posterImageSrc', () => {
  it('returns undefined for null or empty', () => {
    expect(posterImageSrc(null)).toBeUndefined();
    expect(posterImageSrc('')).toBeUndefined();
    expect(posterImageSrc('   ')).toBeUndefined();
  });

  it('keeps absolute http(s) URLs', () => {
    expect(posterImageSrc('https://image.tmdb.org/t/p/w154/x.jpg')).toBe(
      'https://image.tmdb.org/t/p/w154/x.jpg'
    );
  });

  it('prefixes API paths with api base', () => {
    expect(posterImageSrc('/api/v1/posters/' + 'a'.repeat(64))).toBe(
      'https://api.test/api/v1/posters/' + 'a'.repeat(64)
    );
  });

  it('adds a leading slash to relative paths before prefixing', () => {
    expect(posterImageSrc('posters/x')).toBe('https://api.test/posters/x');
  });
});

describe('tmdbPosterSrcForListDisplay', () => {
  it('returns undefined for undefined input', () => {
    expect(tmdbPosterSrcForListDisplay(undefined)).toBeUndefined();
  });

  it('upgrades TMDB w154 to w185', () => {
    expect(tmdbPosterSrcForListDisplay('https://image.tmdb.org/t/p/w154/abc.jpg')).toBe(
      'https://image.tmdb.org/t/p/w185/abc.jpg'
    );
  });

  it('asks the API relay for the list size too, instead of its stored w500', () => {
    expect(tmdbPosterSrcForListDisplay('https://api.test/api/v1/posters/tmdb/w500/abc.jpg')).toBe(
      'https://api.test/api/v1/posters/tmdb/w185/abc.jpg'
    );
  });

  it('leaves non-TMDB URLs unchanged', () => {
    expect(tmdbPosterSrcForListDisplay('https://api.test/api/v1/posters/x')).toBe(
      'https://api.test/api/v1/posters/x'
    );
  });

  it('leaves TMDB URLs without a size segment unchanged', () => {
    expect(tmdbPosterSrcForListDisplay('https://image.tmdb.org/other/abc.jpg')).toBe(
      'https://image.tmdb.org/other/abc.jpg'
    );
  });

  it('returns malformed input unchanged', () => {
    expect(tmdbPosterSrcForListDisplay('not a url')).toBe('not a url');
  });
});

describe('tmdbPosterSrcSetForList', () => {
  it('returns undefined for empty, non-TMDB or size-less URLs', () => {
    expect(tmdbPosterSrcSetForList(undefined)).toBeUndefined();
    expect(tmdbPosterSrcSetForList('http://image.tmdb.org/t/p/w500/x.jpg')).toBeUndefined();
    expect(tmdbPosterSrcSetForList('https://example.com/t/p/w500/x.jpg')).toBeUndefined();
    expect(tmdbPosterSrcSetForList('https://image.tmdb.org/other/x.jpg')).toBeUndefined();
  });

  it('builds a w92/w185/w342 srcset from a TMDB poster', () => {
    expect(tmdbPosterSrcSetForList('https://image.tmdb.org/t/p/w500/abc.jpg')).toBe(
      'https://image.tmdb.org/t/p/w92/abc.jpg 92w, ' +
        'https://image.tmdb.org/t/p/w185/abc.jpg 185w, ' +
        'https://image.tmdb.org/t/p/w342/abc.jpg 342w'
    );
  });

  it('offers the relayed poster up to the w500 the relay serves, for high density screens', () => {
    expect(tmdbPosterSrcSetForList('https://api.test/api/v1/posters/tmdb/w500/abc.jpg')).toBe(
      'https://api.test/api/v1/posters/tmdb/w92/abc.jpg 92w, ' +
        'https://api.test/api/v1/posters/tmdb/w185/abc.jpg 185w, ' +
        'https://api.test/api/v1/posters/tmdb/w342/abc.jpg 342w, ' +
        'https://api.test/api/v1/posters/tmdb/w500/abc.jpg 500w'
    );
  });

  it('offers the poster relayed by the CDN at the same sizes, on the CDN path', () => {
    expect(tmdbPosterSrcSetForList('https://www.test/cdn/v1/posters/tmdb/w500/abc.jpg')).toBe(
      'https://www.test/cdn/v1/posters/tmdb/w92/abc.jpg 92w, ' +
        'https://www.test/cdn/v1/posters/tmdb/w185/abc.jpg 185w, ' +
        'https://www.test/cdn/v1/posters/tmdb/w342/abc.jpg 342w, ' +
        'https://www.test/cdn/v1/posters/tmdb/w500/abc.jpg 500w'
    );
    expect(tmdbPosterSrcForListDisplay('https://www.test/cdn/v1/posters/tmdb/w500/abc.jpg')).toBe(
      'https://www.test/cdn/v1/posters/tmdb/w185/abc.jpg'
    );
  });

  it('returns undefined for malformed input', () => {
    expect(tmdbPosterSrcSetForList('not a url')).toBeUndefined();
  });
});

describe('posterSrcAtSize', () => {
  it('leaves an API relay poster alone at a size the relay does not serve', () => {
    expect(
      posterSrcAtSize('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg', 'w154')
    ).toBe('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg');
    expect(
      posterSrcAtSize('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg', 'w1280')
    ).toBe('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg');
  });

  it('asks the API relay for a size it serves', () => {
    expect(
      posterSrcAtSize('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg', 'w92')
    ).toBe('https://api.movie-picker.fr/api/v1/posters/tmdb/w92/abc.jpg');
    expect(
      posterSrcAtSize('https://api.movie-picker.fr/api/v1/posters/tmdb/w500/abc.jpg', 'w780')
    ).toBe('https://api.movie-picker.fr/api/v1/posters/tmdb/w780/abc.jpg');
  });

  it('only rewrites the size of a poster served by image.tmdb.org', () => {
    expect(posterSrcAtSize('https://example.com/t/p/w500/abc.jpg', 'w154')).toBe(
      'https://example.com/t/p/w500/abc.jpg'
    );
    expect(posterSrcAtSize('http://image.tmdb.org/t/p/w500/abc.jpg', 'w154')).toBe(
      'http://image.tmdb.org/t/p/w500/abc.jpg'
    );
  });

  it('asks TMDB for another size', () => {
    expect(posterSrcAtSize('https://image.tmdb.org/t/p/original/abc.jpg', 'w154')).toBe(
      'https://image.tmdb.org/t/p/w154/abc.jpg'
    );
  });

  it('leaves an unsized or missing URL alone', () => {
    expect(posterSrcAtSize('https://example.com/abc.jpg', 'w154')).toBe(
      'https://example.com/abc.jpg'
    );
    expect(posterSrcAtSize(undefined, 'w154')).toBeUndefined();
  });
});

describe('tmdbBackdropSrcSet', () => {
  it('offers the backdrop up to w1280 so a wide screen no longer stretches the w780', () => {
    expect(tmdbBackdropSrcSet('https://image.tmdb.org/t/p/w780/bg.jpg')).toBe(
      'https://image.tmdb.org/t/p/w780/bg.jpg 780w, https://image.tmdb.org/t/p/w1280/bg.jpg 1280w'
    );
  });

  it('never offers the original backdrop, whose real width and weight are unknown', () => {
    expect(tmdbBackdropSrcSet('https://image.tmdb.org/t/p/original/bg.jpg')).not.toContain(
      '/t/p/original/'
    );
  });

  it('leaves any other image alone', () => {
    expect(tmdbBackdropSrcSet('https://example.com/bg.jpg')).toBeUndefined();
    expect(tmdbBackdropSrcSet(null)).toBeUndefined();
  });
});
