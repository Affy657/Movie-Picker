import { formatRating } from '@/shared/utils/formatRating';
import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';
import type { CardLocale } from './copy';

export type RatingScaleName = 'five' | 'ten';

export type NightMovie = {
  movieId: string;
  tmdbId: number;
  mediaType: string;
  title: string;
  year: string;
  proposedBy: string;
  score: number;
  votesUp: number;
  votesDown: number;
  myVote: number | null;
  seenBy: string[];
  winner: boolean;
  myRatingOutOf10: number | null;
  posterUrl: string | null;
  runtimeMinutes: number | null;
  ratingOutOf10: number | null;
  seenByMe: boolean;
  mySeenAutomatic: boolean;
};

export type NightCard = {
  kind: 'night';
  slug: string;
  title: string;
  date: string;
  time: string;
  status: string;
  iJoined: boolean;
  participants: string[];
  movies: NightMovie[];
  url: string;
  ratingSource: string;
  ratingScale: RatingScaleName;
  maxVotesPerPerson: number | null;
};

export type Platform = { name: string; logoUrl: string };

export type SearchResult = {
  tmdbId: number;
  mediaType: string;
  title: string;
  year: string;
  tmdbRating: number | null;
  runtimeMinutes: number | null;
  posterUrl: string | null;
  platforms: Platform[];
  alreadyProposed: boolean;
};

export type ProposeTarget = { slug: string; title: string; iJoined: boolean; url: string };

export type SearchCard = {
  kind: 'search';
  items: SearchResult[];
  proposeIn: ProposeTarget | null;
  ratingScale: RatingScaleName;
};

export type Card = NightCard | SearchCard;

export const MAX_SHOWN_MOVIES = 8;
export const FINISHED = 'finished';

type ToolResult = {
  structuredContent?: unknown;
  content?: { type?: string; text?: string }[];
  isError?: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function payloadOf(result: unknown): unknown {
  if (!isRecord(result)) return null;
  const { structuredContent, content } = result as ToolResult;
  if (isRecord(structuredContent)) return structuredContent;
  const text = Array.isArray(content)
    ? content.find((block) => block?.type === 'text')?.text
    : undefined;
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function errorTextOf(result: unknown): string | null {
  if (!isRecord(result) || result.isError !== true) return null;
  const { content } = result as ToolResult;
  const text = Array.isArray(content)
    ? content.find((block) => block?.type === 'text')?.text
    : undefined;
  return typeof text === 'string' && text !== '' ? text : 'error';
}

const scaleOf = (value: unknown): RatingScaleName => (value === 'ten' ? 'ten' : 'five');

export function readCard(result: unknown): Card | null {
  const payload = payloadOf(result);
  if (!isRecord(payload)) return null;
  if (typeof payload.slug === 'string' && Array.isArray(payload.movies)) {
    return {
      ...(payload as Omit<NightCard, 'kind'>),
      kind: 'night',
      ratingScale: scaleOf(payload.ratingScale),
    };
  }
  if (Array.isArray(payload.items) && 'proposeIn' in payload) {
    return {
      ...(payload as Omit<SearchCard, 'kind'>),
      kind: 'search',
      ratingScale: scaleOf(payload.ratingScale),
    };
  }
  return null;
}

const LOCALE_TAG: Record<CardLocale, string> = { fr: 'fr-FR', en: 'en-GB' };

export function ratingText(
  outOf10: number | null | undefined,
  scale: RatingScaleName,
  locale: CardLocale
): string | null {
  if (outOf10 == null || !Number.isFinite(outOf10) || outOf10 <= 0) return null;
  return formatRating(outOf10, scale, LOCALE_TAG[locale], { decimals: 1, withMax: false });
}

export function runtimeText(minutes: number | null | undefined): string | null {
  return formatRuntimeMinutes(minutes);
}

export function starsText(stars: number, locale: CardLocale): string {
  return new Intl.NumberFormat(LOCALE_TAG[locale], { maximumFractionDigits: 1 }).format(stars);
}

export function scoreText(score: number): string {
  return score > 0 ? `+${score}` : String(score);
}

export function nightWhen(date: string, time: string, locale: CardLocale): string {
  const [year, month, day] = date.split('-').map((part) => Number.parseInt(part, 10));
  const valid = [year, month, day].every((part) => part !== undefined && Number.isFinite(part));
  const dayText = valid
    ? new Intl.DateTimeFormat(LOCALE_TAG[locale], {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date(year as number, (month as number) - 1, day as number))
    : date;
  const dayLabel = dayText.charAt(0).toUpperCase() + dayText.slice(1);
  return time ? `${dayLabel}, ${timeText(time, locale)}` : dayLabel;
}

function timeText(time: string, locale: CardLocale): string {
  const [hours, minutes] = time.split(':').map((part) => Number.parseInt(part, 10));
  if (hours === undefined || !Number.isFinite(hours)) return time;
  const rest = minutes !== undefined && Number.isFinite(minutes) ? minutes : 0;
  if (locale === 'en') return `${hours}:${String(rest).padStart(2, '0')}`;
  return rest === 0 ? `${hours}\u00a0h` : `${hours}\u00a0h\u00a0${String(rest).padStart(2, '0')}`;
}

export function shownMovies(card: NightCard): NightMovie[] {
  const ranked = card.movies
    .map((movie, index) => ({ movie, index }))
    .sort(
      (a, b) =>
        Number(b.movie.winner) - Number(a.movie.winner) ||
        b.movie.score - a.movie.score ||
        a.index - b.index
    )
    .map(({ movie }) => movie);
  return ranked.slice(0, MAX_SHOWN_MOVIES);
}

export function votesUsed(card: NightCard): number {
  return card.movies.filter((movie) => movie.myVote != null && movie.myVote !== 0).length;
}

export function canVote(card: NightCard): boolean {
  return card.iJoined && card.status !== FINISHED;
}

export function voteLimitReached(card: NightCard): boolean {
  return card.maxVotesPerPerson != null && votesUsed(card) >= card.maxVotesPerPerson;
}

export function winnerToRate(card: NightCard): NightMovie | null {
  if (card.status !== FINISHED) return null;
  return card.movies.find((movie) => movie.winner) ?? null;
}

export function nextStars(current: number, tapped: number): number {
  return current === tapped ? tapped - 0.5 : tapped;
}

export function initialsOf(name: string): string {
  const letter = [...name.trim()][0];
  return letter ? letter.toUpperCase() : '?';
}

export const AVATAR_TONES = 6;

export function avatarToneOf(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return hash % AVATAR_TONES;
}
