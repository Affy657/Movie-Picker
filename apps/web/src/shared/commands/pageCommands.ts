import { useLayoutEffect, useRef } from 'react';
import type { PaletteCommand } from './paletteCommand';

export interface PageCommands {
  label: string;
  commands: readonly PaletteCommand[];
}

let shown: { owner: object; group: PageCommands } | null = null;

export function readPageCommands(): PageCommands | null {
  return shown && shown.group.commands.length > 0 ? shown.group : null;
}

export function usePageCommands(label: string, commands: readonly PaletteCommand[]): void {
  const owner = useRef({}).current;
  useLayoutEffect(() => {
    shown = { owner, group: { label, commands } };
  });
  useLayoutEffect(
    () => () => {
      if (shown?.owner === owner) shown = null;
    },
    [owner]
  );
}
