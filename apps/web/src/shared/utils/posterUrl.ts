import { publicImageUrl } from '@/shared/api/client';

const TMDB_POSTER_SIZE_SEGMENT = /\/t\/p\/w\d+\//i;
const RELAY_POSTER_SIZE_SEGMENT = /\/(api|cdn)\/v1\/posters\/tmdb\/w\d+\//;
const RELAY_POSTER_SIZES = new Set(['w92', 'w185', 'w342', 'w500', 'w780']);
const LIST_SRCSET_SIZES = ['w92', 'w185', 'w342'];
const RELAY_SRCSET_SIZES = [...LIST_SRCSET_SIZES, 'w500'];

function relayPosterAtSize(u: URL, size: string): string | undefined {
  if (!RELAY_POSTER_SIZE_SEGMENT.test(u.pathname) || !RELAY_POSTER_SIZES.has(size)) {
    return undefined;
  }
  const resized = new URL(u);
  resized.pathname = u.pathname.replace(
    RELAY_POSTER_SIZE_SEGMENT,
    (_segment, prefix: string) => `/${prefix}/v1/posters/tmdb/${size}/`
  );
  return resized.toString();
}

export function tmdbPosterSrcForListDisplay(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    const relayed = relayPosterAtSize(u, 'w185');
    if (relayed) return relayed;
    if (u.protocol !== 'https:' || u.hostname !== 'image.tmdb.org') return url;
    if (!TMDB_POSTER_SIZE_SEGMENT.test(u.pathname)) return url;
    u.pathname = u.pathname.replace(TMDB_POSTER_SIZE_SEGMENT, '/t/p/w185/');
    return u.toString();
  } catch {
    return url;
  }
}

const TMDB_SIZED_POSTER_SEGMENT = /\/t\/p\/(w\d+|original)\//i;

export function posterSrcAtSize(url: string | undefined, size: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    const relayed = relayPosterAtSize(u, size);
    if (relayed) return relayed;
    if (u.protocol !== 'https:' || u.hostname !== 'image.tmdb.org') return url;
    if (!TMDB_SIZED_POSTER_SEGMENT.test(u.pathname)) return url;
    u.pathname = u.pathname.replace(TMDB_SIZED_POSTER_SEGMENT, `/t/p/${size}/`);
    return u.toString();
  } catch {
    return url;
  }
}

export function posterImageSrc(posterPath: string | null | undefined): string | undefined {
  if (posterPath == null) return undefined;
  const trimmed = posterPath.trim();
  if (trimmed === '') return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const p = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return publicImageUrl(p);
}

export function tmdbPosterSrcSetForList(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (RELAY_POSTER_SIZE_SEGMENT.test(u.pathname)) {
      return RELAY_SRCSET_SIZES.map(
        (size) => `${relayPosterAtSize(u, size)} ${size.slice(1)}w`
      ).join(', ');
    }
    if (u.protocol !== 'https:' || u.hostname !== 'image.tmdb.org') return undefined;
    if (!TMDB_POSTER_SIZE_SEGMENT.test(u.pathname)) return undefined;
    const base = u.pathname;
    const make = (size: string) => {
      const replacement = `/t/p/${size}/`;
      return `https://${u.hostname}${base.replace(TMDB_POSTER_SIZE_SEGMENT, replacement)}`;
    };
    return LIST_SRCSET_SIZES.map((size) => `${make(size)} ${size.slice(1)}w`).join(', ');
  } catch {
    return undefined;
  }
}

const BACKDROP_SRCSET_WIDTHS: ReadonlyArray<readonly [string, number]> = [
  ['w780', 780],
  ['w1280', 1280],
];

export function tmdbBackdropSrcSet(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'image.tmdb.org') return undefined;
    if (!TMDB_SIZED_POSTER_SEGMENT.test(u.pathname)) return undefined;
    return BACKDROP_SRCSET_WIDTHS.map(
      ([size, width]) => `${posterSrcAtSize(url, size)} ${width}w`
    ).join(', ');
  } catch {
    return undefined;
  }
}
