import type { LucideIcon } from 'lucide-react';

export interface PaletteNotice {
  title: string;
  description: string;
}

export type PaletteCommandOutcome = void | PaletteNotice | Promise<void | PaletteNotice>;

export interface PaletteCommand {
  id: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
  detail?: string;
  current?: boolean;
  swatch?: string;
  to?: string;
  run?: () => PaletteCommandOutcome;
}
