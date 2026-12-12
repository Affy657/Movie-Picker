import type { MovieData } from '@/shared/types/movie';
import { readCssToken } from '@/shared/utils/cssToken';
import { wheelColorIndex, type WheelSlice } from '@/features/events/lib/wheelGeometry';

export const WHEEL_SIZE = 460;

const CENTER = WHEEL_SIZE / 2;
const RADIUS = WHEEL_SIZE * 0.405;
const RIM_RADIUS = RADIUS + WHEEL_SIZE * 0.04;
const RIM_WIDTH = WHEEL_SIZE * 0.06;
const BULB_COUNT = 28;
const BULB_RADIUS = WHEEL_SIZE * 0.0105;
const BULB_GLOW_BLUR = 8;
const HUB_RADIUS = WHEEL_SIZE * 0.06;
const HUB_DOT_SHARE = 0.28;
const PIN_HEIGHT = WHEEL_SIZE * 0.085;
const PIN_WIDTH = WHEEL_SIZE * 0.052;
const PIN_TOP = CENTER - RADIUS - WHEEL_SIZE * 0.075;
const LABEL_OUTER = RADIUS * 0.92;
const LABEL_INNER = RADIUS * 0.2;
const LABEL_MAX_WIDTH = LABEL_OUTER - LABEL_INNER;
const LABEL_ARC_SHARE = 0.44;
const LABEL_LINE_HEIGHT = 1.12;
const LABEL_OPTICAL_NUDGE = 0.06;
const ONE_LINE_CLEARANCE = 1.1;
const TWO_LINES_CLEARANCE = 2.35;
const TWO_LINES_MIN_WIDTH = LABEL_MAX_WIDTH * 0.6;
const MAX_FONT = Math.round(WHEEL_SIZE * 0.037);
const MIN_FONT = 10;
const WINNER_EDGE_WIDTH = 3;

export const WHEEL_SEGMENT_TOKENS = [
  '--color-wheel-0',
  '--color-wheel-1',
  '--color-wheel-2',
  '--color-wheel-3',
  '--color-wheel-4',
  '--color-wheel-5',
] as const;

export type WheelPalette = Readonly<{
  segments: readonly string[];
  label: string;
  labelShadow: string;
  divider: string;
  dim: string;
  rim: string;
  bulb: string;
  bulbOff: string;
  bulbGlow: string;
  hub: string;
  accent: string;
  pointerStroke: string;
  pointerShadow: string;
  fontFamily: string;
}>;

export function readWheelPalette(element: Element): WheelPalette {
  return {
    segments: WHEEL_SEGMENT_TOKENS.map((token) => readCssToken(token, element)),
    label: readCssToken('--color-wheel-label', element),
    labelShadow: readCssToken('--color-wheel-label-shadow', element),
    divider: readCssToken('--color-wheel-divider', element),
    dim: readCssToken('--color-wheel-dim', element),
    rim: readCssToken('--color-wheel-rim', element),
    bulb: readCssToken('--color-wheel-bulb', element),
    bulbOff: readCssToken('--color-wheel-bulb-off', element),
    bulbGlow: readCssToken('--color-wheel-bulb-glow', element),
    hub: readCssToken('--color-wheel-hub', element),
    accent: readCssToken('--color-primary', element),
    pointerStroke: readCssToken('--color-wheel-pointer-stroke', element),
    pointerShadow: readCssToken('--color-wheel-pointer-shadow', element),
    fontFamily: readCssToken('--font-body', element),
  };
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let kept = text;
  while (kept.length > 1 && ctx.measureText(`${kept.trimEnd()}…`).width > maxWidth) {
    kept = kept.slice(0, -1);
  }
  return `${kept.trimEnd()}…`;
}

function widthClearOfNeighbours(sweep: number, font: number, clearance: number): number {
  return Math.min(LABEL_MAX_WIDTH, LABEL_OUTER - (font * clearance) / sweep);
}

function labelLines(
  ctx: CanvasRenderingContext2D,
  title: string,
  sweep: number,
  font: number
): string[] {
  const oneLineWidth = widthClearOfNeighbours(sweep, font, ONE_LINE_CLEARANCE);
  const twoLinesWidth = widthClearOfNeighbours(sweep, font, TWO_LINES_CLEARANCE);
  const fitsOnOneLine = ctx.measureText(title).width <= oneLineWidth;
  if (fitsOnOneLine || twoLinesWidth < TWO_LINES_MIN_WIDTH) {
    return [truncateToWidth(ctx, title, oneLineWidth)];
  }
  const words = title.split(' ').filter(Boolean);
  let first = '';
  let taken = 0;
  while (taken < words.length) {
    const candidate = first ? `${first} ${words[taken]}` : (words[taken] ?? '');
    if (ctx.measureText(candidate).width > twoLinesWidth) break;
    first = candidate;
    taken++;
  }
  if (!first) return [truncateToWidth(ctx, title, oneLineWidth)];
  const rest = words.slice(taken).join(' ');
  return rest ? [first, truncateToWidth(ctx, rest, twoLinesWidth)] : [first];
}

function fontForArc(sweep: number): number {
  return Math.floor(sweep * RADIUS * LABEL_ARC_SHARE);
}

function sliceStartAngle(slice: WheelSlice, rotation: number): number {
  return -Math.PI / 2 + rotation + slice.start;
}

function slicePath(ctx: CanvasRenderingContext2D, slice: WheelSlice, rotation: number): void {
  const start = sliceStartAngle(slice, rotation);
  ctx.beginPath();
  ctx.moveTo(CENTER, CENTER);
  ctx.arc(CENTER, CENTER, RADIUS, start, start + slice.sweep);
  ctx.closePath();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  title: string,
  slice: WheelSlice,
  rotation: number,
  font: number,
  palette: WheelPalette
): void {
  const middle = sliceStartAngle(slice, rotation) + slice.sweep / 2;
  const readsRightToLeft = Math.cos(middle) < 0;
  ctx.save();
  ctx.translate(CENTER, CENTER);
  ctx.rotate(readsRightToLeft ? middle + Math.PI : middle);
  ctx.textBaseline = 'middle';
  ctx.textAlign = readsRightToLeft ? 'left' : 'right';
  ctx.font = `700 ${font}px ${palette.fontFamily}`;
  const lines = labelLines(ctx, title, slice.sweep, font);
  ctx.shadowColor = palette.labelShadow;
  ctx.shadowBlur = 4;
  ctx.fillStyle = palette.label;
  const x = readsRightToLeft ? -LABEL_OUTER : LABEL_OUTER;
  for (const [index, line] of lines.entries()) {
    const y = (index - (lines.length - 1) / 2) * font * LABEL_LINE_HEIGHT;
    ctx.fillText(line, x, y + font * LABEL_OPTICAL_NUDGE);
  }
  ctx.restore();
}

export type DiscOptions = Readonly<{ winnerIndex: number; lit: boolean }>;

export function drawDisc(
  ctx: CanvasRenderingContext2D,
  movies: readonly MovieData[],
  slices: readonly WheelSlice[],
  rotation: number,
  palette: WheelPalette,
  { winnerIndex, lit }: DiscOptions
): void {
  const evenFont = Math.min(MAX_FONT, fontForArc((2 * Math.PI) / Math.max(1, slices.length)));
  for (const [index, slice] of slices.entries()) {
    slicePath(ctx, slice, rotation);
    const colorIndex = wheelColorIndex(index, slices.length, palette.segments.length);
    ctx.fillStyle = palette.segments[colorIndex] ?? '';
    ctx.fill();
    ctx.strokeStyle = palette.divider;
    ctx.lineWidth = 2;
    ctx.stroke();
    const font = Math.max(MIN_FONT, Math.min(evenFont, fontForArc(slice.sweep)));
    drawLabel(ctx, movies[index]?.title ?? '', slice, rotation, font, palette);
    if (lit && index !== winnerIndex) {
      slicePath(ctx, slice, rotation);
      ctx.fillStyle = palette.dim;
      ctx.fill();
    }
  }
  const winner = slices[winnerIndex];
  if (!lit || !winner) return;
  const start = sliceStartAngle(winner, rotation);
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, RADIUS - WINNER_EDGE_WIDTH / 2, start, start + winner.sweep);
  ctx.strokeStyle = palette.bulb;
  ctx.lineWidth = WINNER_EDGE_WIDTH;
  ctx.stroke();
}

export function drawRim(
  ctx: CanvasRenderingContext2D,
  rotation: number,
  palette: WheelPalette,
  isLit: (bulb: number) => boolean
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, RIM_RADIUS, 0, 2 * Math.PI);
  ctx.lineWidth = RIM_WIDTH;
  ctx.strokeStyle = palette.rim;
  ctx.stroke();
  for (let bulb = 0; bulb < BULB_COUNT; bulb++) {
    const angle = (bulb / BULB_COUNT) * 2 * Math.PI + rotation;
    const lit = isLit(bulb);
    ctx.beginPath();
    ctx.arc(
      CENTER + Math.cos(angle) * RIM_RADIUS,
      CENTER + Math.sin(angle) * RIM_RADIUS,
      BULB_RADIUS,
      0,
      2 * Math.PI
    );
    ctx.fillStyle = lit ? palette.bulb : palette.bulbOff;
    ctx.shadowColor = lit ? palette.bulbGlow : 'transparent';
    ctx.shadowBlur = lit ? BULB_GLOW_BLUR : 0;
    ctx.fill();
  }
  ctx.restore();
}

export function drawHubAndPin(
  ctx: CanvasRenderingContext2D,
  palette: WheelPalette,
  kick: number
): void {
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, HUB_RADIUS, 0, 2 * Math.PI);
  ctx.fillStyle = palette.hub;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, HUB_RADIUS * HUB_DOT_SHARE, 0, 2 * Math.PI);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  const headY = PIN_HEIGHT * 0.22;
  ctx.save();
  ctx.translate(CENTER, PIN_TOP);
  ctx.rotate(kick);
  ctx.beginPath();
  ctx.moveTo(0, PIN_HEIGHT);
  ctx.bezierCurveTo(
    -PIN_WIDTH * 0.15,
    PIN_HEIGHT * 0.7,
    -PIN_WIDTH / 2,
    PIN_HEIGHT * 0.45,
    -PIN_WIDTH / 2,
    headY
  );
  ctx.arc(0, headY, PIN_WIDTH / 2, Math.PI, 0);
  ctx.bezierCurveTo(
    PIN_WIDTH / 2,
    PIN_HEIGHT * 0.45,
    PIN_WIDTH * 0.15,
    PIN_HEIGHT * 0.7,
    0,
    PIN_HEIGHT
  );
  ctx.closePath();
  ctx.fillStyle = palette.accent;
  ctx.shadowColor = palette.pointerShadow;
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.pointerStroke;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, headY, PIN_WIDTH * 0.14, 0, 2 * Math.PI);
  ctx.fillStyle = palette.pointerStroke;
  ctx.fill();
  ctx.restore();
}
