import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { PaletteCommand } from './paletteCommand';

interface PageCommands {
  label: string;
  commands: readonly PaletteCommand[];
}

let shown: { owner: object; signature: string; group: PageCommands } | null = null;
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

function signatureOf(label: string, commands: readonly PaletteCommand[]): string {
  return JSON.stringify([
    label,
    commands.map(({ id, label: name, keywords, detail, current, swatch, to }) => [
      id,
      name,
      keywords,
      detail,
      current,
      swatch,
      to,
    ]),
  ]);
}

export function usePageCommands(label: string, commands: readonly PaletteCommand[]): void {
  const owner = useRef({}).current;
  const latest = useRef(commands);
  useLayoutEffect(() => {
    latest.current = commands;
    const signature = signatureOf(label, commands);
    if (shown?.owner === owner && shown.signature === signature) return;
    const runLatest = (id: string) => () =>
      latest.current.find((command) => command.id === id)?.run?.();
    show({
      owner,
      signature,
      group: {
        label,
        commands: commands.map((command) =>
          command.run ? { ...command, run: runLatest(command.id) } : command
        ),
      },
    });
  });
  useLayoutEffect(
    () => () => {
      if (shown?.owner === owner) show(null);
    },
    [owner]
  );
}
