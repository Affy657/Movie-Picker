import { dot, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import type { PopcornPalette } from './popcornPalette';
import { POPCORN_STAGES } from './popcornRun';

const ROOM_DARKNESS = 0.55;

type Screen = { x: number; y: number; width: number; height: number };

export type PopcornRoomView = {
  width: number;
  height: number;
  groundY: number;
  scroll: number;
  time: number;
  stageFrom: number;
  stageTo: number;
  stageBlend: number;
};

const TRAILER_CUT_SECONDS = 0.7;
const SEAT_PITCH = 46;
const HOLE_PITCH = 24;
const FRAME_PITCH = 120;

function drawCurtain(ctx: Ctx, palette: PopcornPalette, screen: Screen) {
  ctx.fillStyle = palette.curtain;
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
  ctx.fillStyle = palette.curtainFold;
  for (let x = screen.x + 6; x < screen.x + screen.width; x += 14)
    ctx.fillRect(x, screen.y, 5, screen.height);
  ctx.fillStyle = palette.valance;
  ctx.fillRect(screen.x, screen.y, screen.width, 4);
}

function drawTrailers(ctx: Ctx, palette: PopcornPalette, screen: Screen, time: number) {
  const cut = Math.floor(time / TRAILER_CUT_SECONDS) % 4;
  const cuts = [palette.trailer1, palette.trailer2, palette.trailer3, palette.trailer4];
  const { x, y, width, height } = screen;
  ctx.fillStyle = cuts[cut] ?? palette.trailer1;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = palette.trailerLight;
  withAlpha(ctx, 0.16, () =>
    dot(ctx, x + width * (0.25 + 0.15 * cut), y + height * 0.48, height * 0.22)
  );
  ctx.fillStyle = palette.letterbox;
  withAlpha(ctx, 0.55, () => ctx.fillRect(x, y + height * 0.72, width, height * 0.28));
  if (cut === 3) {
    ctx.fillStyle = palette.trailerLight;
    withAlpha(ctx, 0.75, () => {
      ctx.fillRect(x + width * 0.35, y + height * 0.4, width * 0.3, 3);
      ctx.fillRect(x + width * 0.42, y + height * 0.4 + 7, width * 0.16, 2);
    });
  }
  ctx.fillStyle = palette.letterbox;
  ctx.fillRect(x, y, width, height * 0.1);
  ctx.fillRect(x, y + height * 0.9, width, height * 0.1);
}

function drawHill(
  ctx: Ctx,
  screen: Screen,
  time: number,
  wave: { speed: number; amplitude: number; base: number }
) {
  const { x, y, width, height } = screen;
  ctx.beginPath();
  ctx.moveTo(x, y + height);
  for (let step = 0; step <= width; step += 6) {
    ctx.lineTo(
      x + step,
      y + height * wave.base - Math.sin((step + time * wave.speed) / 38) * height * wave.amplitude
    );
  }
  ctx.lineTo(x + width, y + height);
  ctx.closePath();
  ctx.fill();
}

function drawFeature(ctx: Ctx, palette: PopcornPalette, screen: Screen, time: number) {
  const { x, y, width, height } = screen;
  const sky = ctx.createLinearGradient(0, y, 0, y + height);
  sky.addColorStop(0, palette.filmSky);
  sky.addColorStop(1, palette.filmGlow);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = palette.moon;
  withAlpha(ctx, 0.85, () => dot(ctx, x + width * 0.74, y + height * 0.3, height * 0.11));
  ctx.fillStyle = palette.hillFar;
  drawHill(ctx, screen, time, { speed: 8, amplitude: 0.08, base: 0.7 });
  ctx.fillStyle = palette.hillNear;
  drawHill(ctx, screen, time, { speed: 16, amplitude: 0.1, base: 0.82 });
}

function drawFinale(ctx: Ctx, palette: PopcornPalette, screen: Screen, time: number) {
  const { x, y, width, height } = screen;
  const sky = ctx.createLinearGradient(0, y, 0, y + height);
  sky.addColorStop(0, palette.blastSky);
  sky.addColorStop(1, palette.blastGlow);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, width, height);
  for (let index = 0; index < 3; index++) {
    const fade = (time * 0.8 + index / 3) % 1;
    const centreX = x + width * (0.25 + 0.25 * index);
    const centreY = y + height * (0.55 - 0.1 * (index % 2));
    ctx.fillStyle = palette.blast;
    withAlpha(ctx, (1 - fade) * 0.7, () =>
      dot(ctx, centreX, centreY, height * (0.08 + 0.3 * fade))
    );
    ctx.fillStyle = palette.blastCore;
    withAlpha(ctx, (1 - fade) * 0.6, () =>
      dot(ctx, centreX, centreY, height * (0.04 + 0.12 * fade))
    );
  }
  ctx.fillStyle = palette.blastGround;
  ctx.fillRect(x, y + height * 0.84, width, height * 0.16);
}

function drawCredits(ctx: Ctx, palette: PopcornPalette, screen: Screen, time: number) {
  const { x, y, width, height } = screen;
  ctx.fillStyle = palette.letterbox;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = palette.creditsLine;
  withAlpha(ctx, 0.5, () => {
    for (let row = 0; row < 14; row++) {
      const lineY = y + height - ((time * 16 + row * 13) % (height + 16));
      const lineWidth = width * (0.12 + ((row * 29) % 10) / 36);
      ctx.fillRect(x + (width - lineWidth) / 2, lineY, lineWidth, 2);
    }
  });
}

const SCREENS = [drawCurtain, drawTrailers, drawFeature, drawFinale, drawCredits] as const;

function drawScreenContent(
  ctx: Ctx,
  palette: PopcornPalette,
  stage: number,
  screen: Screen,
  time: number
) {
  const draw = SCREENS[stage] ?? drawCredits;
  draw(ctx, palette, screen, time);
}

function lightOf(view: PopcornRoomView): number {
  const from = POPCORN_STAGES[view.stageFrom]?.light ?? 1;
  const to = POPCORN_STAGES[view.stageTo]?.light ?? 1;
  return from + (to - from) * view.stageBlend;
}

function drawSconces(ctx: Ctx, palette: PopcornPalette, view: PopcornRoomView, light: number) {
  for (const x of [view.width * 0.07, view.width * 0.93]) {
    const glow = ctx.createRadialGradient(x, 40, 1, x, 40, 46);
    glow.addColorStop(0, palette.glow);
    glow.addColorStop(1, palette.glowFade);
    ctx.fillStyle = glow;
    withAlpha(ctx, light * 0.7, () => ctx.fillRect(x - 46, 0, 92, 90));
    ctx.fillStyle = light > 0.2 ? palette.sconce : palette.sconceOff;
    ctx.beginPath();
    ctx.moveTo(x - 5, 36);
    ctx.lineTo(x + 5, 36);
    ctx.lineTo(x + 3, 46);
    ctx.lineTo(x - 3, 46);
    ctx.closePath();
    ctx.fill();
  }
}

function drawScreen(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: Screen,
  light: number
) {
  ctx.fillStyle = palette.wall;
  roundRect(ctx, screen.x, screen.y, screen.width, screen.height, 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(screen.x, screen.y, screen.width, screen.height);
  ctx.clip();
  if (view.stageBlend < 1) drawScreenContent(ctx, palette, view.stageFrom, screen, view.time);
  withAlpha(ctx, view.stageBlend, () =>
    drawScreenContent(ctx, palette, view.stageTo, screen, view.time)
  );
  ctx.fillStyle = palette.sky;
  withAlpha(ctx, 0.35 * light, () => ctx.fillRect(screen.x, screen.y, screen.width, screen.height));
  ctx.restore();
}

function drawBeam(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: Screen,
  light: number
) {
  const beam = ctx.createLinearGradient(view.width, 0, view.width * 0.5, view.groundY);
  beam.addColorStop(0, palette.beam);
  beam.addColorStop(1, palette.beamFade);
  ctx.fillStyle = beam;
  withAlpha(ctx, (0.05 + 0.2 * (1 - light)) / 0.25, () => {
    ctx.beginPath();
    ctx.moveTo(view.width + 4, -4);
    ctx.lineTo(screen.x, screen.y);
    ctx.lineTo(screen.x, screen.y + screen.height);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = palette.dust;
  for (let index = 0; index < 14; index++) {
    const drift = (index * 97 + view.scroll * 0.05) % view.width;
    const y = ((index * 53) % (view.groundY * 0.4)) + 22;
    ctx.fillRect(view.width - ((drift * 1.3) % view.width) * 0.6, y, 1.5, 1.5);
  }
}

function drawFloor(ctx: Ctx, palette: PopcornPalette, view: PopcornRoomView) {
  const { width, height, groundY, scroll } = view;
  const seatOffset = (scroll * 0.35) % SEAT_PITCH;
  for (let x = -seatOffset - SEAT_PITCH; x < width + SEAT_PITCH; x += SEAT_PITCH) {
    ctx.fillStyle = palette.seat;
    roundRect(ctx, x, groundY - 20, 40, 22, 8);
    ctx.fillStyle = palette.seatEdge;
    ctx.fillRect(x + 6, groundY - 17, 28, 2);
  }
  ctx.fillStyle = palette.strip;
  ctx.fillRect(0, groundY, width, height - groundY);
  ctx.fillStyle = palette.stripEdge;
  ctx.fillRect(0, groundY, width, 1);
  ctx.fillStyle = palette.hole;
  for (let x = -(scroll % HOLE_PITCH); x < width; x += HOLE_PITCH) {
    roundRect(ctx, x + 7, groundY + 5, 10, 6, 2);
    roundRect(ctx, x + 7, height - 11, 10, 6, 2);
  }
  ctx.fillStyle = palette.frame;
  for (let x = -(scroll % FRAME_PITCH); x < width; x += FRAME_PITCH)
    ctx.fillRect(x, groundY + 14, 1, height - groundY - 28);
}

function drawDarkness(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: Screen,
  light: number
) {
  const darkness = ROOM_DARKNESS * (1 - light);
  if (darkness <= 0) return;
  ctx.fillStyle = palette.sky;
  withAlpha(ctx, darkness, () => {
    ctx.beginPath();
    ctx.rect(0, 0, view.width, view.height);
    ctx.rect(screen.x, screen.y, screen.width, screen.height);
    ctx.fill('evenodd');
  });
}

export function drawPopcornRoom(ctx: Ctx, palette: PopcornPalette, view: PopcornRoomView) {
  const light = lightOf(view);
  const sky = ctx.createLinearGradient(0, 0, 0, view.groundY);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.sky);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.fillStyle = palette.ceiling;
  withAlpha(ctx, 0.08 * light, () => ctx.fillRect(0, 0, view.width, view.groundY));
  drawSconces(ctx, palette, view, light);
  const screen = {
    x: view.width * 0.18,
    y: 18,
    width: view.width * 0.64,
    height: view.groundY * 0.42,
  };
  drawScreen(ctx, palette, view, screen, light);
  drawFloor(ctx, palette, view);
  drawDarkness(ctx, palette, view, screen, light);
  drawBeam(ctx, palette, view, screen, light);
}
