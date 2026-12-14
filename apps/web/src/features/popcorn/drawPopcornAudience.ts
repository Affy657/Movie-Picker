import { dot, withAlpha, type Ctx } from './drawPopcornShapes';
import { popcornAlpha, popcornMix } from './popcornColor';
import { hallGeometry, hallRows, type HallScreen, type PopcornRoomView } from './popcornHall';
import type { PopcornHallPaint } from './popcornPalette';
import type { PopcornRoom } from './popcornRun';

type Size = Pick<PopcornRoomView, 'width' | 'groundY'>;

export type HallCrowdLook = { room: PopcornRoom; fill: number; cheer: boolean; light: number };

const BOX_MARGIN = 1;
const ARMS = { spread: 2.31, reach: 4.2, width: 0.35 } as const;
const HEAD_RADIUS = 7.6;
const SEATED_DROP = 3;
const CHEERING_SHARE = 0.45;
const LIT_BODY = 0.7;
const HEAD_STYLES = 4;
const CURTAIN_FOLDS = 9;
const CURTAIN_GATHER = 0.84;
const CURTAIN_DARKNESS = 0.6;
const FRINGE_HEIGHT = 3;
const USHER = { scale: 0.6, rise: 6, inset: 6 } as const;

function hash(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function headTone(hall: PopcornHallPaint, room: PopcornRoom): { head: string; seat: string } {
  if (room === 'palace') return { head: hall.palaceHead, seat: hall.palaceRowSeat };
  if (room === 'open') return { head: hall.openHead, seat: hall.openRowSeat };
  return { head: hall.blueHead, seat: hall.blueRowSeat };
}

function person(
  layer: Ctx,
  x: number,
  base: number,
  style: number,
  cheer: boolean,
  radius: number
) {
  const shoulders = radius * 2.1;
  const shoulderTop = base - radius * 1.35;
  layer.beginPath();
  layer.moveTo(x - shoulders, base);
  layer.lineTo(x - shoulders, shoulderTop + radius * 0.6);
  layer.quadraticCurveTo(x - shoulders, shoulderTop, x - shoulders + radius * 0.8, shoulderTop);
  layer.lineTo(x + shoulders - radius * 0.8, shoulderTop);
  layer.quadraticCurveTo(x + shoulders, shoulderTop, x + shoulders, shoulderTop + radius * 0.6);
  layer.lineTo(x + shoulders, base);
  layer.closePath();
  layer.fill();
  layer.fillRect(x - radius * 0.45, shoulderTop - radius * 0.6, radius * 0.9, radius * 0.8);
  const headY = base - radius * 2.45;
  layer.beginPath();
  layer.ellipse(x, headY, radius * 0.88, radius, 0, 0, Math.PI * 2);
  layer.fill();
  if (style === 1) dot(layer, x + radius * 0.8, headY - radius * 0.3, radius * 0.5);
  if (style === 2) {
    layer.beginPath();
    layer.ellipse(x, headY - radius * 0.55, radius * 1.4, radius * 0.32, 0, 0, Math.PI * 2);
    layer.fill();
    layer.fillRect(x - radius * 0.8, headY - radius * 1.4, radius * 1.6, radius * 0.9);
  }
  if (style === 3) {
    layer.beginPath();
    layer.ellipse(x, headY + radius * 0.2, radius * 1.15, radius * 1.05, 0, 0, Math.PI * 2);
    layer.fill();
  }
  if (!cheer) return;
  layer.lineWidth = radius * ARMS.width * 2;
  layer.lineCap = 'round';
  layer.beginPath();
  const raised = radius * ARMS.spread;
  layer.moveTo(x - shoulders * 0.7, base - radius * 1.2);
  layer.lineTo(x - raised, base - radius * ARMS.reach);
  layer.moveTo(x + shoulders * 0.7, base - radius * 1.2);
  layer.lineTo(x + raised, base - radius * ARMS.reach);
  layer.stroke();
}

export type HallCrowdBox = { left: number; top: number; width: number; height: number };

export function hallCrowdBox(room: PopcornRoom, size: Size): HallCrowdBox {
  let left = size.width;
  let right = 0;
  let top = size.groundY;
  let bottom = 0;
  for (const row of hallRows(room, size)) {
    const first = row.seats[0];
    const last = row.seats.at(-1);
    if (first === undefined || last === undefined) continue;
    const radius = HEAD_RADIUS * row.scale;
    const reach = radius * (ARMS.spread + ARMS.width);
    const base = row.top + SEATED_DROP * row.scale;
    left = Math.min(left, first + row.seatWidth / 2 - reach);
    right = Math.max(right, last + row.seatWidth / 2 + reach);
    top = Math.min(top, base - radius * (ARMS.reach + ARMS.width));
    bottom = Math.max(bottom, base);
  }
  if (right <= left) return { left: 0, top: 0, width: 1, height: 1 };
  const x = Math.floor(left - BOX_MARGIN);
  const y = Math.floor(top - BOX_MARGIN);
  return {
    left: x,
    top: y,
    width: Math.ceil(right + BOX_MARGIN) - x,
    height: Math.ceil(bottom + BOX_MARGIN) - y,
  };
}

export function paintHallCrowd(
  layer: Ctx,
  hall: PopcornHallPaint,
  size: Size,
  look: HallCrowdLook
) {
  const box = hallCrowdBox(look.room, size);
  const tone = headTone(hall, look.room);
  const body = popcornMix(tone.head, tone.seat, look.light * LIT_BODY);
  layer.translate(-box.left, -box.top);
  layer.fillStyle = body;
  layer.strokeStyle = body;
  hallRows(look.room, size).forEach((row, rowIndex) => {
    row.seats.forEach((x, index) => {
      if (hash(index * 3 + rowIndex * 17) >= look.fill) return;
      const style = Math.floor(hash(index + rowIndex * 9 + 4) * HEAD_STYLES);
      const cheers = look.cheer && hash(index + rowIndex * 5 + 2) < CHEERING_SHARE;
      const base = row.top + SEATED_DROP * row.scale;
      person(layer, x + row.seatWidth / 2, base, style, cheers, HEAD_RADIUS * row.scale);
    });
  });
}

function curtainHalf(
  ctx: Ctx,
  hall: PopcornHallPaint,
  screen: HallScreen,
  { room, side, opening }: { room: PopcornRoom; side: -1 | 1; opening: number }
) {
  const palace = room === 'palace';
  const width = (screen.width / 2) * (1 - CURTAIN_GATHER * opening);
  const left = side < 0 ? screen.x : screen.x + screen.width - width;
  ctx.fillStyle = palace ? hall.palaceCurtain : hall.blueCurtain;
  ctx.fillRect(left, screen.y, width, screen.height);
  const pitch = width / CURTAIN_FOLDS;
  for (let fold = 0; fold < CURTAIN_FOLDS; fold += 1) {
    const x = left + fold * pitch;
    ctx.fillStyle = palace ? hall.palaceCurtainFold : hall.blueCurtainFold;
    ctx.fillRect(x + pitch * 0.55, screen.y, pitch * 0.4, screen.height);
    ctx.fillStyle = palace ? hall.palaceCurtainLight : hall.blueCurtainLight;
    ctx.fillRect(x + pitch * 0.15, screen.y, Math.max(1, pitch * 0.14), screen.height);
  }
  if (!palace) return;
  ctx.fillStyle = hall.palaceGold;
  ctx.fillRect(left, screen.y + screen.height - FRINGE_HEIGHT, width, FRINGE_HEIGHT);
}

export function drawHallCurtains(
  ctx: Ctx,
  hall: PopcornHallPaint,
  screen: HallScreen,
  { room, opening, darkness }: { room: PopcornRoom; opening: number; darkness: number }
) {
  if (room === 'open' || opening >= 1) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(screen.x, screen.y, screen.width, screen.height);
  ctx.clip();
  curtainHalf(ctx, hall, screen, { room, side: -1, opening });
  curtainHalf(ctx, hall, screen, { room, side: 1, opening });
  ctx.fillStyle = hall.night;
  withAlpha(ctx, darkness * CURTAIN_DARKNESS, () =>
    ctx.fillRect(screen.x, screen.y, screen.width, screen.height)
  );
  ctx.restore();
}

export function drawHallUsher(
  ctx: Ctx,
  hall: PopcornHallPaint,
  size: Size,
  { room, progress, time }: { room: PopcornRoom; progress: number; time: number }
) {
  const geometry = hallGeometry(size);
  const x =
    geometry.right - USHER.inset - progress * (geometry.right - geometry.left - USHER.inset * 2);
  ctx.save();
  ctx.translate(x, geometry.floor + USHER.rise);
  ctx.scale(USHER.scale, USHER.scale);
  const beam = ctx.createLinearGradient(-6, -22, -34, 14);
  beam.addColorStop(0, popcornAlpha(hall.usherLamp, 0.5));
  beam.addColorStop(1, popcornAlpha(hall.usherLamp, 0));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-7, -21);
  ctx.lineTo(-46, 12);
  ctx.lineTo(-18, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = headTone(hall, room).head;
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-6, -26);
  ctx.quadraticCurveTo(0, -30, 6, -26);
  ctx.lineTo(8, 0);
  ctx.closePath();
  ctx.fill();
  dot(ctx, 0, -33 + Math.sin(time * 7) * 0.4, 5.5);
  ctx.fillStyle = hall.usherLamp;
  dot(ctx, -7, -21, 1.8);
  ctx.restore();
}
