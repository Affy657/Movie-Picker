import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { LocaleCode, Translate } from '@/shared/i18n';
import type { MovieReactionKind, MovieReactionSummary } from '@/shared/types/movie';

export type { MovieReactionKind, MovieReactionSummary } from '@/shared/types/movie';

export const MOVIE_REACTIONS: readonly { kind: MovieReactionKind; emoji: string }[] = [
  { kind: 'love', emoji: '❤️' },
  { kind: 'fire', emoji: '🔥' },
  { kind: 'laugh', emoji: '😂' },
  { kind: 'scared', emoji: '😱' },
  { kind: 'bored', emoji: '😴' },
  { kind: 'unsure', emoji: '🤔' },
];

const PALETTE_ORDER = new Map(MOVIE_REACTIONS.map((r, i) => [r.kind, i]));

export const MOVIE_REACTION_EMOJI = Object.fromEntries(
  MOVIE_REACTIONS.map((r) => [r.kind, r.emoji])
) as Record<MovieReactionKind, string>;

const NAMED_PEOPLE = 3;

function withoutOne(pseudos: readonly string[], pseudo: string): string[] {
  const index = pseudos.lastIndexOf(pseudo);
  return index < 0 ? [...pseudos] : pseudos.filter((_, i) => i !== index);
}

function toggled(
  current: MovieReactionSummary | undefined,
  kind: MovieReactionKind,
  viewerPseudo: string
): MovieReactionSummary {
  if (!current) return { reaction: kind, count: 1, pseudos: [viewerPseudo], mine: true };
  if (current.mine) {
    return {
      ...current,
      count: current.count - 1,
      pseudos: withoutOne(current.pseudos, viewerPseudo),
      mine: false,
    };
  }
  return {
    ...current,
    count: current.count + 1,
    pseudos: [...current.pseudos, viewerPseudo],
    mine: true,
  };
}

export function toggleMovieReaction(
  summaries: readonly MovieReactionSummary[],
  kind: MovieReactionKind,
  viewerPseudo: string
): MovieReactionSummary[] {
  const next = toggled(
    summaries.find((s) => s.reaction === kind),
    kind,
    viewerPseudo
  );
  return [...summaries.filter((s) => s.reaction !== kind), next]
    .filter((s) => s.count > 0)
    .sort((a, b) => (PALETTE_ORDER.get(a.reaction) ?? 0) - (PALETTE_ORDER.get(b.reaction) ?? 0));
}

export function reactionPeople(
  summary: MovieReactionSummary,
  viewerPseudo: string | null,
  locale: LocaleCode,
  t: Translate,
  maxNamed = NAMED_PEOPLE
): string {
  const others =
    summary.mine && viewerPseudo ? withoutOne(summary.pseudos, viewerPseudo) : summary.pseudos;
  const you = summary.mine ? [t('movies.reactions.you')] : [];
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  const everyone = [...others, ...you];
  if (summary.count <= maxNamed && everyone.length >= summary.count) return list.format(everyone);
  const shown = [...you, ...others].slice(0, maxNamed);
  const rest = pluralizeCount(
    summary.count - shown.length,
    'movies.reactions.othersOne',
    'movies.reactions.others',
    t
  );
  return list.format([...shown, rest]);
}
