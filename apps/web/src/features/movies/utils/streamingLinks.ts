import type { ApiSchemas } from '@/shared/api/contract';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { WatchProviderOffer } from '@/shared/types/movie';

export type StreamingLinks = ApiSchemas['StreamingLinksResponse'];
export type StreamingBundle = ApiSchemas['StreamingBundleResponse'];
type StreamingLink = ApiSchemas['StreamingLinkResponse'];
export type StoreAccess = 'rent' | 'buy';

export interface Price {
  amount: number;
  currency: string;
}

export interface StoreRow {
  provider: WatchProviderOffer;
  href: string;
  price: Price | null;
}

const CANAL_PLUS_PROVIDER_ID = 381;
const STORE_TYPES = new Set<string>(['rent', 'buy']);
const PRICE_LOCALE: Record<LocaleCode, string> = { fr: 'fr-FR', en: 'en-GB' };

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function directLink(
  links: StreamingLinks | undefined,
  providerId: number,
  access: StreamingLink['access']
): StreamingLink | null {
  return (
    links?.links.find(
      (link) => link.providerId === providerId && link.access === access && isHttps(link.url)
    ) ?? null
  );
}

function safeBundles(links: StreamingLinks | undefined): StreamingBundle[] {
  return links?.bundles.filter((bundle) => isHttps(bundle.url)) ?? [];
}

export function flatrateHref(
  links: StreamingLinks | undefined,
  provider: WatchProviderOffer
): string | null {
  const own = directLink(links, provider.providerId, 'flatrate');
  if (own) return own.url;
  if (provider.providerId !== CANAL_PLUS_PROVIDER_ID) return null;
  return safeBundles(links)[0]?.url ?? null;
}

export function visibleBundles(
  links: StreamingLinks | undefined,
  flatrate: readonly WatchProviderOffer[]
): StreamingBundle[] {
  if (flatrate.some((provider) => provider.providerId === CANAL_PLUS_PROVIDER_ID)) return [];
  return safeBundles(links);
}

function priceOf(link: StreamingLink | null): Price | null {
  return link?.price != null && link.currency
    ? { amount: link.price, currency: link.currency }
    : null;
}

export function storeRows(
  providers: readonly WatchProviderOffer[],
  links: StreamingLinks | undefined,
  watchPageHref: string | null,
  access: StoreAccess
): StoreRow[] {
  return providers
    .filter((provider) => STORE_TYPES.has(provider.type))
    .flatMap((provider) => {
      const link = directLink(links, provider.providerId, access);
      if (!link && provider.type !== access) return [];
      const href = link?.url ?? watchPageHref;
      return href ? [{ row: { provider, href, price: priceOf(link) }, direct: !!link }] : [];
    })
    .sort((a, b) => Number(b.direct) - Number(a.direct))
    .map(({ row }) => row);
}

export function hasStoreOffers(
  providers: readonly WatchProviderOffer[],
  links: StreamingLinks | undefined,
  watchPageHref: string | null
): boolean {
  return (['rent', 'buy'] as const).some(
    (access) => storeRows(providers, links, watchPageHref, access).length > 0
  );
}

export function formatPrice(price: Price, locale: LocaleCode): string {
  try {
    return new Intl.NumberFormat(PRICE_LOCALE[locale], {
      style: 'currency',
      currency: price.currency,
    }).format(price.amount);
  } catch {
    return String(price.amount);
  }
}
