import { dot, FULL_TURN, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import type { PopcornLayers } from './popcornLayers';
import type { PopcornPaint, PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import {
  POPCORN_PLAYER,
  type PopcornBonusKind,
  type PopcornKernel,
  type PopcornObstacle,
  type PopcornPhase,
} from './popcornRun';

export type PopcornBucketPose = {
  phase: PopcornPhase;
  groundY: number;
  y: number;
  vy: number;
  squash: number;
  deathTime: number;
};

const CROWN: ReadonlyArray<readonly [number, number, number]> = [
  [6, 7, 5],
  [12, 4, 6],
  [20, 3, 6],
  [27, 6, 5],
  [29, 8, 4],
  [3, 8, 4],
  [16, 7, 6],
];

const DEATH_TILT = 1.15;
const DEATH_TILT_SECONDS = 0.22;
const BLINK_PERIOD = 3.2;
const BLINK_SECONDS = 0.12;
const SPRITE_MARGIN = 10;
const KERNEL_GLOW = 14;

function groundShadow(ctx: Ctx, palette: PopcornPalette, x: number, y: number, radius: number) {
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, 2.5, 0, 0, FULL_TURN);
  ctx.fill();
}

function trapezoid(
  ctx: Ctx,
  left: number,
  right: number,
  top: number,
  base: number,
  inset: number
) {
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right - inset, base);
  ctx.lineTo(left + inset, base);
  ctx.closePath();
  ctx.fill();
}

function viewerLook(palette: PopcornPalette, look: number) {
  if (look === 1)
    return {
      body: palette.viewerTeal,
      shade: palette.viewerTealShade,
      head: palette.viewerTealHead,
      rim: palette.viewerTealRim,
    };
  if (look === 2)
    return {
      body: palette.viewerPink,
      shade: palette.viewerPinkShade,
      head: palette.viewerPinkHead,
      rim: palette.viewerPinkRim,
    };
  return {
    body: palette.viewer,
    shade: palette.viewerShade,
    head: palette.viewerHead,
    rim: palette.viewerRim,
  };
}

function drawViewer(ctx: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle, top: number) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  const centreX = x + width / 2;
  const body = Math.max(0, obstacle.height - 12);
  const look = viewerLook(palette, obstacle.look ?? 0);
  ctx.fillStyle = look.rim;
  roundRect(ctx, x - 1.5, top + 10.5, width + 3, body + 1.5, 10);
  dot(ctx, centreX, top + 8, 10);
  ctx.fillStyle = look.body;
  roundRect(ctx, x, top + 12, width, body, 9);
  ctx.fillStyle = look.head;
  dot(ctx, centreX, top + 8, 8.5);
  if (body > 10) {
    ctx.fillStyle = look.shade;
    roundRect(ctx, x + width * 0.62, top + 14, width * 0.38 - 1, body - 3, 6);
  }
  ctx.fillStyle = palette.eyeWhite;
  dot(ctx, centreX - 3, top + 7, 2.2);
  dot(ctx, centreX + 3, top + 7, 2.2);
  ctx.fillStyle = palette.eye;
  dot(ctx, centreX - 2.4, top + 7.4, 1.1);
  dot(ctx, centreX + 3.6, top + 7.4, 1.1);
}

function paintPlane(ctx: Ctx, paint: PopcornPaint, width: number, height: number) {
  const nose = -width / 2 - 3;
  const tail = width / 2 + 3;
  const top = -height / 2 - 2;
  const bottom = height / 2 + 1;
  ctx.fillStyle = paint.slate300;
  ctx.beginPath();
  ctx.moveTo(nose, 1);
  ctx.lineTo(tail - 2, top + 2);
  ctx.lineTo(tail - 7, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = paint.slate50;
  ctx.beginPath();
  ctx.moveTo(nose, 1);
  ctx.lineTo(tail, top + 5);
  ctx.lineTo(tail - 5, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = paint.slate400;
  ctx.beginPath();
  ctx.moveTo(nose + 4, 2);
  ctx.lineTo(tail - 5, 2.5);
  ctx.lineTo(tail - 9, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = paint.slate500;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(nose + 1, 1.2);
  ctx.lineTo(tail - 5, 2.5);
  ctx.stroke();
  ctx.strokeStyle = paint.slate200A45;
  ctx.beginPath();
  ctx.moveTo(tail + 4, -1);
  ctx.lineTo(tail + 13, -1);
  ctx.moveTo(tail + 3, 4);
  ctx.lineTo(tail + 9, 4);
  ctx.stroke();
}

function drawPlane(
  ctx: Ctx,
  paint: PopcornPaint,
  obstacle: PopcornObstacle,
  top: number,
  time: number
) {
  const { width, height } = obstacle;
  ctx.save();
  ctx.translate(Math.round(obstacle.x) + width / 2, top + height / 2);
  ctx.rotate(-0.06 + Math.sin(time * 4) * 0.06);
  paintPlane(ctx, paint, width, height);
  ctx.restore();
}

function drawSoda(
  ctx: Ctx,
  paint: PopcornPaint,
  obstacle: PopcornObstacle,
  top: number,
  base: number
) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  const rim = top + 9;
  ctx.fillStyle = paint.red500;
  trapezoid(ctx, x, x + width, rim, base, 3.5);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, rim);
  ctx.lineTo(x + width, rim);
  ctx.lineTo(x + width - 3.5, base);
  ctx.lineTo(x + 3.5, base);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = paint.gray502;
  ctx.beginPath();
  ctx.moveTo(x - 2, rim + 12);
  ctx.quadraticCurveTo(x + width * 0.25, rim + 8, x + width * 0.5, rim + 12);
  ctx.quadraticCurveTo(x + width * 0.75, rim + 16, x + width + 2, rim + 12);
  ctx.lineTo(x + width + 2, rim + 19);
  ctx.quadraticCurveTo(x + width * 0.75, rim + 23, x + width * 0.5, rim + 19);
  ctx.quadraticCurveTo(x + width * 0.25, rim + 15, x - 2, rim + 19);
  ctx.fill();
  ctx.fillStyle = paint.amber400;
  dot(ctx, x + width * 0.42, rim + 15.5, 2.2);
  ctx.fillStyle = paint.slate900A20;
  ctx.fillRect(x + width * 0.66, rim, width, base - rim);
  ctx.fillStyle = paint.whiteA30;
  ctx.fillRect(x + 3.5, rim + 2, 2, base - rim - 4);
  ctx.restore();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = paint.slate50;
  ctx.beginPath();
  ctx.moveTo(x + width * 0.56, rim - 2);
  ctx.lineTo(x + width * 0.68, top - 6);
  ctx.lineTo(x + width * 0.9, top - 9);
  ctx.stroke();
  ctx.strokeStyle = paint.red500;
  ctx.setLineDash([2, 2.5]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = paint.slate100;
  ctx.beginPath();
  ctx.moveTo(x - 1.5, rim + 1);
  ctx.quadraticCurveTo(x + width / 2, rim - 9, x + width + 1.5, rim + 1);
  ctx.fill();
  roundRect(ctx, x - 2, rim - 1, width + 4, 3.5, 1.5);
}

function filmCan(
  ctx: Ctx,
  paint: PopcornPaint,
  left: number,
  top: number,
  width: number,
  label: string
) {
  ctx.fillStyle = paint.slate400;
  roundRect(ctx, left, top, width, 8, 2);
  ctx.fillStyle = paint.slate300;
  roundRect(ctx, left - 1, top, width + 2, 2.5, 1.2);
  ctx.fillStyle = paint.slate500;
  ctx.fillRect(left + 1, top + 6.5, width - 2, 1.5);
  ctx.fillStyle = label;
  ctx.fillRect(left + width * 0.36, top + 3.2, width * 0.28, 3);
}

function drawFilmStack(ctx: Ctx, paint: PopcornPaint, obstacle: PopcornObstacle, base: number) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  filmCan(ctx, paint, x, base - 8, width, paint.red500);
  filmCan(ctx, paint, x + 2, base - 16, width - 3, paint.blue500);
  filmCan(ctx, paint, x, base - 24, width - 1, paint.amber500);
  const centreX = x + width / 2;
  const centreY = base - 24 - 14.5;
  ctx.fillStyle = paint.slate200;
  dot(ctx, centreX, centreY, 15);
  ctx.strokeStyle = paint.slate400;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(centreX, centreY, 13, 0, FULL_TURN);
  ctx.stroke();
  ctx.fillStyle = paint.slate800;
  for (let hole = 0; hole < 3; hole++) {
    const angle = hole * (FULL_TURN / 3) - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(centreX, centreY, 10.5, angle - 0.62, angle + 0.62);
    ctx.arc(centreX, centreY, 5, angle + 0.5, angle - 0.5, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = paint.slate400;
  dot(ctx, centreX, centreY, 3.6);
  ctx.fillStyle = paint.slate700;
  dot(ctx, centreX, centreY, 1.4);
  ctx.strokeStyle = paint.slate900;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(centreX + 11, centreY + 7);
  ctx.quadraticCurveTo(x + width + 5, base - 26, x + width + 2, base - 18);
  ctx.stroke();
}

function stanchionPost(ctx: Ctx, paint: PopcornPaint, centreX: number, top: number, base: number) {
  ctx.fillStyle = paint.amber700;
  ctx.beginPath();
  ctx.ellipse(centreX, base - 2, 6, 2.5, 0, 0, FULL_TURN);
  ctx.fill();
  ctx.fillStyle = paint.amber500;
  ctx.fillRect(centreX - 2, top + 4, 4, base - top - 6);
  ctx.fillStyle = paint.amber200;
  ctx.fillRect(centreX - 2, top + 4, 1.4, base - top - 6);
  ctx.fillStyle = paint.amber500;
  dot(ctx, centreX, top + 3.5, 3.6);
  ctx.fillStyle = paint.amber200;
  dot(ctx, centreX - 1.2, top + 2.4, 1.2);
}

function drawStanchions(
  ctx: Ctx,
  paint: PopcornPaint,
  obstacle: PopcornObstacle,
  top: number,
  base: number
) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  const left = x + 4;
  const right = x + width - 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = paint.red900;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  const sag = top + 9 + obstacle.height * 0.4;
  ctx.moveTo(left, top + 9);
  ctx.quadraticCurveTo((left + right) / 2, sag, right, top + 9);
  ctx.stroke();
  ctx.strokeStyle = paint.red600;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = paint.red300;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(left + 2, top + 9);
  ctx.quadraticCurveTo((left + right) / 2, sag - 1.4, right - 2, top + 9);
  ctx.stroke();
  stanchionPost(ctx, paint, left, top, base);
  stanchionPost(ctx, paint, right, top, base);
}

function paintStillObstacle(layer: Ctx, palette: PopcornPalette, obstacle: PopcornObstacle) {
  const top = SPRITE_MARGIN;
  const base = top + obstacle.height;
  const placed = { ...obstacle, x: SPRITE_MARGIN };
  if (obstacle.kind === 'rope') drawStanchions(layer, palette.paint, placed, top, base);
  else if (obstacle.kind === 'cup') drawSoda(layer, palette.paint, placed, top, base);
  else drawFilmStack(layer, palette.paint, placed, base);
}

export function drawPopcornObstacle(
  ctx: Ctx,
  palette: PopcornPalette,
  obstacle: PopcornObstacle,
  groundY: number,
  time: number,
  layers: PopcornLayers
) {
  const base = groundY - obstacle.lift;
  const top = base - obstacle.height;
  if (obstacle.kind !== 'plane')
    groundShadow(
      ctx,
      palette,
      Math.round(obstacle.x) + obstacle.width / 2,
      groundY + 1,
      obstacle.width * 0.55
    );
  switch (obstacle.kind) {
    case 'viewer':
      drawViewer(ctx, palette, obstacle, top);
      return;
    case 'plane':
      drawPlane(ctx, palette.paint, obstacle, top, time);
      return;
    default:
      layers.draw(
        ctx,
        {
          key: `${obstacle.kind}:${obstacle.width}x${obstacle.height}`,
          width: obstacle.width + SPRITE_MARGIN * 2,
          height: obstacle.height + SPRITE_MARGIN * 2,
          paint: (layer) => paintStillObstacle(layer, palette, obstacle),
        },
        Math.round(obstacle.x) - SPRITE_MARGIN,
        top - SPRITE_MARGIN
      );
  }
}

function paintKernel(layer: Ctx, palette: PopcornPalette) {
  const x = KERNEL_GLOW;
  const y = KERNEL_GLOW;
  const glow = layer.createRadialGradient(x, y, 1, x, y, KERNEL_GLOW);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, palette.glowFade);
  layer.fillStyle = glow;
  layer.fillRect(0, 0, KERNEL_GLOW * 2, KERNEL_GLOW * 2);
  layer.fillStyle = palette.kernel;
  dot(layer, x, y - 2, 4.6);
  dot(layer, x - 3.4, y + 0.6, 3.8);
  dot(layer, x + 3.4, y + 0.6, 3.8);
  dot(layer, x, y + 1.6, 3.6);
  layer.fillStyle = palette.kernelLight;
  dot(layer, x - 1.5, y - 3.5, 1.4);
}

export function drawPopcornKernel(
  ctx: Ctx,
  palette: PopcornPalette,
  kernel: PopcornKernel,
  y: number,
  layers: PopcornLayers
) {
  layers.draw(
    ctx,
    {
      key: 'kernel',
      width: KERNEL_GLOW * 2,
      height: KERNEL_GLOW * 2,
      paint: (layer) => paintKernel(layer, palette),
    },
    kernel.x - KERNEL_GLOW,
    y - KERNEL_GLOW
  );
}

function drawCrown(ctx: Ctx, skin: PopcornSkinPalette, x: number, y: number) {
  ctx.fillStyle = skin.cornShade;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy + 1, radius);
  ctx.fillStyle = skin.corn;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy - 0.5, radius - 0.8);
  ctx.fillStyle = skin.cornLight;
  for (const [dx, dy] of CROWN.slice(0, 4)) dot(ctx, x + dx - 1.5, y + dy - 2.5, 1.6);
}

function drawStripes(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  x: number,
  top: number,
  bottom: number
) {
  const { width, height } = POPCORN_PLAYER;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 1, top);
  ctx.lineTo(x + width + 1, top);
  ctx.lineTo(x + width - 3, bottom);
  ctx.quadraticCurveTo(x + width - 4, bottom + 1, x + width - 6, bottom + 1);
  ctx.lineTo(x + 6, bottom + 1);
  ctx.quadraticCurveTo(x + 4, bottom + 1, x + 3, bottom);
  ctx.closePath();
  ctx.clip();
  const stripe = (width + 2) / 6;
  for (let index = 0; index < 6; index++) {
    ctx.fillStyle = index % 2 ? skin.stripeAlt : skin.stripe;
    ctx.fillRect(x - 1 + index * stripe, top, stripe, height);
  }
  ctx.fillStyle = palette.shade;
  ctx.fillRect(x + width * 0.68, top, width, height);
  ctx.restore();
}

function drawEyes(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  pose: PopcornBucketPose,
  x: number,
  eyeY: number,
  time: number
) {
  const eyes = [x + 11, x + 20];
  if (pose.phase === 'over') {
    ctx.strokeStyle = palette.eye;
    ctx.lineWidth = 1.6;
    for (const eye of eyes) {
      ctx.beginPath();
      ctx.moveTo(eye - 2.2, eyeY - 2.2);
      ctx.lineTo(eye + 2.2, eyeY + 2.2);
      ctx.moveTo(eye + 2.2, eyeY - 2.2);
      ctx.lineTo(eye - 2.2, eyeY + 2.2);
      ctx.stroke();
    }
    return;
  }
  if (skin.glasses) {
    ctx.fillStyle = palette.glasses;
    roundRect(ctx, x + 5, eyeY - 4, 22, 8, 3);
    ctx.fillStyle = palette.lensLeft;
    roundRect(ctx, x + 6.5, eyeY - 2.8, 8, 5.6, 2);
    ctx.fillStyle = palette.lensRight;
    roundRect(ctx, x + 17.5, eyeY - 2.8, 8, 5.6, 2);
    return;
  }
  const blink = time % BLINK_PERIOD < BLINK_SECONDS;
  for (const eye of eyes) {
    ctx.fillStyle = palette.eyeWhite;
    ctx.beginPath();
    ctx.ellipse(eye, eyeY, 3, blink ? 0.6 : 3.4, 0, 0, FULL_TURN);
    ctx.fill();
    if (blink) continue;
    ctx.fillStyle = palette.eye;
    dot(ctx, eye + 0.8, eyeY + (pose.vy < 0 ? -0.6 : 0.6), 1.7);
  }
}

export function drawPopcornBucket(
  ctx: Ctx,
  palette: PopcornPalette,
  skin: PopcornSkinPalette,
  pose: PopcornBucketPose,
  time: number
) {
  const { x, width, height } = POPCORN_PLAYER;
  const airborne = pose.y < 0;
  const bob = pose.phase === 'ready' ? Math.round(Math.sin(time * 4) * 1.5) : 0;
  const y = Math.round(pose.groundY - height + pose.y) + bob;
  groundShadow(
    ctx,
    palette,
    x + width / 2,
    pose.groundY + 1,
    width * 0.42 * Math.max(0.4, 1 + pose.y / 160)
  );
  const over = pose.phase === 'over';
  const feet = y + height;
  ctx.save();
  if (over) {
    const tilt = Math.min(pose.deathTime / DEATH_TILT_SECONDS, 1) * DEATH_TILT;
    ctx.translate(x + width, feet);
    ctx.rotate(tilt);
    ctx.translate(-(x + width), -feet);
  }
  const centreX = x + width / 2;
  ctx.translate(centreX, feet);
  ctx.scale(1 - 0.14 * pose.squash, 1 + 0.16 * pose.squash);
  ctx.translate(-centreX, -feet);
  const top = y + 11;
  const bottom = y + height - 4;
  if (!over) drawCrown(ctx, skin, x, y);
  drawStripes(ctx, palette, skin, x, top, bottom);
  ctx.fillStyle = skin.rim;
  roundRect(ctx, x - 2, top - 1, width + 4, 4, 2);
  drawEyes(ctx, palette, skin, pose, x, top + 9, time);
  const stride = pose.phase === 'play' && !airborne ? Math.sin(time * 26) * 2.5 : 0;
  ctx.fillStyle = skin.rim;
  roundRect(ctx, x + 7 + stride, bottom, 6, 4, 2);
  roundRect(ctx, x + width - 13 - stride, bottom, 6, 4, 2);
  ctx.restore();
}

export function drawPopcornParticle(
  ctx: Ctx,
  color: string,
  particle: { x: number; y: number; radius: number; life: number; max: number }
) {
  ctx.fillStyle = color;
  withAlpha(ctx, particle.life / particle.max, () =>
    dot(ctx, particle.x, particle.y, particle.radius)
  );
}

function star(ctx: Ctx, x: number, y: number, outer: number, inner: number) {
  ctx.beginPath();
  for (let point = 0; point < 10; point++) {
    const radius = point % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fill();
}

function drawVipPass(ctx: Ctx, paint: PopcornPaint, x: number, y: number, scale = 1) {
  const width = 28 * scale;
  const height = 16 * scale;
  const notch = 3.2 * scale;
  const left = x - width / 2;
  const top = y - height / 2;
  ctx.fillStyle = paint.amber500;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left + width, top);
  ctx.lineTo(left + width, y - notch);
  ctx.arc(left + width, y, notch, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(left + width, top + height);
  ctx.lineTo(left, top + height);
  ctx.lineTo(left, y + notch);
  ctx.arc(left, y, notch, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = paint.amber300;
  ctx.fillRect(left + 2 * scale, top + 2 * scale, width - 4 * scale, height - 4 * scale);
  ctx.fillStyle = paint.amber700;
  star(ctx, x, y + 0.3 * scale, 5.2 * scale, 2.2 * scale);
  ctx.fillStyle = paint.amber100;
  ctx.fillRect(left + 3 * scale, top + 3 * scale, 6 * scale, 1.2 * scale);
}

function drawMagnet(ctx: Ctx, paint: PopcornPaint, x: number, y: number, scale = 1) {
  const outer = 10 * scale;
  const inner = 4.5 * scale;
  ctx.fillStyle = paint.red500;
  ctx.beginPath();
  ctx.arc(x, y - 1 * scale, outer, Math.PI, 0, false);
  ctx.lineTo(x + outer, y + 7 * scale);
  ctx.lineTo(x + inner, y + 7 * scale);
  ctx.lineTo(x + inner, y - 1 * scale);
  ctx.arc(x, y - 1 * scale, inner, 0, Math.PI, true);
  ctx.lineTo(x - inner, y + 7 * scale);
  ctx.lineTo(x - outer, y + 7 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = paint.slate200;
  ctx.fillRect(x - outer, y + 7 * scale, outer - inner, 4 * scale);
  ctx.fillRect(x + inner, y + 7 * scale, outer - inner, 4 * scale);
}

export function drawBonusIcon(
  ctx: Ctx,
  paint: PopcornPaint,
  kind: PopcornBonusKind,
  x: number,
  y: number,
  scale = 1
) {
  if (kind === 'vip') drawVipPass(ctx, paint, x, y, scale);
  else drawMagnet(ctx, paint, x, y, scale);
}

export function drawPopcornBonus(
  ctx: Ctx,
  paint: PopcornPaint,
  kind: PopcornBonusKind,
  x: number,
  y: number,
  time: number
) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 26);
  glow.addColorStop(0, kind === 'vip' ? paint.amber400A80 : paint.red400A75);
  glow.addColorStop(1, paint.slate900A00);
  ctx.fillStyle = glow;
  withAlpha(ctx, 0.55 + 0.45 * pulse, () => ctx.fillRect(x - 26, y - 26, 52, 52));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 3) * 0.12);
  drawBonusIcon(ctx, paint, kind, 0, 0);
  ctx.restore();
}

export function drawShieldHalo(
  ctx: Ctx,
  paint: PopcornPaint,
  pose: PopcornBucketPose,
  time: number
) {
  const { x, width, height } = POPCORN_PLAYER;
  const centreX = x + width / 2;
  const centreY = pose.groundY + pose.y - height / 2 + 1;
  const pulse = 0.5 + 0.5 * Math.sin(time * 5);
  ctx.fillStyle = paint.amber400;
  withAlpha(ctx, 0.1 + 0.06 * pulse, () => {
    ctx.beginPath();
    ctx.ellipse(centreX, centreY, width * 0.82, height * 0.72, 0, 0, FULL_TURN);
    ctx.fill();
  });
  ctx.strokeStyle = paint.amber300;
  ctx.lineWidth = 2;
  withAlpha(ctx, 0.5 + 0.35 * pulse, () => {
    ctx.beginPath();
    ctx.ellipse(centreX, centreY, width * 0.82, height * 0.72, 0, 0, FULL_TURN);
    ctx.stroke();
  });
}
