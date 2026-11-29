import { createContext, useContext } from 'react';

export const CommandPaletteContext = createContext<(() => void) | null>(null);

const nothingToOpen = () => undefined;

export function useOpenCommandPalette(): () => void {
  return useContext(CommandPaletteContext) ?? nothingToOpen;
}
