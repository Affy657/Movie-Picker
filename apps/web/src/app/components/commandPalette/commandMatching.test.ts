import { describe, expect, it } from 'vitest';
import { Moon } from 'lucide-react';
import type { PaletteCommand } from '@/shared/commands/paletteCommand';
import { filterCommands } from './commandMatching';

function command(id: string, label: string, keywords?: string): PaletteCommand {
  return { id, label, keywords, icon: Moon };
}

const commands = [
  command('create', 'Créer une soirée'),
  command('dark', 'Thème sombre', 'apparence dark nuit'),
  command('light', 'Thème clair', 'apparence light'),
  command('notifications', 'Notifications'),
  command('accent-blue', 'Couleur d’accent : Bleu'),
];

const ids = (found: PaletteCommand[]) => found.map((item) => item.id);

describe('filterCommands', () => {
  it('ignores accents and case', () => {
    expect(ids(filterCommands(commands, 'THE', 10))).toEqual(['dark', 'light']);
    expect(ids(filterCommands(commands, 'soiree', 10))).toEqual(['create']);
  });

  it('matches the keywords as well as the label', () => {
    expect(ids(filterCommands(commands, 'dark', 10))).toEqual(['dark']);
  });

  it('needs every typed word, in any order', () => {
    expect(ids(filterCommands(commands, 'sombre theme', 10))).toEqual(['dark']);
    expect(ids(filterCommands(commands, 'sombre clair', 10))).toEqual([]);
  });

  it('puts a label that starts with the query first, then a word that does, then the rest', () => {
    expect(ids(filterCommands(commands, 'n', 10))).toEqual([
      'notifications',
      'dark',
      'create',
      'light',
      'accent-blue',
    ]);
  });

  it('keeps no more than the limit', () => {
    expect(filterCommands(commands, 'e', 2)).toHaveLength(2);
  });

  it('keeps every command in its order when nothing is typed', () => {
    expect(ids(filterCommands(commands, '   ', 10))).toEqual(ids(commands));
  });
});
