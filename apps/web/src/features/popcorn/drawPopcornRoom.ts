import { drawGenreFeature } from './drawGenres';
import {
  drawHallCurtains,
  drawHallUsher,
  hallCrowdBox,
  paintHallCrowd,
} from './drawPopcornAudience';
import { hallDarkness, paintHallBackdrop } from './drawPopcornHall';
import { roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import {
  drawAdventureStage,
  drawCreditsStage,
  drawFinaleStage,
  drawTrailersStage,
} from './drawStages';
import {
  hallCrowd,
  hallCurtainOpening,
  hallRoomFade,
  hallRoomOf,
  hallStartle,
  hallTintMoment,
  hallUsherProgress,
  screenOf,
  type HallScreen,
  type PopcornRoomView,
} from './popcornHall';
import type { PopcornLayers } from './popcornLayers';
import type { PopcornPalette } from './popcornPalette';
import { POPCORN_STAGES } from './popcornRun';
import type { PopcornTint, PopcornTints } from './popcornTint';

export type { PopcornRoomView } from './popcornHall';

const FINISHED_STAGE_SECONDS = 999;
const HOLE_PITCH = 24;
const FRAME_PITCH = 120;
const ROOM_DARKNESS = 0.55;
const SCREEN_WASH = 0.35;
const CHEER_SWAY = 5;

type StageMoment = { index: number; stageTime: number };

function lobbyScreen(ctx: Ctx, palette: PopcornPalette, view: PopcornRoomView, screen: HallScreen) {
  const { hall } = palette;
  if (hallRoomOf(view.stageTo) === 'open') {
    const blank = ctx.createLinearGradient(0, screen.y, 0, screen.y + screen.height);
    blank.addColorStop(0, hall.openBlankTop);
    blank.addColorStop(1, hall.openBlankBottom);
    ctx.fillStyle = blank;
  } else ctx.fillStyle = hall.closedScreen;
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
}

function drawScreenContent(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: HallScreen,
  stage: StageMoment
) {
  const { paint } = palette;
  const { time } = view;
  switch (POPCORN_STAGES[stage.index]?.id ?? 'lobby') {
    case 'lobby':
      lobbyScreen(ctx, palette, view, screen);
      return;
    case 'trailers':
      drawTrailersStage(ctx, paint, screen, stage.stageTime);
      return;
    case 'feature':
      drawGenreFeature(
        ctx,
        paint,
        { genre: view.genre, screen, time, stageTime: stage.stageTime, crawl: view.crawl },
        () => drawAdventureStage(ctx, paint, screen, time)
      );
      return;
    case 'finale':
      drawFinaleStage(ctx, paint, screen, time);
      return;
    default:
      drawCreditsStage(ctx, paint, screen, time);
  }
}

function stageLight(stage: number): number {
  return POPCORN_STAGES[stage]?.light ?? 1;
}

function blendedLight(view: PopcornRoomView): number {
  const from = stageLight(view.stageFrom);
  return from + (stageLight(view.stageTo) - from) * view.stageBlend;
}

function blending(view: PopcornRoomView): boolean {
  return view.stageBlend < 1 && view.stageFrom !== view.stageTo;
}

function darken(layer: Ctx, palette: PopcornPalette, light: number, width: number, height: number) {
  const darkness = ROOM_DARKNESS * (1 - light);
  if (darkness <= 0) return;
  layer.globalCompositeOperation = 'source-atop';
  layer.fillStyle = palette.sky;
  withAlpha(layer, darkness, () => layer.fillRect(0, 0, width, height));
  layer.globalCompositeOperation = 'source-over';
}

function drawScreen(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: HallScreen,
  light: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(screen.x, screen.y, screen.width, screen.height);
  ctx.clip();
  if (view.stageBlend < 1)
    drawScreenContent(ctx, palette, view, screen, {
      index: view.stageFrom,
      stageTime: FINISHED_STAGE_SECONDS,
    });
  withAlpha(ctx, view.stageBlend, () =>
    drawScreenContent(ctx, palette, view, screen, {
      index: view.stageTo,
      stageTime: view.stageTime,
    })
  );
  ctx.fillStyle = palette.sky;
  withAlpha(ctx, SCREEN_WASH * light, () =>
    ctx.fillRect(screen.x, screen.y, screen.width, screen.height)
  );
  ctx.restore();
}

function drawBeam(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  screen: HallScreen,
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
}

function paintStrip(layer: Ctx, palette: PopcornPalette, light: number, height: number) {
  layer.fillStyle = palette.strip;
  layer.fillRect(0, 0, FRAME_PITCH, height);
  layer.fillStyle = palette.stripEdge;
  layer.fillRect(0, 0, FRAME_PITCH, 1);
  layer.fillStyle = palette.hole;
  for (let x = 0; x < FRAME_PITCH; x += HOLE_PITCH) {
    roundRect(layer, x + 7, 5, 10, 6, 2);
    roundRect(layer, x + 7, height - 11, 10, 6, 2);
  }
  layer.fillStyle = palette.frame;
  layer.fillRect(0, 14, 1, height - 28);
  darken(layer, palette, light, FRAME_PITCH, height);
}

type Painting = {
  ctx: Ctx;
  palette: PopcornPalette;
  view: PopcornRoomView;
  layers: PopcornLayers;
  tints: PopcornTints;
};

function tintOf(painting: Painting, stage: StageMoment): { key: string; tint: PopcornTint | null } {
  const { palette, view, tints } = painting;
  const moment = hallTintMoment({
    stage: stage.index,
    stageTime: stage.stageTime,
    genre: view.genre,
  });
  if (!moment) return { key: 'none', tint: null };
  const screen = screenOf(view);
  const local = { x: 0, y: 0, width: screen.width, height: screen.height };
  const key = `${moment.key}:${Math.round(screen.width)}x${Math.round(screen.height)}`;
  const samples = moment.samples.map(
    (sample) => (probe: Ctx) =>
      drawScreenContent(probe, palette, { ...view, time: sample.time }, local, {
        index: stage.index,
        stageTime: sample.stageTime,
      })
  );
  return { key, tint: tints.measure(key, screen.width, screen.height, samples) };
}

function drawBackdrop(painting: Painting, stage: StageMoment) {
  const { ctx, palette, view, layers } = painting;
  const room = hallRoomOf(stage.index);
  const light = stageLight(stage.index);
  const { key, tint } = tintOf(painting, stage);
  layers.draw(
    ctx,
    {
      key: `hall:${room}:${view.width}x${view.height}:${view.groundY}:${light}:${key}`,
      width: view.width,
      height: view.height,
      paint: (layer) => paintHallBackdrop(layer, palette.hall, view, { room, light, tint }),
    },
    0,
    0
  );
}

function drawCrowd(painting: Painting, stage: number, offset: { x: number; y: number }) {
  const { ctx, palette, view, layers } = painting;
  const room = hallRoomOf(stage);
  const light = stageLight(stage);
  const { fill, cheer } = hallCrowd(stage);
  const box = hallCrowdBox(view);
  layers.draw(
    ctx,
    {
      key: `crowd:${room}:${view.width}x${view.groundY}:${fill}:${cheer}:${light}`,
      width: view.width,
      height: box.height,
      paint: (layer) => paintHallCrowd(layer, palette.hall, view, { room, fill, cheer, light }),
    },
    offset.x,
    box.top + offset.y
  );
}

function drawAudience(painting: Painting) {
  const { ctx, view } = painting;
  if (!blending(view)) {
    const cheering = hallCrowd(view.stageTo).cheer;
    const sway = cheering ? Math.sin(view.time * CHEER_SWAY) : 0;
    drawCrowd(painting, view.stageTo, { x: sway, y: -hallStartle(view) });
    return;
  }
  const growing = hallCrowd(view.stageTo).fill >= hallCrowd(view.stageFrom).fill;
  const [base, arriving] = growing
    ? [view.stageFrom, view.stageTo]
    : [view.stageTo, view.stageFrom];
  const weight = growing ? view.stageBlend : 1 - view.stageBlend;
  drawCrowd(painting, base, { x: 0, y: 0 });
  withAlpha(ctx, weight, () => drawCrowd(painting, arriving, { x: 0, y: 0 }));
}

function drawStrip(painting: Painting, light: number) {
  const { ctx, palette, view, layers } = painting;
  const height = view.height - view.groundY;
  const strip = {
    key: `strip:${height}:${light}`,
    width: FRAME_PITCH,
    height,
    paint: (layer: Ctx) => paintStrip(layer, palette, light, height),
  };
  for (let x = -Math.round(view.scroll % FRAME_PITCH); x < view.width; x += FRAME_PITCH)
    layers.draw(ctx, strip, x, view.groundY);
}

function drawRoomFade(painting: Painting) {
  const { ctx, palette, view } = painting;
  const fade = hallRoomFade(view);
  if (fade <= 0) return;
  ctx.fillStyle = palette.hall.night;
  withAlpha(ctx, fade, () => ctx.fillRect(0, 0, view.width, view.groundY));
}

export function drawPopcornRoom(
  ctx: Ctx,
  palette: PopcornPalette,
  view: PopcornRoomView,
  { layers, tints }: { layers: PopcornLayers; tints: PopcornTints }
) {
  const painting: Painting = { ctx, palette, view, layers, tints };
  const settled = { index: view.stageTo, stageTime: view.stageTime };
  const changing = blending(view);
  if (changing) {
    drawBackdrop(painting, { index: view.stageFrom, stageTime: FINISHED_STAGE_SECONDS });
    withAlpha(ctx, view.stageBlend, () => drawBackdrop(painting, settled));
  } else drawBackdrop(painting, settled);
  const light = blendedLight(view);
  const room = hallRoomOf(view.stageTo);
  const screen = screenOf(view);
  drawScreen(ctx, palette, view, screen, light);
  drawHallCurtains(ctx, palette.hall, screen, {
    room,
    opening: hallCurtainOpening(view),
    darkness: hallDarkness(room, light),
  });
  const usher = hallUsherProgress(view);
  if (usher !== null)
    drawHallUsher(ctx, palette.hall, view, { room, progress: usher, time: view.stageTime });
  drawAudience(painting);
  drawRoomFade(painting);
  if (changing) {
    drawStrip(painting, stageLight(view.stageFrom));
    withAlpha(ctx, view.stageBlend, () => drawStrip(painting, stageLight(view.stageTo)));
  } else drawStrip(painting, stageLight(view.stageTo));
  drawBeam(ctx, palette, view, screen, light);
}
