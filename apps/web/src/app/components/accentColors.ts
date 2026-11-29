import type { TranslationKey } from '@/shared/i18n';
import type { AccentColor } from '@/shared/types/theme';

export const PICKER_COLORS = [
  'blue',
  'teal',
  'green',
  'lime',
  'gold',
  'orange',
  'pink',
  'purple',
] as const satisfies readonly AccentColor[];
export type PickerColor = (typeof PICKER_COLORS)[number];

export const SWATCH_COLORS: Record<PickerColor, string> = {
  blue: 'var(--color-accent-swatch-blue)',
  teal: 'var(--color-accent-swatch-teal)',
  green: 'var(--color-accent-swatch-green)',
  lime: 'var(--color-accent-swatch-lime)',
  gold: 'var(--color-accent-swatch-gold)',
  orange: 'var(--color-accent-swatch-orange)',
  pink: 'var(--color-accent-swatch-pink)',
  purple: 'var(--color-accent-swatch-purple)',
};

export const ACCENT_LABEL_KEY: Record<PickerColor, TranslationKey> = {
  blue: 'auth.account.accentColorOptions.blue',
  teal: 'auth.account.accentColorOptions.teal',
  green: 'auth.account.accentColorOptions.green',
  lime: 'auth.account.accentColorOptions.lime',
  gold: 'auth.account.accentColorOptions.gold',
  orange: 'auth.account.accentColorOptions.orange',
  pink: 'auth.account.accentColorOptions.pink',
  purple: 'auth.account.accentColorOptions.purple',
};

export function toPickerColor(color: AccentColor): PickerColor {
  return (PICKER_COLORS as readonly string[]).includes(color) ? (color as PickerColor) : 'blue';
}
