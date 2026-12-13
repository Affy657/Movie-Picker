import { dot, FULL_TURN, withAlpha, type Ctx } from './drawPopcornShapes';
import type { PopcornPaint } from './popcornPalette';

export type StageScreen = { x: number; y: number; width: number; height: number };

function fillGradient(ctx: Ctx, screen: StageScreen, stops: [number, string][]) {
  const sky = ctx.createLinearGradient(0, screen.y, 0, screen.y + screen.height);
  for (const [at, color] of stops) sky.addColorStop(at, color);
  ctx.fillStyle = sky;
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
}

function hash(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function skyline(
  ctx: Ctx,
  screen: StageScreen,
  base: number,
  seed: number,
  low: number,
  high: number,
  pitch: number
) {
  let left = screen.x - 4;
  let index = 0;
  while (left < screen.x + screen.width) {
    const blockWidth = pitch * (0.6 + hash(index + seed) * 0.7);
    const tall = screen.height * (low + hash(index + seed + 40) * (high - low));
    ctx.fillRect(left, base - tall, blockWidth - 1, tall + screen.height);
    left += blockWidth;
    index += 1;
  }
}

function ridgeLine(
  ctx: Ctx,
  screen: StageScreen,
  base: number,
  amplitude: number,
  wavelength: number,
  offset: number,
  sharp = false
) {
  ctx.beginPath();
  ctx.moveTo(screen.x, screen.y + screen.height);
  for (let px = 0; px <= screen.width + 4; px += 4) {
    const world = (px + offset) / wavelength;
    const wave = sharp
      ? 1 - Math.abs((((world % 2) + 2) % 2) - 1) * 2
      : Math.sin(world) * 0.6 + Math.sin(world * 2.3 + 1.7) * 0.4;
    ctx.lineTo(screen.x + px, base - amplitude * (0.5 + 0.5 * wave));
  }
  ctx.lineTo(screen.x + screen.width + 4, screen.y + screen.height);
  ctx.closePath();
  ctx.fill();
}

const TRAILER_CUT_SECONDS = 8;

function trailerCity(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, local: number) {
  const { x, y, width, height } = screen;
  fillGradient(ctx, screen, [
    [0, paint.indigo950],
    [0.7, paint.orange700],
    [1, paint.amber500],
  ]);
  ctx.fillStyle = paint.orange900;
  skyline(ctx, screen, y + height * 0.82, 3, 0.25, 0.5, 26);
  ctx.fillStyle = paint.red9503;
  skyline(ctx, screen, y + height * 0.86, 9, 0.12, 0.3, 40);
  ctx.fillRect(x, y + height * 0.84, width, height * 0.16);
  const carX = x + width * (0.15 + local * 0.4);
  const road = y + height * 0.86;
  const beam = ctx.createLinearGradient(carX + 18, 0, carX + 90, 0);
  beam.addColorStop(0, paint.amber100A55);
  beam.addColorStop(1, paint.amber100A00);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(carX + 18, road - 5);
  ctx.lineTo(carX + 90, road - 12);
  ctx.lineTo(carX + 90, road + 2);
  ctx.fill();
  ctx.fillStyle = paint.gray9505;
  ctx.beginPath();
  ctx.moveTo(carX - 16, road - 1);
  ctx.lineTo(carX - 16, road - 6);
  ctx.lineTo(carX - 6, road - 7);
  ctx.lineTo(carX + 1, road - 12);
  ctx.lineTo(carX + 10, road - 12);
  ctx.lineTo(carX + 15, road - 7);
  ctx.lineTo(carX + 19, road - 6);
  ctx.lineTo(carX + 19, road - 1);
  ctx.fill();
  dot(ctx, carX - 9, road, 2.6);
  dot(ctx, carX + 12, road, 2.6);
}

function trailerLighthouse(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, local: number) {
  const { x, y, width, height } = screen;
  fillGradient(ctx, screen, [
    [0, paint.slate900],
    [1, paint.blue8002],
  ]);
  const towerX = x + width * 0.72;
  const lampY = y + height * 0.36;
  const sweep = Math.sin(local * Math.PI * 2) * 0.5;
  ctx.save();
  ctx.translate(towerX, lampY);
  ctx.rotate(Math.PI + sweep);
  const beam = ctx.createLinearGradient(0, 0, width * 0.6, 0);
  beam.addColorStop(0, paint.yellow200A50);
  beam.addColorStop(1, paint.yellow200A00);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width * 0.6, -height * 0.16);
  ctx.lineTo(width * 0.6, height * 0.16);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = paint.blue9502;
  ctx.beginPath();
  ctx.moveTo(towerX - width * 0.12, y + height);
  ctx.quadraticCurveTo(towerX, y + height * 0.66, towerX + width * 0.16, y + height);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(towerX - 5, y + height * 0.76);
  ctx.lineTo(towerX - 3.5, lampY + 4);
  ctx.lineTo(towerX + 3.5, lampY + 4);
  ctx.lineTo(towerX + 5, y + height * 0.76);
  ctx.fill();
  ctx.fillRect(towerX - 4.5, lampY - 5, 9, 2);
  ctx.beginPath();
  ctx.moveTo(towerX - 4, lampY - 5);
  ctx.lineTo(towerX, lampY - 10);
  ctx.lineTo(towerX + 4, lampY - 5);
  ctx.fill();
  ctx.fillStyle = paint.yellow2002;
  ctx.fillRect(towerX - 2.5, lampY - 3, 5, 6);
  ctx.fillStyle = paint.blue900;
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    ctx.moveTo(x, y + height);
    for (let px = 0; px <= width + 6; px += 6) {
      const wave = Math.sin((px + local * 90 * (row + 1)) / (12 + row * 4)) * (2 + row);
      ctx.lineTo(x + px, y + height * (0.78 + row * 0.08) + wave);
    }
    ctx.lineTo(x + width + 6, y + height);
    ctx.fill();
    ctx.fillStyle = row === 0 ? paint.blue9504 : paint.blue9503;
  }
}

const WOLF: ReadonlyArray<readonly [number, number]> = [
  [-0.58, -0.04],
  [-0.38, -0.14],
  [-0.3, -0.32],
  [-0.16, -0.56],
  [-0.06, -0.76],
  [-0.01, -0.9],
  [0.0, -1.03],
  [0.07, -0.94],
  [0.26, -1.1],
  [0.31, -1.08],
  [0.25, -1.0],
  [0.13, -0.88],
  [0.13, -0.72],
  [0.21, -0.45],
  [0.23, -0.04],
  [0.24, 0],
  [0.12, 0],
  [0.1, -0.3],
  [-0.04, -0.16],
  [0.02, 0],
  [-0.32, 0],
  [-0.42, -0.04],
];

function trailerWolf(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, local: number) {
  const { x, y, width, height } = screen;
  fillGradient(ctx, screen, [
    [0, paint.teal950],
    [1, paint.teal800],
  ]);
  const moonX = x + width * 0.4;
  const moonY = y + height * 0.42;
  const moonR = height * 0.26;
  const halo = ctx.createRadialGradient(moonX, moonY, moonR, moonX, moonY, moonR * 2.4);
  halo.addColorStop(0, paint.teal100A25);
  halo.addColorStop(1, paint.teal100A00);
  ctx.fillStyle = halo;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = paint.teal100;
  dot(ctx, moonX, moonY, moonR);
  const ground = y + height * 0.88;
  ctx.fillStyle = paint.teal9502;
  for (let tree = 0; tree < 16; tree++) {
    const treeX = x + (tree / 15) * width + Math.sin(tree * 3.1) * 6;
    if (Math.abs(treeX - moonX) < moonR * 1.6) continue;
    const tall = height * (0.3 + hash(tree + 70) * 0.24);
    ctx.beginPath();
    ctx.moveTo(treeX, ground - tall);
    ctx.lineTo(treeX + tall * 0.2, ground);
    ctx.lineTo(treeX - tall * 0.2, ground);
    ctx.fill();
  }
  ctx.fillRect(x, ground - 1, width, y + height - ground + 1);
  const cliffTop = y + height * 0.74;
  ctx.beginPath();
  ctx.moveTo(moonX - moonR * 1.5, ground);
  ctx.lineTo(moonX - moonR * 0.9, cliffTop);
  ctx.lineTo(moonX + moonR * 0.5, cliffTop - 1);
  ctx.lineTo(moonX + moonR * 0.75, cliffTop + 4);
  ctx.lineTo(moonX + moonR * 1.1, ground);
  ctx.fill();
  const size = height * 0.34;
  const raise = Math.min(1, local * 3);
  ctx.save();
  ctx.translate(moonX - moonR * 0.15, cliffTop);
  ctx.beginPath();
  WOLF.forEach(([px, py], index) => {
    const lift = py < -0.85 ? (1 - raise) * size * 0.12 : 0;
    const pointX = px * size;
    const pointY = py * size + lift;
    if (index === 0) ctx.moveTo(pointX, pointY);
    else ctx.lineTo(pointX, pointY);
  });
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function trailerTitle(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, local: number) {
  const { x, y, width, height } = screen;
  ctx.fillStyle = paint.blue950;
  ctx.fillRect(x, y, width, height);
  const sweepX = x + width * (-0.2 + local * 1.4);
  const sweep = ctx.createRadialGradient(
    sweepX,
    y + height * 0.5,
    0,
    sweepX,
    y + height * 0.5,
    height * 0.8
  );
  sweep.addColorStop(0, paint.blue400A35);
  sweep.addColorStop(1, paint.blue400A00);
  ctx.fillStyle = sweep;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = paint.amber400;
  withAlpha(ctx, Math.min(1, local * 3), () => {
    ctx.fillRect(x + width * 0.3, y + height * 0.42, width * 0.4, 4);
    ctx.fillRect(x + width * 0.38, y + height * 0.42 + 9, width * 0.24, 2);
  });
  ctx.fillStyle = paint.slate200;
  withAlpha(ctx, Math.max(0, local * 3 - 1) * 0.6, () => {
    for (let star = 0; star < 5; star++)
      dot(ctx, x + width * (0.44 + star * 0.03), y + height * 0.66, 1.4);
  });
}

const TRAILER_CUTS = [trailerCity, trailerLighthouse, trailerWolf, trailerTitle] as const;

export function drawTrailersStage(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: StageScreen,
  stageTime: number
) {
  const step = Math.max(0, stageTime) / TRAILER_CUT_SECONDS;
  const last = TRAILER_CUTS.length - 1;
  const cut = Math.min(last, Math.floor(step));
  const local = cut === last ? Math.min(1, (step - last) / 2) : step - cut;
  TRAILER_CUTS[cut]?.(ctx, paint, screen, local);
  const { x, y, width, height } = screen;
  ctx.fillStyle = paint.black;
  const fadeIn = cut === last ? Math.max(0, 1 - (step - last) * 4) : Math.max(0, 1 - local * 10);
  withAlpha(ctx, fadeIn * 0.8, () => ctx.fillRect(x, y, width, height));
  ctx.fillRect(x, y, width, height * 0.1);
  ctx.fillRect(x, y + height * 0.9, width, height * 0.1);
}

function pine(ctx: Ctx, x: number, base: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, base - size);
  ctx.lineTo(x + size * 0.28, base - size * 0.45);
  ctx.lineTo(x + size * 0.16, base - size * 0.45);
  ctx.lineTo(x + size * 0.34, base);
  ctx.lineTo(x - size * 0.34, base);
  ctx.lineTo(x - size * 0.16, base - size * 0.45);
  ctx.lineTo(x - size * 0.28, base - size * 0.45);
  ctx.fill();
}

function balloon(ctx: Ctx, paint: PopcornPaint, x: number, y: number, size: number) {
  ctx.fillStyle = paint.orange500;
  ctx.beginPath();
  ctx.arc(x, y, size, Math.PI * 0.85, Math.PI * 0.15);
  ctx.quadraticCurveTo(x + size * 0.6, y + size * 1.1, x + size * 0.22, y + size * 1.35);
  ctx.lineTo(x - size * 0.22, y + size * 1.35);
  ctx.quadraticCurveTo(x - size * 0.6, y + size * 1.1, x - size * 0.82, y + size * 0.52);
  ctx.fill();
  ctx.fillStyle = paint.amber200;
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.1, size * 0.34, size * 1.05, 0, 0, FULL_TURN);
  ctx.fill();
  ctx.strokeStyle = paint.orange950;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.22, y + size * 1.35);
  ctx.lineTo(x - size * 0.18, y + size * 1.75);
  ctx.moveTo(x + size * 0.22, y + size * 1.35);
  ctx.lineTo(x + size * 0.18, y + size * 1.75);
  ctx.stroke();
  ctx.fillStyle = paint.orange950;
  ctx.fillRect(x - size * 0.22, y + size * 1.75, size * 0.44, size * 0.35);
}

const PEAKS: ReadonlyArray<readonly [number, number, number]> = [
  [0.04, 0.34, 0.16],
  [0.17, 0.62, 0.22],
  [0.3, 0.44, 0.15],
  [0.52, 0.78, 0.26],
  [0.66, 0.4, 0.14],
  [0.8, 0.56, 0.2],
  [0.95, 0.3, 0.12],
  [1.12, 0.66, 0.24],
  [1.3, 0.38, 0.16],
  [1.46, 0.5, 0.18],
  [1.62, 0.84, 0.28],
  [1.8, 0.36, 0.14],
  [1.92, 0.48, 0.18],
];

function peaksPanorama(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: StageScreen,
  base: number,
  offset: number
) {
  const { x, width, height } = screen;
  const span = width * 2;
  const shift = ((offset % span) + span) % span;
  for (const copy of [0, span]) {
    for (const [at, tall, half] of PEAKS) {
      const peakX = x + at * width - shift + copy;
      const halfWidth = half * width;
      if (peakX + halfWidth < x || peakX - halfWidth > x + width) continue;
      const top = base - tall * height * 0.62;
      ctx.fillStyle = paint.sky600;
      ctx.beginPath();
      ctx.moveTo(peakX - halfWidth, base);
      ctx.lineTo(peakX - halfWidth * 0.12, top + 2);
      ctx.quadraticCurveTo(peakX, top - 2, peakX + halfWidth * 0.12, top + 2);
      ctx.lineTo(peakX + halfWidth, base);
      ctx.fill();
      ctx.fillStyle = paint.sky7002;
      ctx.beginPath();
      ctx.moveTo(peakX, top);
      ctx.lineTo(peakX + halfWidth, base);
      ctx.lineTo(peakX + halfWidth * 0.25, base);
      ctx.fill();
      const snow = 0.3;
      ctx.fillStyle = paint.gray50;
      ctx.beginPath();
      ctx.moveTo(peakX - halfWidth * 0.12, top + 2);
      ctx.quadraticCurveTo(peakX, top - 2, peakX + halfWidth * 0.12, top + 2);
      ctx.lineTo(peakX + halfWidth * snow, top + (base - top) * snow);
      ctx.lineTo(peakX + halfWidth * snow * 0.4, top + (base - top) * snow * 0.75);
      ctx.lineTo(peakX, top + (base - top) * snow * 0.95);
      ctx.lineTo(peakX - halfWidth * snow * 0.5, top + (base - top) * snow * 0.7);
      ctx.lineTo(peakX - halfWidth * snow, top + (base - top) * snow);
      ctx.fill();
    }
  }
}

const CHASE_EVERY_SECONDS = 14;
const CHASE_RUN_SECONDS = 5;

function explorer(
  ctx: Ctx,
  paint: PopcornPaint,
  x: number,
  base: number,
  size: number,
  time: number
) {
  const stride = Math.sin(time * 18) * size * 0.22;
  ctx.strokeStyle = paint.amber900;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.4, size * 0.12);
  ctx.beginPath();
  ctx.moveTo(x, base - size * 0.45);
  ctx.lineTo(x + stride, base);
  ctx.moveTo(x, base - size * 0.45);
  ctx.lineTo(x - stride, base);
  ctx.moveTo(x + size * 0.04, base - size * 0.72);
  ctx.lineTo(x + size * 0.3, base - size * 0.55 + stride * 0.3);
  ctx.moveTo(x + size * 0.04, base - size * 0.72);
  ctx.lineTo(x - size * 0.22, base - size * 0.6 - stride * 0.3);
  ctx.stroke();
  ctx.fillStyle = paint.amber700;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.1, base - size * 0.45);
  ctx.lineTo(x + size * 0.14, base - size * 0.45);
  ctx.lineTo(x + size * 0.12, base - size * 0.8);
  ctx.lineTo(x - size * 0.06, base - size * 0.8);
  ctx.fill();
  ctx.fillStyle = paint.orange100;
  dot(ctx, x + size * 0.05, base - size * 0.88, size * 0.09);
  ctx.fillStyle = paint.amber900;
  ctx.fillRect(x - size * 0.14, base - size * 0.95, size * 0.38, size * 0.05);
  ctx.fillRect(x - size * 0.04, base - size * 1.04, size * 0.18, size * 0.1);
}

function boulder(ctx: Ctx, paint: PopcornPaint, x: number, base: number, radius: number) {
  const centreY = base - radius;
  ctx.fillStyle = paint.amber100;
  withAlpha(ctx, 0.35, () => {
    dot(ctx, x - radius * 1.1, base - radius * 0.25, radius * 0.35);
    dot(ctx, x - radius * 1.5, base - radius * 0.45, radius * 0.25);
  });
  ctx.fillStyle = paint.slate400;
  dot(ctx, x, centreY, radius);
  ctx.fillStyle = paint.slate500;
  ctx.beginPath();
  ctx.arc(x, centreY, radius, -0.4, Math.PI * 0.75);
  ctx.fill();
  const spin = x / radius;
  ctx.strokeStyle = paint.slate700;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const crack of [0, 2.1, 4.2]) {
    const angle = spin + crack;
    ctx.moveTo(x + Math.cos(angle) * radius * 0.2, centreY + Math.sin(angle) * radius * 0.2);
    ctx.lineTo(
      x + Math.cos(angle + 0.3) * radius * 0.85,
      centreY + Math.sin(angle + 0.3) * radius * 0.85
    );
  }
  ctx.stroke();
}

function drawChase(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, time: number) {
  const run = (time % CHASE_EVERY_SECONDS) / CHASE_RUN_SECONDS;
  if (run >= 1) return;
  const { x, y, width, height } = screen;
  const base = y + height * 0.95;
  const runnerX = x - width * 0.1 + run * width * 1.4;
  const radius = height * 0.22;
  boulder(ctx, paint, runnerX - width * 0.19, base, radius);
  explorer(ctx, paint, runnerX, base, height * 0.24, time);
}

export function drawAdventureStage(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: StageScreen,
  time: number
) {
  const { x, y, width, height } = screen;
  fillGradient(ctx, screen, [
    [0, paint.sky900],
    [0.6, paint.sky300],
    [1, paint.amber100],
  ]);
  ctx.fillStyle = paint.orange100;
  withAlpha(ctx, 0.9, () => dot(ctx, x + width * 0.2, y + height * 0.3, height * 0.08));
  peaksPanorama(ctx, paint, screen, y + height * 0.8, time * 3);
  ctx.fillStyle = paint.sky7002;
  ctx.fillRect(x, y + height * 0.8, width, height * 0.2);
  ctx.fillStyle = paint.cyan700;
  ridgeLine(ctx, screen, y + height * 0.9, height * 0.22, 70, time * 9);
  ctx.fillStyle = paint.cyan950;
  const base = y + height;
  const pitch = 26;
  const scroll = time * 22;
  for (
    let index = Math.floor(scroll / pitch) - 1;
    index * pitch - scroll < width + pitch;
    index++
  ) {
    if (hash(index + 11) < 0.35) continue;
    const left = x + index * pitch - scroll;
    pine(ctx, left + hash(index) * 16, base, height * (0.22 + hash(index + 3) * 0.2));
  }
  ctx.fillRect(x, y + height * 0.94, width, height * 0.06);
  const drift = (time * 0.04) % 1.3;
  balloon(
    ctx,
    paint,
    x + width * (1.1 - drift),
    y + height * 0.3 + Math.sin(time * 0.8) * 3,
    height * 0.1
  );
  drawChase(ctx, paint, screen, time);
}

function firework(ctx: Ctx, x: number, y: number, radius: number, fade: number, color: string) {
  ctx.fillStyle = color;
  withAlpha(ctx, 1 - fade, () => {
    for (let ray = 0; ray < 12; ray++) {
      const angle = (ray / 12) * FULL_TURN;
      for (let step = 0; step < 3; step++) {
        const reach = radius * (0.45 + step * 0.27);
        dot(
          ctx,
          x + Math.cos(angle) * reach,
          y + Math.sin(angle) * reach + fade * 4,
          1.9 - step * 0.4
        );
      }
    }
    dot(ctx, x, y, 2 * (1 - fade));
  });
}

export function drawFinaleStage(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, time: number) {
  const { x, y, width, height } = screen;
  fillGradient(ctx, screen, [
    [0, paint.indigo9503],
    [1, paint.violet9002],
  ]);
  const colors = [paint.amber400, paint.pink400, paint.cyan400, paint.lime400];
  for (let burst = 0; burst < 4; burst++) {
    const cycle = time * 0.55 + burst * 0.27;
    const round = Math.floor(cycle);
    const fade = cycle - round;
    const burstX = x + width * (0.15 + hash(round * 4 + burst) * 0.7);
    const burstY = y + height * (0.22 + hash(round * 4 + burst + 9) * 0.25);
    firework(
      ctx,
      burstX,
      burstY,
      height * (0.12 + fade * 0.24),
      fade,
      colors[burst] ?? paint.amber400
    );
  }
  ctx.fillStyle = paint.violet9502;
  skyline(ctx, screen, y + height * 0.86, 21, 0.12, 0.3, 22);
  ctx.fillStyle = paint.amber200;
  for (let window = 0; window < 10; window++)
    withAlpha(ctx, 0.5, () =>
      ctx.fillRect(
        x + width * hash(window + 90),
        y + height * (0.66 + hash(window + 95) * 0.14),
        2,
        2.5
      )
    );
  ctx.fillStyle = paint.indigo9502;
  ctx.fillRect(x, y + height * 0.84, width, height * 0.16);
}

function creditsFade(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, from: number, to: number) {
  const fade = ctx.createLinearGradient(0, from, 0, to);
  fade.addColorStop(0, paint.black);
  fade.addColorStop(1, paint.blackA00);
  ctx.fillStyle = fade;
  ctx.fillRect(screen.x, Math.min(from, to), screen.width, Math.abs(to - from));
}

const TIME_CAR_EVERY_SECONDS = 12;
const TIME_CAR_DRIVE_SECONDS = 1.6;
const TIME_CAR_TRAIL_SECONDS = 4;

function timeCar(
  ctx: Ctx,
  paint: PopcornPaint,
  x: number,
  base: number,
  size: number,
  time: number
) {
  ctx.fillStyle = paint.slate300;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.5, base - size * 0.07);
  ctx.lineTo(x - size * 0.5, base - size * 0.22);
  ctx.lineTo(x - size * 0.16, base - size * 0.24);
  ctx.lineTo(x - size * 0.06, base - size * 0.34);
  ctx.lineTo(x + size * 0.14, base - size * 0.34);
  ctx.lineTo(x + size * 0.26, base - size * 0.22);
  ctx.lineTo(x + size * 0.52, base - size * 0.16);
  ctx.lineTo(x + size * 0.52, base - size * 0.07);
  ctx.fill();
  ctx.fillStyle = paint.slate700;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.03, base - size * 0.31);
  ctx.lineTo(x + size * 0.12, base - size * 0.31);
  ctx.lineTo(x + size * 0.21, base - size * 0.23);
  ctx.lineTo(x - size * 0.1, base - size * 0.23);
  ctx.fill();
  ctx.fillRect(x - size * 0.48, base - size * 0.17, size * 0.98, size * 0.015);
  ctx.fillStyle = paint.red500;
  ctx.fillRect(x - size * 0.5, base - size * 0.2, size * 0.04, size * 0.04);
  ctx.fillStyle = paint.gray950;
  dot(ctx, x - size * 0.3, base - size * 0.08, size * 0.09);
  dot(ctx, x + size * 0.32, base - size * 0.08, size * 0.09);
  ctx.fillStyle = paint.cyan400;
  for (let spark = 0; spark < 3; spark++)
    withAlpha(ctx, hash(Math.floor(time * 20) + spark * 7), () =>
      dot(
        ctx,
        x + size * (hash(Math.floor(time * 20) + spark) - 0.5),
        base - size * (0.1 + hash(Math.floor(time * 20) + spark + 3) * 0.35),
        size * 0.03
      )
    );
}

function fireTrail(
  ctx: Ctx,
  paint: PopcornPaint,
  from: number,
  to: number,
  line: number,
  time: number
) {
  if (to <= from) return;
  ctx.fillStyle = paint.orange600;
  ctx.fillRect(from, line - 1.5, to - from, 2);
  const flicker = Math.floor(time * 14);
  for (let flame = from; flame < to; flame += 3) {
    ctx.fillStyle = hash(flame * 3 + flicker) < 0.5 ? paint.orange400 : paint.amber400;
    dot(ctx, flame, line - 1 - hash(flame + flicker) * 1.5, 0.8 + hash(flame + flicker + 5) * 0.9);
  }
}

function drawTimeCar(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, time: number) {
  const { x, y, width, height } = screen;
  const since = time % TIME_CAR_EVERY_SECONDS;
  const ends = TIME_CAR_DRIVE_SECONDS + TIME_CAR_TRAIL_SECONDS;
  if (since >= ends) return;
  const base = y + height * 0.9;
  const size = height * 0.42;
  const start = x + size * 0.52;
  const stop = x + width * 0.62;
  const drive = Math.min(1, since / TIME_CAR_DRIVE_SECONDS);
  const carX = start + (stop - start) * drive * drive;
  const fade =
    since <= TIME_CAR_DRIVE_SECONDS
      ? 1
      : 1 - (since - TIME_CAR_DRIVE_SECONDS) / TIME_CAR_TRAIL_SECONDS;
  withAlpha(ctx, fade, () => {
    fireTrail(ctx, paint, x, carX - size * 0.3, base - 1, time);
    fireTrail(ctx, paint, x, carX - size * 0.4, base + 3, time + 0.5);
  });
  if (since < TIME_CAR_DRIVE_SECONDS) {
    withAlpha(ctx, since / 0.3, () => timeCar(ctx, paint, carX, base, size, time));
    return;
  }
  const flash = (since - TIME_CAR_DRIVE_SECONDS) / 0.5;
  if (flash < 1) {
    ctx.fillStyle = paint.slate50;
    withAlpha(ctx, 1 - flash, () => dot(ctx, stop, base - size * 0.2, size * (0.15 + flash * 0.3)));
  }
}

export function drawCreditsStage(ctx: Ctx, paint: PopcornPaint, screen: StageScreen, time: number) {
  const { x, y, width, height } = screen;
  ctx.fillStyle = paint.black;
  ctx.fillRect(x, y, width, height);
  const row = height * 0.13;
  const scroll = time * height * 0.09;
  const centre = x + width / 2;
  const gap = width * 0.03;
  const first = Math.floor(scroll / row) - Math.ceil(height / row) - 1;
  for (let index = first; index <= first + Math.ceil(height / row) + 2; index++) {
    const top = y + height + index * row - scroll;
    if (index % 7 === 0) {
      ctx.fillStyle = paint.amber400;
      const half = width * (0.12 + hash(index) * 0.08);
      ctx.fillRect(centre - half, top + row * 0.35, half * 2, row * 0.3);
      continue;
    }
    ctx.fillStyle = paint.slate500;
    const role = width * (0.12 + hash(index + 31) * 0.18);
    ctx.fillRect(centre - gap - role, top + row * 0.42, role, row * 0.2);
    ctx.fillStyle = paint.slate200;
    ctx.fillRect(
      centre + gap,
      top + row * 0.38,
      width * (0.1 + hash(index + 57) * 0.2),
      row * 0.26
    );
  }
  creditsFade(ctx, paint, screen, y, y + height * 0.25);
  creditsFade(ctx, paint, screen, y + height, y + height * 0.75);
  drawTimeCar(ctx, paint, screen, time);
}
