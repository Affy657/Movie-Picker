import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { PaletteCommand } from './paletteCommand';

export interface PageCommands {
  label: string;
  commands: readonly PaletteCommand[];
}

let shown: { owner: object; group: PageCommands } | null = null;
const listeners = new Set<() => void>();

function show(next: typeof shown): void {
  shown = next;
  for (const listener of listeners) listener();
}

export function readPageCommands(): PageCommands | null {
  return shown && shown.group.commands.length > 0 ? shown.group : null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useShownPageCommands(): PageCommands | null {
  return useSyncExternalStore(subscribe, readPageCommands, () => null);
}

export function usePageCommands(label: string, commands: readonly PaletteCommand[]): void {
  const owner = useRef({}).current;
  useLayoutEffect(() => {
    show({ owner, group: { label, commands } });
  });
  useLayoutEffect(
    () => () => {
      if (shown?.owner === owner) show(null);
    },
    [owner]
  );
}
