import {
  drawPopcornBucket,
  drawPopcornKernel,
  drawPopcornObstacle,
  drawPopcornParticle,
} from './drawPopcornActors';
import { drawPopcornRoom } from './drawPopcornRoom';
import { clamp01, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import {
  popcornOverlayShown,
  type PopcornEffects,
  type PopcornParticleColor,
} from './popcornEffects';
import type { PopcornLayers } from './popcornLayers';
import type { PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import {
  POPCORN_STAGES,
  POPCORN_TUNING,
  popcornKernelY,
  popcornMultiplier,
  type PopcornRunState,
  type PopcornStageId,
} from './popcornRun';

export type PopcornMode = 'free' | 'week';

export type PopcornLabels = {
  best: string;
  weekBest: string;
  start: string;
  replay: string;
  resume: string;
  pause: string;
  over: string;
  newBest: string;
  newWeekBest: string;
  streak: (multiplier: number) => string;
  passed: (name: string) => string;
  stages: Record<PopcornStageId, string>;
};

export type PopcornScene = {
  palette: PopcornPalette;
  skin: PopcornSkinPalette;
  fonts: { body: string; mono: string };
  labels: PopcornLabels;
  mode: PopcornMode;
  best: number;
  weekBest: number;
  newBest: boolean;
  newWeekBest: boolean;
  passed: string | null;
  effects: PopcornEffects;
  layers: PopcornLayers;
};

const MARGIN = 14;
const PASSED_NAME_MAX = 20;
const PANEL = { width: 440, margin: 12, padding: 12, top: 0.2, bottom: 0.66, radius: 14 } as const;
const RECORD_GAP = 74;
const STAGE_TITLE_SECONDS = 2.8;
const RESUME_STEP_SECONDS = 0.35;
const MILESTONE_FLASH_POINTS = 20;

export function popcornCounter(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(5, '0');
}

function particleColor(scene: PopcornScene, color: PopcornParticleColor): string {
  if (color === 'kernel') return scene.palette.kernel;
  if (color === 'dust') return scene.palette.landDust;
  return scene.skin.corn;
}

function drawStageTitle(ctx: Ctx, scene: PopcornScene) {
  const { effects, labels, palette, fonts } = scene;
  if (effects.stageShownAt === null) return;
  const since = effects.clock - effects.stageShownAt;
  if (since >= STAGE_TITLE_SECONDS) return;
  const stage = POPCORN_STAGES[effects.stageTo];
  if (!stage) return;
  withAlpha(ctx, Math.min(1, since / 0.25, (STAGE_TITLE_SECONDS - since) / 0.5), () => {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 13px ${fonts.body}`;
    ctx.fillStyle = palette.text;
    ctx.fillText(labels.stages[stage.id], MARGIN, 13);
  });
}

function milestoneFlash(state: PopcornRunState): boolean {
  const { milestone } = POPCORN_TUNING;
  return (
    state.phase === 'play' &&
    state.score >= milestone &&
    state.score % milestone < MILESTONE_FLASH_POINTS &&
    Math.floor(state.elapsed * 10) % 2 === 0
  );
}

function drawCounters(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const right = state.width - MARGIN;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `600 14px ${fonts.mono}`;
  const week = scene.mode === 'week';
  const record = week ? scene.weekBest : scene.best;
  if (record > 0) {
    ctx.fillStyle = palette.textDim;
    ctx.fillText(
      `${week ? labels.weekBest : labels.best} ${popcornCounter(record)}`,
      right - RECORD_GAP,
      12
    );
  }
  if (!milestoneFlash(state)) {
    ctx.fillStyle = palette.text;
    ctx.fillText(popcornCounter(state.score), right, 12);
  }
  if (state.phase === 'play' && popcornMultiplier(state.streak) > 1) {
    ctx.font = `700 12px ${fonts.mono}`;
    ctx.fillStyle = palette.kernel;
    ctx.fillText(labels.streak(popcornMultiplier(state.streak)), right, 31);
  }
}

function drawPopups(ctx: Ctx, scene: PopcornScene) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 13px ${scene.fonts.mono}`;
  ctx.fillStyle = scene.palette.kernel;
  for (const popup of scene.effects.popups) {
    withAlpha(ctx, clamp01(popup.life / 0.3), () =>
      ctx.fillText(`+${popup.points}`, popup.x, popup.y)
    );
  }
}

function centredLine(ctx: Ctx, text: string, x: number, y: number, font: string, color: string) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawOverResult(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const centre = state.width / 2;
  const top = state.height * 0.32;
  centredLine(ctx, labels.over, centre, top, `800 22px ${fonts.body}`, palette.text);
  let headline = popcornCounter(state.score);
  if (scene.newBest) headline = `${labels.newBest} ${headline}`;
  else if (scene.newWeekBest) headline = `${labels.newWeekBest} ${headline}`;
  const good = scene.newBest || scene.newWeekBest;
  centredLine(
    ctx,
    headline,
    centre,
    top + 26,
    `600 15px ${fonts.mono}`,
    good ? palette.highlight : palette.textDim
  );
  let next = top + 50;
  if (scene.passed) {
    centredLine(
      ctx,
      fittedPassedLine(ctx, scene, state.width - PANEL.margin * 2 - PANEL.padding * 2),
      centre,
      next,
      `700 13px ${fonts.body}`,
      palette.highlight
    );
    next += 22;
  }
  centredLine(ctx, labels.replay, centre, next, `600 13px ${fonts.body}`, palette.textDim);
}

function fittedPassedLine(ctx: Ctx, scene: PopcornScene, maxWidth: number): string {
  const { labels, fonts } = scene;
  const characters = Array.from(scene.passed ?? '');
  const lineFor = (count: number) =>
    count >= characters.length
      ? labels.passed(characters.join(''))
      : labels.passed(`${characters.slice(0, count).join('').trimEnd()}…`);
  ctx.font = `700 13px ${fonts.body}`;
  let count = characters.length > PASSED_NAME_MAX ? PASSED_NAME_MAX - 1 : characters.length;
  while (count > 1 && ctx.measureText(lineFor(count)).width > maxWidth) count -= 1;
  return lineFor(count);
}

function drawTextPanel(ctx: Ctx, state: PopcornRunState) {
  const width = Math.min(state.width - PANEL.margin * 2, PANEL.width);
  const top = state.height * PANEL.top;
  roundRect(
    ctx,
    (state.width - width) / 2,
    top,
    width,
    state.height * PANEL.bottom - top,
    PANEL.radius
  );
}

function drawOverlay(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  if (!popcornOverlayShown(state, scene.effects)) return;
  const { palette, fonts, labels } = scene;
  const centre = state.width / 2;
  ctx.fillStyle = palette.scrim;
  ctx.fillRect(0, 0, state.width, state.height);
  if (state.phase === 'over' || state.phase === 'pause') drawTextPanel(ctx, state);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  switch (state.phase) {
    case 'ready':
      centredLine(
        ctx,
        labels.start,
        centre,
        state.height * 0.42,
        `700 18px ${fonts.body}`,
        palette.text
      );
      return;
    case 'pause':
      centredLine(
        ctx,
        labels.pause,
        centre,
        state.height * 0.4,
        `800 22px ${fonts.body}`,
        palette.text
      );
      centredLine(
        ctx,
        labels.resume,
        centre,
        state.height * 0.4 + 26,
        `600 13px ${fonts.body}`,
        palette.textDim
      );
      return;
    case 'resume':
      centredLine(
        ctx,
        String(Math.max(1, Math.ceil(state.resumeLeft / RESUME_STEP_SECONDS))),
        centre,
        state.height * 0.46,
        `800 40px ${fonts.mono}`,
        palette.text
      );
      return;
    default:
      drawOverResult(ctx, state, scene);
  }
}

export function drawPopcornRun(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { effects, palette, skin, layers } = scene;
  const time = effects.idle + state.elapsed;
  ctx.save();
  ctx.translate(effects.shakeX, effects.shakeY);
  drawPopcornRoom(
    ctx,
    palette,
    {
      width: state.width,
      height: state.height,
      groundY: state.groundY,
      scroll: state.distance + effects.drift,
      time,
      stageFrom: effects.stageFrom,
      stageTo: effects.stageTo,
      stageBlend: effects.stageBlend,
    },
    layers
  );
  for (const kernel of state.kernels)
    drawPopcornKernel(ctx, palette, kernel, popcornKernelY(state, kernel), layers);
  for (const obstacle of state.obstacles)
    drawPopcornObstacle(ctx, palette, obstacle, state.groundY, time, layers);
  drawPopcornBucket(
    ctx,
    palette,
    skin,
    { ...state, squash: effects.squash, deathTime: effects.deathTime },
    time
  );
  for (const particle of effects.particles)
    drawPopcornParticle(ctx, particleColor(scene, particle.color), particle);
  ctx.restore();
  drawStageTitle(ctx, scene);
  drawCounters(ctx, state, scene);
  drawPopups(ctx, scene);
  drawOverlay(ctx, state, scene);
}
