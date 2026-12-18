import { describe, expect, it } from 'vitest';
import type { WatchProviderOffer } from '@/shared/types/movie';
import { distinctProviderOffers } from './distinctProviderOffers';

function offer(providerId: number, name: string, type = 'flatrate'): WatchProviderOffer {
  return { providerId, name, type, logoPath: `https://image.tmdb.org/t/p/w45/${providerId}.png` };
}

describe('distinctProviderOffers', () => {
  it('keeps one offer per platform, dropping its ad-supported and channel variants', () => {
    const offers = [
      offer(1899, 'HBO Max'),
      offer(1825, 'HBO Max Amazon Channel'),
      offer(8, 'Netflix'),
      offer(1796, 'Netflix Standard with Ads'),
      offer(119, 'Amazon Prime Video'),
      offer(2100, 'Amazon Prime Video with Ads'),
    ];

    expect(distinctProviderOffers(offers).map((o) => o.name)).toEqual([
      'HBO Max',
      'Netflix',
      'Amazon Prime Video',
    ]);
  });

  it('keeps a variant whose platform is not offered on its own', () => {
    const offers = [offer(1796, 'Netflix Standard with Ads'), offer(337, 'Disney Plus')];

    expect(distinctProviderOffers(offers)).toEqual(offers);
  });

  it('only compares offers of the same kind', () => {
    const offers = [offer(8, 'Netflix', 'rent'), offer(1796, 'Netflix Standard with Ads')];

    expect(distinctProviderOffers(offers)).toEqual(offers);
  });

  it('keeps platforms whose names merely start alike', () => {
    const offers = [offer(1, 'Canal+'), offer(2, 'Canal+ Séries'), offer(3, 'Apple TV')];

    expect(distinctProviderOffers(offers)).toEqual(offers);
  });
});
