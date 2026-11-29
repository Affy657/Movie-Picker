import type { PaletteCommand } from '@/shared/commands/paletteCommand';

const WORD_SEPARATOR = /[^\p{L}\p{N}]+/u;

export function foldForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function queryWords(query: string): string[] {
  return foldForMatch(query).split(WORD_SEPARATOR).filter(Boolean);
}

function rankOf(command: PaletteCommand, words: readonly string[]): number | null {
  const label = foldForMatch(command.label);
  const keywords = foldForMatch(command.keywords ?? '');
  const haystack = `${label} ${keywords}`;
  if (!words.every((word) => haystack.includes(word))) return null;
  if (label.startsWith(words.join(' '))) return 0;
  const [first = ''] = words;
  return haystack.split(WORD_SEPARATOR).some((word) => word.startsWith(first)) ? 1 : 2;
}

const STRONGEST_RANK_RUN_BY_ENTER = 1;

export function isStrongMatch(command: PaletteCommand, query: string): boolean {
  const rank = rankOf(command, queryWords(query));
  return rank !== null && rank <= STRONGEST_RANK_RUN_BY_ENTER;
}

export function filterCommands(
  commands: readonly PaletteCommand[],
  query: string,
  limit: number
): PaletteCommand[] {
  const words = queryWords(query);
  if (words.length === 0) return commands.slice(0, limit);
  return commands
    .map((command, index) => ({ command, index, rank: rankOf(command, words) }))
    .filter(
      (entry): entry is { command: PaletteCommand; index: number; rank: number } =>
        entry.rank !== null
    )
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.command);
}
