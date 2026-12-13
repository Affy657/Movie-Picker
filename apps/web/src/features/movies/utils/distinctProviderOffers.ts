import type { WatchProviderOffer } from '@/shared/types/movie';

const VARIANT_SUFFIX = /\b(?:with ads|channel)$/i;

function isVariantOf(offer: WatchProviderOffer, base: WatchProviderOffer): boolean {
  return (
    offer !== base &&
    offer.type === base.type &&
    offer.name.startsWith(`${base.name} `) &&
    VARIANT_SUFFIX.test(offer.name.slice(base.name.length + 1))
  );
}

export function distinctProviderOffers(
  offers: readonly WatchProviderOffer[]
): WatchProviderOffer[] {
  return offers.filter((offer) => !offers.some((base) => isVariantOf(offer, base)));
}
