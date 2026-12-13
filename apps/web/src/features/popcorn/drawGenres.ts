import { dot, FULL_TURN, withAlpha, type Ctx } from './drawPopcornShapes';
import type { PopcornPaint } from './popcornPalette';
import type { PopcornGenre } from './popcornRun';

export type GenreScreen = { x: number; y: number; width: number; height: number };

export type PopcornCrawl = {
  intro: string;
  episode: string;
  title: string;
  text: string;
  font: string;
};

const CRAWL = {
  introSeconds: 5,
  lineSeconds: 10,
  rowGap: 0.075,
  size: 0.19,
  wrap: 0.8,
  horizon: 0.15,
  bottom: 1.05,
  shrink: 0.85,
  tilt: 0.8,
} as const;
const STAR_COUNT = 60;

function gradient(ctx: Ctx, screen: GenreScreen, stops: [number, string][]) {
  const sky = ctx.createLinearGradient(0, screen.y, 0, screen.y + screen.height);
  for (const [at, color] of stops) sky.addColorStop(at, color);
  ctx.fillStyle = sky;
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
}

function repeatAcross(
  screen: GenreScreen,
  period: number,
  offset: number,
  draw: (left: number, index: number) => void
) {
  const shift = ((offset % period) + period) % period;
  const first = Math.floor(offset / period);
  for (let index = -1; index * period - shift < screen.width + period; index++)
    draw(screen.x + index * period - shift, index + first);
}

function hash(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function ridge(
  ctx: Ctx,
  screen: GenreScreen,
  base: number,
  amplitude: number,
  wavelength: number,
  offset: number
): (px: number) => number {
  const at = (px: number) => {
    const world = (px - screen.x + offset) / wavelength;
    return base - amplitude * (0.6 + 0.3 * Math.sin(world) + 0.15 * Math.sin(world * 2.3 + 1.7));
  };
  ctx.beginPath();
  ctx.moveTo(screen.x, screen.y + screen.height);
  for (let px = screen.x; px <= screen.x + screen.width + 4; px += 4) ctx.lineTo(px, at(px));
  ctx.lineTo(screen.x + screen.width + 4, screen.y + screen.height);
  ctx.closePath();
  ctx.fill();
  return at;
}

function mesa(ctx: Ctx, left: number, base: number, width: number, height: number) {
  ctx.beginPath();
  ctx.moveTo(left, base);
  ctx.lineTo(left + width * 0.18, base - height);
  ctx.lineTo(left + width * 0.82, base - height);
  ctx.lineTo(left + width, base);
  ctx.closePath();
  ctx.fill();
}

function cactus(ctx: Ctx, x: number, base: number, size: number) {
  const trunk = size * 0.22;
  ctx.beginPath();
  ctx.roundRect(x - trunk / 2, base - size, trunk, size, trunk / 2);
  ctx.roundRect(x - size * 0.42, base - size * 0.62, trunk * 0.8, size * 0.3, trunk / 2);
  ctx.roundRect(x - size * 0.42, base - size * 0.42, size * 0.4, trunk * 0.7, trunk / 3);
  ctx.roundRect(x + size * 0.24, base - size * 0.78, trunk * 0.8, size * 0.36, trunk / 2);
  ctx.roundRect(x, base - size * 0.5, size * 0.4, trunk * 0.7, trunk / 3);
  ctx.fill();
}

function drawWestern(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  gradient(ctx, screen, [
    [0, paint.orange900],
    [0.55, paint.orange600],
    [1, paint.amber400],
  ]);
  ctx.fillStyle = paint.amber100;
  withAlpha(ctx, 0.95, () => dot(ctx, x + width * 0.64, y + height * 0.62, height * 0.2));
  ctx.fillStyle = paint.orange800;
  repeatAcross(screen, 150, time * 5, (left, index) =>
    mesa(
      ctx,
      left,
      y + height * 0.8,
      70 + hash(index) * 50,
      height * (0.18 + hash(index + 9) * 0.12)
    )
  );
  ctx.fillStyle = paint.orange900;
  ctx.fillRect(x, y + height * 0.78, width, height * 0.22);
  ctx.fillStyle = paint.orange950;
  ctx.fillRect(x, y + height * 0.88, width, height * 0.12);
  ctx.fillStyle = paint.red9502;
  repeatAcross(screen, 110, time * 18, (left, index) => {
    if (hash(index + 3) < 0.35) return;
    cactus(
      ctx,
      left + hash(index) * 60,
      y + height * 0.92,
      height * (0.22 + hash(index + 5) * 0.12)
    );
  });
  const roll = (time % 7) / 7;
  const weedX = x + width * (1.1 - roll * 1.3);
  const weedY = y + height * 0.86 - Math.abs(Math.sin(time * 5)) * 5;
  ctx.strokeStyle = paint.amber900;
  ctx.lineWidth = 1.2;
  ctx.save();
  ctx.translate(weedX, weedY);
  ctx.rotate(-time * 6);
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, FULL_TURN);
  ctx.moveTo(-5, 0);
  ctx.lineTo(5, 0);
  ctx.moveTo(0, -5);
  ctx.lineTo(0, 5);
  ctx.moveTo(-3.5, -3.5);
  ctx.lineTo(3.5, 3.5);
  ctx.stroke();
  ctx.restore();
}

function bareTree(ctx: Ctx, x: number, base: number, size: number, lean: number) {
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.lineTo(x + lean, base - size);
  ctx.moveTo(x + lean * 0.5, base - size * 0.5);
  ctx.lineTo(x + lean * 0.5 - size * 0.3, base - size * 0.78);
  ctx.moveTo(x + lean * 0.7, base - size * 0.68);
  ctx.lineTo(x + lean * 0.7 + size * 0.28, base - size * 0.9);
  ctx.moveTo(x + lean * 0.9, base - size * 0.88);
  ctx.lineTo(x + lean + size * 0.12, base - size * 1.08);
  ctx.stroke();
}

function bat(ctx: Ctx, x: number, y: number, flap: number) {
  const wing = 4 + flap * 2;
  ctx.beginPath();
  ctx.moveTo(x - 7, y - wing);
  ctx.quadraticCurveTo(x - 3, y - 1, x, y + 1);
  ctx.quadraticCurveTo(x + 3, y - 1, x + 7, y - wing);
  ctx.quadraticCurveTo(x + 3, y + 2, x, y + 3);
  ctx.quadraticCurveTo(x - 3, y + 2, x - 7, y - wing);
  ctx.fill();
}

function drawHorror(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  const strike = time % 6.5;
  const lightning = strike < 0.12 || (strike > 0.2 && strike < 0.27);
  gradient(ctx, screen, [
    [0, lightning ? paint.violet8002 : paint.gray9504],
    [1, lightning ? paint.violet700 : paint.violet900],
  ]);
  const moonX = x + width * 0.72;
  const moonY = y + height * 0.34;
  const moonR = height * 0.17;
  const halo = ctx.createRadialGradient(moonX, moonY, moonR, moonX, moonY, moonR * 2.6);
  halo.addColorStop(0, paint.slate200A28);
  halo.addColorStop(1, paint.slate200A00);
  ctx.fillStyle = halo;
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
  ctx.fillStyle = paint.slate200;
  dot(ctx, moonX, moonY, moonR);
  ctx.fillStyle = paint.slate300;
  dot(ctx, moonX - moonR * 0.3, moonY - moonR * 0.2, moonR * 0.22);
  dot(ctx, moonX + moonR * 0.35, moonY + moonR * 0.3, moonR * 0.16);
  ctx.fillStyle = paint.indigo9504;
  withAlpha(ctx, 0.85, () => {
    repeatAcross(screen, width * 0.7, time * 7, (left) => {
      ctx.beginPath();
      ctx.ellipse(left + 40, y + height * 0.3, 34, 6, 0, 0, FULL_TURN);
      ctx.ellipse(left + 62, y + height * 0.36, 26, 5, 0, 0, FULL_TURN);
      ctx.fill();
    });
  });
  ctx.fillStyle = paint.gray950;
  ctx.beginPath();
  ctx.moveTo(x, y + height);
  ctx.quadraticCurveTo(x + width * 0.2, y + height * 0.58, x + width * 0.45, y + height * 0.82);
  ctx.lineTo(x + width, y + height * 0.86);
  ctx.lineTo(x + width, y + height);
  ctx.closePath();
  ctx.fill();
  const hill = [
    [x, y + height],
    [x + width * 0.2, y + height * 0.58],
    [x + width * 0.45, y + height * 0.82],
  ] as const;
  const hillY = (px: number) => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const t = (low + high) / 2;
      const at = (1 - t) ** 2 * hill[0][0] + 2 * (1 - t) * t * hill[1][0] + t * t * hill[2][0];
      if (at < px) low = t;
      else high = t;
    }
    const t = (low + high) / 2;
    return (1 - t) ** 2 * hill[0][1] + 2 * (1 - t) * t * hill[1][1] + t * t * hill[2][1];
  };
  const houseX = x + width * 0.16;
  const houseBase = Math.min(hillY(houseX), hillY(houseX + 26)) + 1;
  ctx.fillRect(houseX, houseBase - 16, 26, y + height - houseBase + 16);
  ctx.beginPath();
  ctx.moveTo(houseX - 3, houseBase - 16);
  ctx.lineTo(houseX + 13, houseBase - 28);
  ctx.lineTo(houseX + 29, houseBase - 16);
  ctx.fill();
  ctx.fillRect(houseX + 18, houseBase - 34, 7, 20);
  ctx.beginPath();
  ctx.moveTo(houseX + 16, houseBase - 34);
  ctx.lineTo(houseX + 21.5, houseBase - 42);
  ctx.lineTo(houseX + 27, houseBase - 34);
  ctx.fill();
  const flicker = 0.55 + 0.45 * Math.abs(Math.sin(time * 9) * Math.sin(time * 2.3));
  ctx.fillStyle = paint.yellow400;
  withAlpha(ctx, flicker, () => {
    ctx.fillRect(houseX + 5, houseBase - 11, 4, 4);
    ctx.fillRect(houseX + 20, houseBase - 29, 3, 4);
  });
  ctx.strokeStyle = paint.gray950;
  ctx.lineWidth = 2;
  repeatAcross(screen, 95, time * 16, (left, index) =>
    bareTree(
      ctx,
      left + hash(index) * 40,
      y + height,
      height * (0.3 + hash(index + 2) * 0.16),
      (hash(index + 7) - 0.5) * 8
    )
  );
  ctx.fillStyle = paint.gray950;
  for (let index = 0; index < 3; index++) {
    const travel = ((time * 0.11 + index * 0.37) % 1) * (width + 40);
    bat(
      ctx,
      x + width + 20 - travel,
      y + height * (0.22 + 0.14 * index) + Math.sin(time * 3 + index) * 4,
      Math.sin(time * 18 + index * 2)
    );
  }
  ctx.fillStyle = paint.green900;
  withAlpha(ctx, 0.25, () => ctx.fillRect(x, y + height * 0.84, width, height * 0.16));
  if (lightning) {
    ctx.fillStyle = paint.indigo1002;
    withAlpha(ctx, 0.18, () => ctx.fillRect(x, y, width, height));
  }
}

function sparkle(ctx: Ctx, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
}

function saucer(ctx: Ctx, paint: PopcornPaint, x: number, y: number, time: number) {
  ctx.fillStyle = paint.cyan300;
  withAlpha(ctx, 0.85, () => {
    ctx.beginPath();
    ctx.ellipse(x, y - 3, 7, 6, 0, Math.PI, 0);
    ctx.fill();
  });
  ctx.fillStyle = paint.slate300;
  ctx.beginPath();
  ctx.ellipse(x, y, 16, 4.5, 0, 0, FULL_TURN);
  ctx.fill();
  ctx.fillStyle = paint.slate500;
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5, 12, 2, 0, 0, Math.PI);
  ctx.fill();
  for (let index = 0; index < 4; index++) {
    ctx.fillStyle = Math.floor(time * 6 + index) % 2 ? paint.yellow400 : paint.pink400;
    dot(ctx, x - 9 + index * 6, y + 0.5, 1.2);
  }
}

const BIKE_EVERY_SECONDS = 10;
const BIKE_PASS_SECONDS = 3.5;

function flyingBike(ctx: Ctx, x: number, y: number, size: number, time: number) {
  const wheel = size * 0.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.2, size * 0.06);
  ctx.beginPath();
  ctx.arc(x - size * 0.32, y, wheel, 0, FULL_TURN);
  ctx.moveTo(x + size * 0.32 + wheel, y);
  ctx.arc(x + size * 0.32, y, wheel, 0, FULL_TURN);
  ctx.moveTo(x - size * 0.32, y);
  ctx.lineTo(x - size * 0.05, y);
  ctx.lineTo(x + size * 0.22, y - size * 0.28);
  ctx.lineTo(x + size * 0.32, y);
  ctx.moveTo(x - size * 0.32, y);
  ctx.lineTo(x - size * 0.12, y - size * 0.26);
  ctx.lineTo(x + size * 0.22, y - size * 0.28);
  const pedal = Math.sin(time * 9) * size * 0.08;
  ctx.moveTo(x - size * 0.12, y - size * 0.3);
  ctx.lineTo(x - size * 0.02, y - size * 0.62);
  ctx.moveTo(x - size * 0.1, y - size * 0.3);
  ctx.lineTo(x - size * 0.02 + pedal, y - size * 0.04);
  ctx.moveTo(x - size * 0.03, y - size * 0.55);
  ctx.lineTo(x + size * 0.2, y - size * 0.36);
  ctx.stroke();
  dot(ctx, x - size * 0.02, y - size * 0.72, size * 0.09);
  ctx.fillRect(x + size * 0.18, y - size * 0.38, size * 0.2, size * 0.12);
  dot(ctx, x + size * 0.3, y - size * 0.45, size * 0.08);
}

function drawScifi(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  gradient(ctx, screen, [
    [0, paint.blue950],
    [1, paint.indigo950],
  ]);
  for (const [cx, cy, radius, color] of [
    [0.7, 0.4, 0.9, paint.violet600A35],
    [0.35, 0.2, 0.6, paint.sky500A22],
  ] as const) {
    const cloud = ctx.createRadialGradient(
      x + width * cx,
      y + height * cy,
      0,
      x + width * cx,
      y + height * cy,
      height * radius
    );
    cloud.addColorStop(0, color);
    cloud.addColorStop(1, paint.blue950A00);
    ctx.fillStyle = cloud;
    ctx.fillRect(x, y, width, height);
  }
  ctx.fillStyle = paint.sky100;
  for (let index = 0; index < 9; index++) {
    const twinkle = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * 1.6 + index * 2.1));
    withAlpha(ctx, twinkle, () =>
      sparkle(
        ctx,
        x + width * hash(index + 20),
        y + height * hash(index + 40) * 0.7,
        1.4 + hash(index) * 1.6
      )
    );
  }
  const planetX = x + width * 0.24;
  const planetY = y + height * 0.72;
  const planetR = height * 0.3;
  ctx.strokeStyle = paint.pink200;
  ctx.lineWidth = 2;
  withAlpha(ctx, 0.7, () => {
    ctx.beginPath();
    ctx.ellipse(planetX, planetY, planetR * 1.7, planetR * 0.38, -0.25, Math.PI, FULL_TURN);
    ctx.stroke();
  });
  const body = ctx.createLinearGradient(
    planetX - planetR,
    planetY - planetR,
    planetX + planetR,
    planetY + planetR
  );
  body.addColorStop(0, paint.pink300);
  body.addColorStop(1, paint.violet700);
  ctx.fillStyle = body;
  dot(ctx, planetX, planetY, planetR);
  ctx.fillStyle = paint.whiteA14;
  ctx.fillRect(planetX - planetR, planetY - planetR * 0.25, planetR * 2, planetR * 0.18);
  withAlpha(ctx, 0.7, () => {
    ctx.beginPath();
    ctx.ellipse(planetX, planetY, planetR * 1.7, planetR * 0.38, -0.25, 0, Math.PI);
    ctx.stroke();
  });
  const moonX = x + width * 0.8;
  const moonY = y + height * 0.36;
  const moonR = height * 0.24;
  ctx.fillStyle = paint.amber100;
  dot(ctx, moonX, moonY, moonR);
  ctx.fillStyle = paint.slate300;
  withAlpha(ctx, 0.45, () => {
    dot(ctx, moonX - moonR * 0.35, moonY - moonR * 0.2, moonR * 0.18);
    dot(ctx, moonX + moonR * 0.3, moonY + moonR * 0.3, moonR * 0.12);
    dot(ctx, moonX + moonR * 0.15, moonY - moonR * 0.45, moonR * 0.08);
  });
  const ride = (time % BIKE_EVERY_SECONDS) / BIKE_PASS_SECONDS;
  if (ride < 1) {
    ctx.fillStyle = paint.blue950;
    ctx.strokeStyle = paint.blue950;
    flyingBike(
      ctx,
      moonX + (ride - 0.5) * width * 0.55,
      moonY + moonR * 0.9 - moonR * 1.15 * Math.sin(ride * Math.PI),
      moonR * 0.95,
      time
    );
  }
  const pass = (time % 6) / 6;
  saucer(
    ctx,
    paint,
    x - 20 + (width + 40) * pass,
    y + height * (0.5 - 0.18 * Math.sin(pass * Math.PI)) + Math.sin(time * 4) * 2,
    time
  );
}

function palm(ctx: Ctx, x: number, base: number, size: number, lean: number) {
  const topX = x + lean * size * 0.3;
  const topY = base - size;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, size * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, base);
  ctx.quadraticCurveTo(x + lean * size * 0.02, base - size * 0.6, topX, topY);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, size * 0.06);
  for (const [dx, dy] of [
    [-0.5, 0.26],
    [-0.44, -0.04],
    [0.02, -0.16],
    [0.44, -0.02],
    [0.52, 0.28],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + dx * size * 0.55,
      topY + (dy - 0.22) * size,
      topX + dx * size,
      topY + dy * size
    );
    ctx.stroke();
  }
}

function sail(ctx: Ctx, mast: number, top: number, bottom: number, width: number) {
  const bulge = width * 0.16;
  ctx.beginPath();
  ctx.moveTo(mast - width / 2, top);
  ctx.lineTo(mast + width / 2, top);
  ctx.quadraticCurveTo(mast + width / 2 + bulge, (top + bottom) / 2, mast + width / 2, bottom);
  ctx.lineTo(mast - width / 2, bottom);
  ctx.quadraticCurveTo(mast - width / 2 + bulge, (top + bottom) / 2, mast - width / 2, top);
  ctx.fill();
}

function galleon(ctx: Ctx, size: number, time: number, sailColor: string) {
  ctx.beginPath();
  ctx.moveTo(-0.62 * size, -0.36 * size);
  ctx.lineTo(-0.36 * size, -0.36 * size);
  ctx.lineTo(-0.34 * size, -0.24 * size);
  ctx.lineTo(0.5 * size, -0.24 * size);
  ctx.lineTo(0.72 * size, -0.32 * size);
  ctx.quadraticCurveTo(0.6 * size, 0.02 * size, 0.38 * size, 0.04 * size);
  ctx.lineTo(-0.44 * size, 0.04 * size);
  ctx.quadraticCurveTo(-0.6 * size, -0.1 * size, -0.62 * size, -0.36 * size);
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.beginPath();
  ctx.moveTo(0.66 * size, -0.3 * size);
  ctx.lineTo(0.98 * size, -0.48 * size);
  for (const [mast, tall] of [
    [-0.22, 1.02],
    [0.12, 1.18],
    [0.42, 0.9],
  ] as const) {
    ctx.moveTo(mast * size, -0.24 * size);
    ctx.lineTo(mast * size, -tall * size);
  }
  ctx.stroke();
  const fill = ctx.fillStyle;
  ctx.fillStyle = sailColor;
  for (const [mast, tall, width] of [
    [-0.22, 1.02, 0.28],
    [0.12, 1.18, 0.34],
    [0.42, 0.9, 0.26],
  ] as const) {
    const span = tall - 0.3;
    sail(ctx, mast * size, -(tall - 0.06) * size, -(tall - span * 0.48) * size, width * size * 0.8);
    sail(ctx, mast * size, -(tall - span * 0.54) * size, -0.34 * size, width * size);
  }
  ctx.fillStyle = fill;
  const wave = Math.sin(time * 6) * size * 0.03;
  ctx.beginPath();
  ctx.moveTo(0.12 * size, -1.18 * size);
  ctx.lineTo(0.3 * size, -1.13 * size + wave);
  ctx.lineTo(0.12 * size, -1.07 * size);
  ctx.fill();
}

function sharkFin(
  ctx: Ctx,
  paint: PopcornPaint,
  x: number,
  sea: number,
  size: number,
  facing: number
) {
  ctx.fillStyle = paint.violet950;
  ctx.beginPath();
  ctx.moveTo(x + facing * size * 0.45, sea);
  ctx.quadraticCurveTo(
    x + facing * size * 0.25,
    sea - size * 0.75,
    x - facing * size * 0.25,
    sea - size
  );
  ctx.quadraticCurveTo(x - facing * size * 0.05, sea - size * 0.45, x - facing * size * 0.4, sea);
  ctx.fill();
  ctx.strokeStyle = paint.rose300;
  ctx.lineWidth = 1;
  withAlpha(ctx, 0.7, () => {
    ctx.beginPath();
    ctx.moveTo(x + facing * size * 0.45, sea);
    ctx.quadraticCurveTo(
      x + facing * size * 0.25,
      sea - size * 0.75,
      x - facing * size * 0.25,
      sea - size
    );
    ctx.stroke();
  });
  ctx.fillStyle = paint.rose300;
  withAlpha(ctx, 0.5, () => {
    ctx.fillRect(x - size * 0.6, sea, size * 1.2, 1.2);
    ctx.fillRect(x - facing * size * 1.3, sea + 2, size * 0.6, 1);
  });
}

function drawPirates(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  const horizon = y + height * 0.64;
  gradient(ctx, screen, [
    [0, paint.indigo950],
    [0.38, paint.pink800],
    [0.64, paint.orange400],
    [0.641, paint.pink8003],
    [1, paint.indigo950],
  ]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, horizon - y);
  ctx.clip();
  ctx.fillStyle = paint.amber200;
  dot(ctx, x + width * 0.72, horizon + height * 0.04, height * 0.2);
  ctx.restore();
  ctx.fillStyle = paint.amber200;
  for (let line = 0; line < 4; line++) {
    const half = height * (0.16 - line * 0.03);
    withAlpha(ctx, 0.55 - line * 0.1, () =>
      ctx.fillRect(x + width * 0.72 - half, horizon + 3 + line * 5, half * 2, 1.5)
    );
  }
  ctx.fillStyle = paint.pink900;
  repeatAcross(screen, 420, time * 5, (left, index) => {
    if (hash(index + 7) < 0.3) return;
    const islandX = left + 80 + hash(index) * 120;
    const islandW = 34 + hash(index + 2) * 22;
    ctx.beginPath();
    ctx.ellipse(islandX, horizon + 1, islandW, height * 0.09, 0, Math.PI, FULL_TURN);
    ctx.fill();
    ctx.strokeStyle = paint.pink900;
    palm(ctx, islandX - islandW * 0.25, horizon - height * 0.05, height * 0.24, 0.6);
    palm(ctx, islandX + islandW * 0.2, horizon - height * 0.04, height * 0.18, -0.5);
  });
  ctx.fillStyle = paint.rose300;
  for (let row = 0; row < 3; row++) {
    const rowY = horizon + height * (0.12 + row * 0.09);
    withAlpha(ctx, 0.3 - row * 0.06, () =>
      repeatAcross(screen, 46 + row * 14, time * (14 + row * 10), (left, index) =>
        ctx.fillRect(left + hash(index + row * 31) * 20, rowY, 8 + hash(index) * 8, 1.2)
      )
    );
  }
  const shipSize = height * 0.5;
  const shipX = x + width * 0.28;
  const circling = time * 0.7;
  const finAhead = Math.sin(circling) > 0;
  const circleFin = () =>
    sharkFin(
      ctx,
      paint,
      shipX + Math.cos(circling) * width * 0.2,
      horizon + height * (0.15 + Math.sin(circling) * 0.07),
      height * 0.13 * (0.85 + Math.sin(circling) * 0.15),
      finAhead ? -1 : 1
    );
  if (!finAhead) circleFin();
  ctx.save();
  ctx.translate(shipX, horizon + height * 0.1 + Math.sin(time * 1.6) * 1.2);
  ctx.rotate(Math.sin(time * 1.6 + 0.6) * 0.035);
  ctx.fillStyle = paint.violet950;
  ctx.strokeStyle = paint.violet950;
  galleon(ctx, shipSize, time, paint.purple950);
  ctx.restore();
  if (finAhead) circleFin();
}

function fern(ctx: Ctx, x: number, base: number, size: number) {
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.4, size * 0.12);
  for (const angle of [-2.5, -2.05, -1.57, -1.1, -0.65]) {
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(
      x + Math.cos(angle) * size * 0.7,
      base + Math.sin(angle) * size * 0.9,
      x + Math.cos(angle) * size * 1.1,
      base + Math.sin(angle) * size * 0.6
    );
    ctx.stroke();
  }
}

function longNeck(ctx: Ctx, x: number, base: number, size: number, time: number) {
  ctx.lineCap = 'round';
  ctx.lineWidth = size * 0.085;
  for (const [legX, phase] of [
    [-0.2, 0],
    [-0.1, Math.PI],
    [0.12, Math.PI],
    [0.22, 0],
  ] as const) {
    const swing = Math.sin(time * 2.4 + phase) * size * 0.035;
    ctx.beginPath();
    ctx.moveTo(x + legX * size, base - size * 0.32);
    ctx.lineTo(x + legX * size + swing, base - size * 0.03);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(x, base - size * 0.4, size * 0.33, size * 0.16, -0.06, 0, FULL_TURN);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - size * 0.26, base - size * 0.5);
  ctx.quadraticCurveTo(x - size * 0.6, base - size * 0.44, x - size * 0.8, base - size * 0.2);
  ctx.quadraticCurveTo(x - size * 0.55, base - size * 0.32, x - size * 0.24, base - size * 0.3);
  ctx.fill();
  const nod = Math.sin(time * 1.2) * size * 0.02;
  ctx.lineWidth = size * 0.1;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.2, base - size * 0.44);
  ctx.quadraticCurveTo(
    x + size * 0.36,
    base - size * 0.72,
    x + size * 0.42,
    base - size * 0.98 + nod
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(
    x + size * 0.48,
    base - size * 0.99 + nod,
    size * 0.09,
    size * 0.05,
    0.15,
    0,
    FULL_TURN
  );
  ctx.fill();
}

function pterosaur(ctx: Ctx, x: number, y: number, time: number) {
  const flap = Math.sin(time * 7) * 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + flap);
  ctx.quadraticCurveTo(x - 5, y - 5, x, y);
  ctx.quadraticCurveTo(x + 5, y - 5, x + 10, y + flap);
  ctx.moveTo(x, y);
  ctx.lineTo(x + 5, y + 1.5);
  ctx.stroke();
}

function waterGlass(
  ctx: Ctx,
  paint: PopcornPaint,
  x: number,
  base: number,
  size: number,
  time: number
) {
  const beat = (time * 2.4) / Math.PI;
  const age = beat - Math.floor(beat);
  const jolt = Math.max(0, 1 - age * 5) * Math.sin(age * 60) * size * 0.015;
  const topHalf = size * 0.3;
  const footHalf = size * 0.23;
  const top = base - size;
  const waterY = base - size * 0.62;
  const halfAt = (level: number) => footHalf + ((topHalf - footHalf) * (base - level)) / size;
  const rim = size * 0.1;
  ctx.save();
  ctx.translate(jolt, 0);
  ctx.fillStyle = paint.sky300;
  withAlpha(ctx, 0.4, () => {
    ctx.beginPath();
    ctx.moveTo(x - halfAt(waterY), waterY);
    ctx.lineTo(x + halfAt(waterY), waterY);
    ctx.lineTo(x + footHalf, base);
    ctx.lineTo(x - footHalf, base);
    ctx.fill();
  });
  ctx.strokeStyle = paint.sky100;
  ctx.lineWidth = 1.2;
  withAlpha(ctx, 0.9, () => {
    ctx.beginPath();
    ctx.ellipse(x, waterY, halfAt(waterY), rim, 0, 0, FULL_TURN);
    ctx.stroke();
  });
  for (const delay of [0, 0.25]) {
    const spread = 0.2 + (0.8 * (age - delay)) / 0.6;
    if (age < delay || spread >= 1) continue;
    withAlpha(ctx, (1 - spread) * 1.25, () => {
      ctx.beginPath();
      ctx.ellipse(x, waterY, halfAt(waterY) * spread, rim * spread, 0, 0, FULL_TURN);
      ctx.stroke();
    });
  }
  ctx.strokeStyle = paint.slate100;
  ctx.lineWidth = 1.5;
  withAlpha(ctx, 0.85, () => {
    ctx.beginPath();
    ctx.moveTo(x - topHalf, top);
    ctx.lineTo(x - footHalf, base);
    ctx.lineTo(x + footHalf, base);
    ctx.lineTo(x + topHalf, top);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, top, topHalf, rim, 0, 0, FULL_TURN);
    ctx.stroke();
  });
  ctx.fillStyle = paint.slate100;
  withAlpha(ctx, 0.35, () =>
    ctx.fillRect(x - topHalf * 0.7, top + size * 0.12, size * 0.05, size * 0.7)
  );
  ctx.restore();
}

function drawDinosaurs(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  const ground = y + height * 0.84;
  gradient(ctx, screen, [
    [0, paint.teal900],
    [0.6, paint.green6002],
    [1, paint.yellow300],
  ]);
  const peakX = x + width * 0.74;
  ctx.fillStyle = paint.green7002;
  ctx.beginPath();
  ctx.moveTo(peakX - height * 0.9, ground);
  ctx.lineTo(peakX - height * 0.14, y + height * 0.3);
  ctx.lineTo(peakX + height * 0.14, y + height * 0.3);
  ctx.lineTo(peakX + height * 0.9, ground);
  ctx.fill();
  ctx.fillStyle = paint.orange400;
  withAlpha(ctx, 0.6 + 0.3 * Math.sin(time * 3), () =>
    ctx.fillRect(peakX - height * 0.12, y + height * 0.3, height * 0.24, 1.5)
  );
  ctx.fillStyle = paint.green4002;
  for (let puff = 0; puff < 3; puff++) {
    const rise = (time * 0.12 + puff / 3) % 1;
    withAlpha(ctx, 0.55 * (1 - rise), () =>
      dot(
        ctx,
        peakX + rise * height * 0.25,
        y + height * (0.24 - rise * 0.28),
        height * (0.06 + rise * 0.08)
      )
    );
  }
  ctx.fillStyle = paint.teal9002;
  ridge(ctx, screen, ground, height * 0.2, 46, time * 7);
  ctx.fillStyle = paint.teal9505;
  const groundAt = ridge(ctx, screen, y + height * 0.92, height * 0.07, 70, time * 20);
  ctx.strokeStyle = paint.teal9505;
  pterosaur(
    ctx,
    x + width * (1.1 - ((time * 0.07) % 1.3)),
    y + height * 0.22 + Math.sin(time) * 3,
    time
  );
  ctx.fillStyle = paint.teal9504;
  ctx.strokeStyle = paint.teal9504;
  longNeck(ctx, x + width * 0.36, groundAt(x + width * 0.36) + 3, height * 0.62, time);
  ctx.strokeStyle = paint.teal9503;
  repeatAcross(screen, 90, time * 20, (left, index) => {
    if (hash(index + 4) < 0.4) return;
    fern(ctx, left + hash(index) * 50, y + height, height * (0.16 + hash(index + 6) * 0.1));
  });
  waterGlass(ctx, paint, x + width * 0.86, y + height - 2, height * 0.5, time);
}

function detective(ctx: Ctx, x: number, base: number, size: number) {
  ctx.fillRect(x - size * 0.05, base - size * 0.3, size * 0.035, size * 0.3);
  ctx.fillRect(x + size * 0.015, base - size * 0.3, size * 0.035, size * 0.3);
  ctx.beginPath();
  ctx.moveTo(x - size * 0.08, base - size * 0.74);
  ctx.lineTo(x + size * 0.08, base - size * 0.74);
  ctx.lineTo(x + size * 0.12, base - size * 0.26);
  ctx.lineTo(x - size * 0.12, base - size * 0.26);
  ctx.fill();
  dot(ctx, x, base - size * 0.82, size * 0.06);
  ctx.beginPath();
  ctx.ellipse(x, base - size * 0.86, size * 0.12, size * 0.02, 0, 0, FULL_TURN);
  ctx.fill();
  ctx.fillRect(x - size * 0.06, base - size * 0.95, size * 0.12, size * 0.09);
}

function drawNoir(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  const street = y + height * 0.88;
  gradient(ctx, screen, [
    [0, paint.gray9503],
    [1, paint.gray900],
  ]);
  const moonX = x + width * 0.8;
  const moonY = y + height * 0.22;
  ctx.fillStyle = paint.gray200;
  dot(ctx, moonX, moonY, height * 0.13);
  ctx.fillStyle = paint.gray9507;
  withAlpha(ctx, 0.85, () => {
    ctx.beginPath();
    ctx.roundRect(
      moonX - height * 0.4 + Math.sin(time * 0.2) * 6,
      moonY + height * 0.02,
      height * 0.55,
      height * 0.06,
      height * 0.03
    );
    ctx.fill();
  });
  repeatAcross(screen, 64, 0, (left, index) => {
    const tall = height * (0.3 + hash(index) * 0.2);
    ctx.fillStyle = paint.gray9507;
    ctx.fillRect(left, street - tall, 52, tall);
    ctx.fillStyle = paint.amber100;
    if (hash(index + 11) > 0.35)
      withAlpha(ctx, 0.7, () =>
        ctx.fillRect(
          left + 8 + Math.floor(hash(index + 3) * 3) * 12,
          street - tall + 8 + Math.floor(hash(index + 5) * 3) * 10,
          5,
          6
        )
      );
  });
  ctx.fillStyle = paint.gray9506;
  repeatAcross(screen, 120, 37, (left, index) => {
    const tall = height * (0.18 + hash(index + 21) * 0.14);
    ctx.fillRect(left, street - tall, 96, tall);
    ctx.fillRect(left + 70, street - tall - 8, 7, 8);
  });
  const lampX = x + width * 0.3;
  const lampTop = y + height * 0.3;
  const cone = ctx.createLinearGradient(0, lampTop, 0, street);
  cone.addColorStop(0, paint.yellow200A40);
  cone.addColorStop(1, paint.yellow200A06);
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(lampX + 5, lampTop + 3);
  ctx.lineTo(lampX + 5 + height * 0.36, street);
  ctx.lineTo(lampX + 5 - height * 0.36, street);
  ctx.fill();
  ctx.fillStyle = paint.gray9502;
  ctx.fillRect(x, street, width, y + height - street);
  ctx.fillRect(lampX - 1, lampTop, 2.5, street - lampTop);
  ctx.fillRect(lampX - 1, lampTop, 8, 2);
  ctx.fillStyle = paint.yellow2002;
  ctx.fillRect(lampX + 3, lampTop + 2, 4, 2);
  ctx.fillStyle = paint.gray9502;
  detective(ctx, lampX + height * 0.14, street, height * 0.5);
  ctx.strokeStyle = paint.gray500;
  ctx.lineWidth = 0.8;
  withAlpha(ctx, 0.3, () => {
    ctx.beginPath();
    for (let drop = 0; drop < 18; drop++) {
      const dropX = x + ((hash(drop) * width + time * 30) % width);
      const dropY = y + ((hash(drop + 50) * height + time * 220) % height);
      ctx.moveTo(dropX, dropY);
      ctx.lineTo(dropX - 1.5, dropY + 6);
    }
    ctx.stroke();
  });
}

function heart(ctx: Ctx, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.9);
  ctx.bezierCurveTo(
    x - size * 1.4,
    y - size * 0.1,
    x - size * 0.5,
    y - size * 1.1,
    x,
    y - size * 0.3
  );
  ctx.bezierCurveTo(
    x + size * 0.5,
    y - size * 1.1,
    x + size * 1.4,
    y - size * 0.1,
    x,
    y + size * 0.9
  );
  ctx.fill();
}

function couple(ctx: Ctx, x: number, base: number, size: number) {
  ctx.fillRect(x - size * 0.16, base - size * 0.32, size * 0.04, size * 0.32);
  ctx.fillRect(x - size * 0.09, base - size * 0.32, size * 0.04, size * 0.32);
  ctx.beginPath();
  ctx.roundRect(x - size * 0.19, base - size * 0.74, size * 0.17, size * 0.44, size * 0.06);
  ctx.fill();
  dot(ctx, x - size * 0.105, base - size * 0.84, size * 0.075);
  ctx.beginPath();
  ctx.moveTo(x + size * 0.07, base - size * 0.68);
  ctx.lineTo(x + size * 0.15, base - size * 0.68);
  ctx.lineTo(x + size * 0.24, base - size * 0.08);
  ctx.lineTo(x - size * 0.02, base - size * 0.08);
  ctx.fill();
  ctx.fillRect(x + size * 0.06, base - size * 0.1, size * 0.03, size * 0.1);
  ctx.fillRect(x + size * 0.13, base - size * 0.1, size * 0.03, size * 0.1);
  dot(ctx, x + size * 0.11, base - size * 0.78, size * 0.07);
  ctx.lineWidth = size * 0.04;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.03, base - size * 0.6);
  ctx.quadraticCurveTo(x + size * 0.02, base - size * 0.48, x + size * 0.08, base - size * 0.58);
  ctx.stroke();
}

function drawRomance(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  gradient(ctx, screen, [
    [0, paint.pink8002],
    [0.5, paint.rose400],
    [1, paint.orange3002],
  ]);
  const sunX = x + width * 0.62;
  const sunY = y + height * 0.66;
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.7);
  glow.addColorStop(0, paint.gray50A55);
  glow.addColorStop(1, paint.gray50A00);
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = paint.gray503;
  dot(ctx, sunX, sunY, height * 0.17);
  ctx.fillStyle = paint.pink5002;
  ridge(ctx, screen, y + height * 0.9, height * 0.16, 60, time * 4);
  const hillX = x + width * 0.3;
  const reach = width * 0.4;
  const bottom = y + height;
  const crest = y + height * 0.3;
  const hillY = (px: number) => {
    const t = (px - (hillX - reach)) / (2 * reach);
    return (1 - t) * (1 - t) * bottom + 2 * t * (1 - t) * crest + t * t * bottom;
  };
  ctx.fillStyle = paint.pink9502;
  ctx.beginPath();
  ctx.moveTo(hillX - reach, bottom);
  ctx.quadraticCurveTo(hillX, crest, hillX + reach, bottom);
  ctx.fill();
  const treeX = hillX - width * 0.12;
  const treeBase = hillY(treeX) + 2;
  const trunk = height * 0.3;
  ctx.beginPath();
  ctx.moveTo(treeX - height * 0.03, treeBase);
  ctx.quadraticCurveTo(
    treeX - height * 0.01,
    treeBase - trunk * 0.5,
    treeX - height * 0.012,
    treeBase - trunk
  );
  ctx.lineTo(treeX + height * 0.012, treeBase - trunk);
  ctx.quadraticCurveTo(
    treeX + height * 0.01,
    treeBase - trunk * 0.5,
    treeX + height * 0.03,
    treeBase
  );
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, height * 0.016);
  ctx.beginPath();
  ctx.moveTo(treeX, treeBase - trunk * 0.55);
  ctx.quadraticCurveTo(
    treeX + height * 0.05,
    treeBase - trunk * 0.7,
    treeX + height * 0.09,
    treeBase - trunk * 0.95
  );
  ctx.moveTo(treeX, treeBase - trunk * 0.65);
  ctx.quadraticCurveTo(
    treeX - height * 0.05,
    treeBase - trunk * 0.8,
    treeX - height * 0.08,
    treeBase - trunk
  );
  ctx.stroke();
  for (const [dx, dy, radius] of [
    [0, -0.44, 0.13],
    [-0.11, -0.38, 0.1],
    [0.11, -0.38, 0.1],
    [-0.06, -0.5, 0.1],
    [0.07, -0.5, 0.1],
    [-0.15, -0.31, 0.07],
    [0.15, -0.31, 0.07],
    [0, -0.33, 0.09],
  ] as const)
    dot(ctx, treeX + height * dx, treeBase + height * dy, height * radius);
  const coupleX = hillX + width * 0.03;
  const coupleBase = hillY(coupleX) + 1;
  couple(ctx, coupleX, coupleBase, height * 0.36);
  ctx.fillStyle = paint.rose200;
  for (let index = 0; index < 3; index++) {
    const rise = (time * 0.16 + index / 3) % 1;
    withAlpha(ctx, Math.sin(rise * Math.PI) * 0.9, () =>
      heart(
        ctx,
        coupleX + Math.sin(rise * 6 + index * 2) * 5,
        coupleBase - height * (0.42 + rise * 0.3),
        2.2 + (index % 2)
      )
    );
  }
}

function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawCrawlIntro(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: GenreScreen,
  crawl: PopcornCrawl,
  since: number
) {
  const { x, y, width, height } = screen;
  ctx.font = `${Math.round(height * 0.1)}px ${crawl.font}`;
  ctx.fillStyle = paint.sky400;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(ctx, crawl.intro, width * 0.7);
  const lineHeight = height * 0.15;
  const top = y + height / 2 - ((lines.length - 1) * lineHeight) / 2;
  withAlpha(ctx, Math.min(1, since * 1.5, (CRAWL.introSeconds - since) * 1.5), () =>
    lines.forEach((line, index) => ctx.fillText(line, x + width * 0.15, top + index * lineHeight))
  );
}

type CrawlRow = { text: string; size: number };

function crawlRows(ctx: Ctx, screen: GenreScreen, crawl: PopcornCrawl): CrawlRow[] {
  ctx.font = `800 ${(screen.height * CRAWL.size * 0.85).toFixed(1)}px ${crawl.font}`;
  const rows: CrawlRow[] = [
    { text: crawl.episode, size: 0.8 },
    { text: crawl.title, size: 1.25 },
  ];
  for (const paragraph of crawl.text.split('\n\n')) {
    rows.push({ text: '', size: 0 });
    for (const text of wrapLines(ctx, paragraph, screen.width * CRAWL.wrap))
      rows.push({ text, size: 0.85 });
  }
  return rows;
}

function drawCrawlText(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: GenreScreen,
  crawl: PopcornCrawl,
  rolling: number
) {
  const { x, y, width, height } = screen;
  const horizon = y - height * CRAWL.horizon;
  const bottom = y + height * CRAWL.bottom;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = paint.yellow400;
  crawlRows(ctx, screen, crawl).forEach((row, index) => {
    const depth = rolling / CRAWL.lineSeconds - index * CRAWL.rowGap;
    if (!row.text || depth < 0 || depth > 1) return;
    const eased = 1 - Math.pow(1 - depth, 1.6);
    const size = height * CRAWL.size * row.size * (1 - eased * CRAWL.shrink);
    if (size < 2) return;
    ctx.font = `800 ${size.toFixed(1)}px ${crawl.font}`;
    ctx.save();
    ctx.translate(x + width / 2, bottom - (bottom - horizon) * eased);
    ctx.scale(1, CRAWL.tilt);
    withAlpha(ctx, Math.min(1, (1 - depth) * 4), () => ctx.fillText(row.text, 0, 0));
    ctx.restore();
  });
  ctx.textAlign = 'left';
}

function drawStarfield(ctx: Ctx, paint: PopcornPaint, screen: GenreScreen, time: number) {
  const { x, y, width, height } = screen;
  ctx.fillStyle = paint.black;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = paint.slate200;
  for (let star = 0; star < STAR_COUNT; star++) {
    const twinkle = 0.3 + hash(star + 7) * 0.5 + Math.sin(time * 1.5 + star) * 0.2;
    withAlpha(ctx, twinkle, () =>
      ctx.fillRect(x + hash(star) * width, y + hash(star + 50) * height, 1, 1)
    );
  }
}

function drawSaga(
  ctx: Ctx,
  paint: PopcornPaint,
  screen: GenreScreen,
  crawl: PopcornCrawl,
  { time, since }: { time: number; since: number }
) {
  drawStarfield(ctx, paint, screen, time);
  if (since < CRAWL.introSeconds) drawCrawlIntro(ctx, paint, screen, crawl, since);
  else drawCrawlText(ctx, paint, screen, crawl, since - CRAWL.introSeconds);
}

export function drawGenreFeature(
  ctx: Ctx,
  paint: PopcornPaint,
  {
    genre,
    screen,
    time,
    stageTime,
    crawl,
  }: {
    genre: PopcornGenre;
    screen: GenreScreen;
    time: number;
    stageTime: number;
    crawl: PopcornCrawl;
  },
  adventure: () => void
) {
  if (genre === 'western') drawWestern(ctx, paint, screen, time);
  else if (genre === 'horror') drawHorror(ctx, paint, screen, time);
  else if (genre === 'scifi') drawScifi(ctx, paint, screen, time);
  else if (genre === 'saga') drawSaga(ctx, paint, screen, crawl, { time, since: stageTime });
  else if (genre === 'pirates') drawPirates(ctx, paint, screen, time);
  else if (genre === 'dinosaurs') drawDinosaurs(ctx, paint, screen, time);
  else if (genre === 'noir') drawNoir(ctx, paint, screen, time);
  else if (genre === 'romance') drawRomance(ctx, paint, screen, time);
  else adventure();
}
