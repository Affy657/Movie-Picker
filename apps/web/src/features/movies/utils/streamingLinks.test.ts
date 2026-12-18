import { describe, expect, it } from 'vitest';
import type { WatchProviderOffer } from '@/shared/types/movie';
import {
  flatrateHref,
  formatPrice,
  hasStoreOffers,
  storeRows,
  visibleBundles,
  type StreamingLinks,
} from './streamingLinks';

const TMDB_PAGE = 'https://www.themoviedb.org/movie/346698/watch?locale=FR';
const CANAL_URL = 'https://www.canalplus.com/cinema/barbie/h/1_50001';

function offer(providerId: number, name: string, type: string): WatchProviderOffer {
  return { providerId, name, logoPath: null, type };
}

const hbo = offer(1899, 'HBO Max', 'flatrate');
const netflix = offer(8, 'Netflix', 'flatrate');
const canal = offer(381, 'Canal+', 'flatrate');
const apple = offer(2, 'Apple TV Store', 'rent');
const amazon = offer(10, 'Amazon Video', 'rent');
const orange = offer(61, 'Orange VOD', 'rent');
const pathe = offer(2601, 'Pathé Home', 'buy');

const links: StreamingLinks = {
  links: [
    { providerId: 2, access: 'rent', url: 'https://tv.apple.com/r', price: 3.99, currency: 'EUR' },
    { providerId: 2, access: 'buy', url: 'https://tv.apple.com/b', price: 9.99, currency: 'EUR' },
    {
      providerId: 10,
      access: 'buy',
      url: 'https://www.primevideo.com/b',
      price: null,
      currency: null,
    },
    {
      providerId: 1899,
      access: 'flatrate',
      url: 'https://play.hbomax.com/movie/1',
      price: null,
      currency: null,
    },
    { providerId: 8, access: 'flatrate', url: 'javascript:alert(1)', price: null, currency: null },
  ],
  bundles: [
    {
      hostProviderId: 381,
      hostName: 'Canal+',
      hostLogoPath: 'https://image.tmdb.org/t/p/w45/canal.png',
      includedProviderId: 1899,
      includedName: 'HBO Max',
      url: CANAL_URL,
    },
  ],
};

describe('flatrateHref', () => {
  it('gives the direct link of the provider', () => {
    expect(flatrateHref(links, hbo)).toBe('https://play.hbomax.com/movie/1');
  });

  it('ignores a link that is not https', () => {
    expect(flatrateHref(links, netflix)).toBeNull();
  });

  it('opens Canal+ through a bundle when it has no link of its own', () => {
    expect(flatrateHref(links, canal)).toBe(CANAL_URL);
  });

  it('gives nothing before the links have loaded', () => {
    expect(flatrateHref(undefined, hbo)).toBeNull();
  });
});

describe('visibleBundles', () => {
  it('shows the Canal+ bundles when Canal+ is not listed', () => {
    expect(visibleBundles(links, [hbo, netflix]).map((b) => b.includedName)).toEqual(['HBO Max']);
  });

  it('hides them when the Canal+ logo is already there', () => {
    expect(visibleBundles(links, [hbo, canal])).toEqual([]);
  });

  it('drops a bundle whose link is not https', () => {
    const unsafe: StreamingLinks = {
      links: [],
      bundles: [{ ...links.bundles[0]!, url: 'http://www.canalplus.com/x' }],
    };
    expect(visibleBundles(unsafe, [])).toEqual([]);
  });

  it('gives nothing before the links have loaded', () => {
    expect(visibleBundles(undefined, [])).toEqual([]);
  });
});

describe('storeRows', () => {
  const providers = [hbo, apple, amazon, orange, pathe];

  it('lists the rental offers with their direct link and price, else the TMDB page', () => {
    expect(storeRows(providers, links, TMDB_PAGE, 'rent')).toEqual([
      { provider: apple, href: 'https://tv.apple.com/r', price: { amount: 3.99, currency: 'EUR' } },
      { provider: amazon, href: TMDB_PAGE, price: null },
      { provider: orange, href: TMDB_PAGE, price: null },
    ]);
  });

  it('lists a purchase that TMDB folded under rental', () => {
    expect(storeRows(providers, links, TMDB_PAGE, 'buy')).toEqual([
      { provider: apple, href: 'https://tv.apple.com/b', price: { amount: 9.99, currency: 'EUR' } },
      { provider: amazon, href: 'https://www.primevideo.com/b', price: null },
      { provider: pathe, href: TMDB_PAGE, price: null },
    ]);
  });

  it('puts the offers with a direct link first', () => {
    expect(
      storeRows([orange, apple], links, TMDB_PAGE, 'rent').map((row) => row.provider.name)
    ).toEqual(['Apple TV Store', 'Orange VOD']);
  });

  it('skips an offer that has no link at all', () => {
    expect(storeRows(providers, undefined, null, 'rent')).toEqual([]);
  });
});

describe('hasStoreOffers', () => {
  it.each([
    ['a rental listed by TMDB with its page', [orange], undefined, TMDB_PAGE, true],
    ['a rental with a direct link and no TMDB page', [apple], links, null, true],
    ['a rental without any link', [orange], undefined, null, false],
    ['streaming only', [hbo], links, TMDB_PAGE, false],
  ])('tells %s', (_case, providers, streamingLinks, page, expected) => {
    expect(hasStoreOffers(providers, streamingLinks, page)).toBe(expected);
  });
});

describe('formatPrice', () => {
  it('writes the price in the language of the page', () => {
    expect(formatPrice({ amount: 3.99, currency: 'EUR' }, 'fr')).toBe('3,99 €');
    expect(formatPrice({ amount: 3.99, currency: 'EUR' }, 'en')).toBe('€3.99');
  });

  it('falls back to the bare amount for an unknown currency code', () => {
    expect(formatPrice({ amount: 3.99, currency: 'not a code' }, 'en')).toBe('3.99');
  });
});
