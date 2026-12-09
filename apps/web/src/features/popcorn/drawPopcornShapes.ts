export type Ctx = CanvasRenderingContext2D;

export const FULL_TURN = Math.PI * 2;

export function roundRect(
  ctx: Ctx,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, radius);
  else ctx.rect(x, y, width, height);
  ctx.fill();
}

export function dot(ctx: Ctx, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL_TURN);
  ctx.fill();
}

export function withAlpha(ctx: Ctx, alpha: number, draw: () => void) {
  const previous = ctx.globalAlpha;
  ctx.globalAlpha = previous * Math.min(1, Math.max(0, alpha));
  draw();
  ctx.globalAlpha = previous;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
