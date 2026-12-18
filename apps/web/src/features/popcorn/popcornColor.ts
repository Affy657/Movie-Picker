type Rgb = [number, number, number];

const BLACK: Rgb = [0, 0, 0];
const TINT = {
  saturationBoost: 1.3,
  lightness: 0.62,
  minStrength: 0.35,
  strengthPerLightness: 2.4,
} as const;

export function popcornRgb(color: string): Rgb {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(color.trim());
  if (hex) {
    const digits = hex[1] ?? '';
    const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
    const value = Number.parseInt(full, 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }
  const channels = /^rgba?\(([^)]*)\)$/i
    .exec(color.trim())?.[1]
    ?.split(/[\s,/]+/)
    .map(Number);
  if (!channels || channels.length < 3 || channels.slice(0, 3).some(Number.isNaN)) return BLACK;
  return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0];
}

function hexOf(channels: ReadonlyArray<number>): string {
  const digits = channels.map((channel) =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, '0')
  );
  return `#${digits.join('')}`;
}

export function popcornMix(from: string, to: string, amount: number): string {
  const start = popcornRgb(from);
  const end = popcornRgb(to);
  const t = Math.min(1, Math.max(0, amount));
  return hexOf(start.map((channel, index) => channel + ((end[index] ?? 0) - channel) * t));
}

export function popcornAlpha(color: string, alpha: number): string {
  return hexOf([...popcornRgb(color), Math.min(1, Math.max(0, alpha)) * 255]);
}

export function popcornVividTint(
  r: number,
  g: number,
  b: number
): { color: string; strength: number } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const chroma = max - min;
  const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1));
  const hue = chroma === 0 ? 0 : hueOf(r / 255, g / 255, b / 255, max, chroma);
  return {
    color: hslToRgb(hue, Math.min(1, saturation * TINT.saturationBoost), TINT.lightness),
    strength: Math.min(1, Math.max(TINT.minStrength, lightness * TINT.strengthPerLightness)),
  };
}

function hueOf(r: number, g: number, b: number, max: number, chroma: number): number {
  if (max === r) return 60 * (((g - b) / chroma + 6) % 6);
  if (max === g) return 60 * ((b - r) / chroma + 2);
  return 60 * ((r - g) / chroma + 4);
}

function hslToRgb(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const base = lightness - chroma / 2;
  const sector = Math.floor(hue / 60) % 6;
  const order: Rgb[] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ];
  return hexOf((order[sector] ?? BLACK).map((channel) => (channel + base) * 255));
}
