import {
  drawBonusIcon,
  drawPopcornBonus,
  drawPopcornBucket,
  drawPopcornKernel,
  drawPopcornObstacle,
  drawPopcornParticle,
  drawShieldHalo,
} from './drawPopcornActors';
import type { PopcornCrawl } from './drawGenres';
import { drawPopcornRoom } from './drawPopcornRoom';
import { clamp01, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import {
  POPCORN_BANNER_SECONDS,
  popcornOverlayShown,
  type PopcornEffects,
  type PopcornParticleColor,
} from './popcornEffects';
import type { PopcornLayers } from './popcornLayers';
import type { PopcornPalette, PopcornSkinPalette } from './popcornPalette';
import {
  POPCORN_BONUS_TUNING,
  POPCORN_STAGES,
  POPCORN_TUNING,
  popcornBonusY,
  popcornKernelY,
  popcornGenreOf,
  popcornMultiplier,
  popcornStageAt,
  type PopcornBonusKind,
  type PopcornGenre,
  type PopcornRunState,
  type PopcornStageId,
} from './popcornRun';
import type { PopcornTints } from './popcornTint';

export type PopcornLabels = {
  best: string;
  start: string;
  replay: string;
  resume: string;
  pause: string;
  over: string;
  newBest: string;
  behindBest: (points: string) => string;
  equalBest: string;
  streak: (multiplier: number) => string;
  passed: (name: string) => string;
  stages: Record<PopcornStageId, string>;
  feature: (genre: string) => string;
  genres: Record<PopcornGenre, string>;
  stats: { kernels: (count: number) => string; bestStreak: string; reached: string };
  bonuses: Record<PopcornBonusKind, string>;
  crawl: Omit<PopcornCrawl, 'font'>;
};

export type PopcornScene = {
  palette: PopcornPalette;
  skin: PopcornSkinPalette;
  fonts: { body: string; mono: string };
  labels: PopcornLabels;
  best: number;
  newBest: boolean;
  passed: string | null;
  effects: PopcornEffects;
  layers: PopcornLayers;
  rooms: PopcornLayers;
  tints: PopcornTints;
  view: PopcornView;
};

export type PopcornView = { width: number; height: number; scale: number };

const MARGIN = 14;
const PASSED_NAME_MAX = 20;
const PANEL = { width: 440, margin: 12, padding: 12, top: 0.2, bottom: 0.66, radius: 14 } as const;
const END_PANEL = { top: 10, height: 154 } as const;
const END_PANEL_SPACE = END_PANEL.top * 2 + END_PANEL.height;
const RECORD_GAP = 74;
const COUNTER_OUTLINE = 4;
const STAGE_TITLE_SECONDS = 2.8;
const RESUME_STEP_SECONDS = 0.35;
const MILESTONE_FLASH_POINTS = 20;
const SHIELD_WARNING_SECONDS = 2;
const POWER_ICONS = { y: 58, gap: 34, ring: 14, scale: 0.62 } as const;

export function popcornCounter(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(5, '0');
}

function particleColor(scene: PopcornScene, color: PopcornParticleColor): string {
  if (color === 'kernel') return scene.palette.kernel;
  if (color === 'dust') return scene.palette.landDust;
  return scene.skin.corn;
}

function stageTitle(labels: PopcornLabels, id: PopcornStageId, genre: PopcornGenre): string {
  return id === 'feature' ? labels.feature(labels.genres[genre]) : labels.stages[id];
}

function drawStageTitle(ctx: Ctx, scene: PopcornScene, genre: PopcornGenre) {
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
    ctx.fillText(stageTitle(labels, stage.id, genre), MARGIN, 13);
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

function outlinedText(ctx: Ctx, text: string, x: number, y: number, color: string) {
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawCounters(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const right = scene.view.width - MARGIN;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `600 14px ${fonts.mono}`;
  ctx.lineWidth = COUNTER_OUTLINE;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palette.sky;
  if (scene.best > 0)
    outlinedText(
      ctx,
      `${labels.best} ${popcornCounter(scene.best)}`,
      right - RECORD_GAP,
      12,
      palette.textDim
    );
  if (!milestoneFlash(state))
    outlinedText(ctx, popcornCounter(state.score), right, 12, palette.text);
  if (state.phase === 'play' && popcornMultiplier(state.streak) > 1) {
    ctx.font = `700 12px ${fonts.mono}`;
    outlinedText(ctx, labels.streak(popcornMultiplier(state.streak)), right, 31, palette.kernel);
  }
}

function drawPowerIcons(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  if (state.phase === 'over' || state.phase === 'ready') return;
  const powers = [
    { kind: 'vip', left: state.shieldLeft, total: POPCORN_BONUS_TUNING.shieldSeconds },
    { kind: 'magnet', left: state.magnetLeft, total: POPCORN_BONUS_TUNING.magnetSeconds },
  ] as const;
  let x = scene.view.width - MARGIN - 12;
  for (const power of powers) {
    if (power.left <= 0) continue;
    drawBonusIcon(ctx, scene.palette.paint, power.kind, x, POWER_ICONS.y, POWER_ICONS.scale);
    ctx.strokeStyle = scene.palette.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const start = -Math.PI / 2;
    ctx.arc(
      x,
      POWER_ICONS.y,
      POWER_ICONS.ring,
      start,
      start + (power.left / power.total) * Math.PI * 2
    );
    withAlpha(ctx, 0.7, () => ctx.stroke());
    x -= POWER_ICONS.gap;
  }
}

function drawBanner(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { banner } = scene.effects;
  if (!banner || state.phase === 'over') return;
  const text = scene.labels.bonuses[banner.kind];
  withAlpha(ctx, Math.min(1, banner.life / 0.35), () => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 15px ${scene.fonts.body}`;
    const y = scene.view.height * 0.62 - (POPCORN_BANNER_SECONDS - banner.life) * 8;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = scene.palette.sky;
    ctx.strokeText(text, scene.view.width / 2, y);
    ctx.fillStyle = scene.palette.paint.amber300;
    ctx.fillText(text, scene.view.width / 2, y);
  });
}

function drawPopups(ctx: Ctx, scene: PopcornScene) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 13px ${scene.fonts.mono}`;
  ctx.fillStyle = scene.palette.kernel;
  for (const popup of scene.effects.popups) {
    withAlpha(ctx, clamp01(popup.life / 0.3), () =>
      ctx.fillText(`+${popup.points}`, popup.x * scene.view.scale, popup.y * scene.view.scale)
    );
  }
}

function centredLine(ctx: Ctx, text: string, x: number, y: number, font: string, color: string) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function fittedPassedLine(ctx: Ctx, scene: PopcornScene, maxWidth: number): string {
  const { labels, fonts } = scene;
  const characters = Array.from(scene.passed ?? '');
  const lineFor = (count: number) =>
    count >= characters.length
      ? labels.passed(characters.join(''))
      : labels.passed(`${characters.slice(0, count).join('').trimEnd()}…`);
  ctx.font = `700 12px ${fonts.body}`;
  let count = characters.length > PASSED_NAME_MAX ? PASSED_NAME_MAX - 1 : characters.length;
  while (count > 1 && ctx.measureText(lineFor(count)).width > maxWidth) count -= 1;
  return lineFor(count);
}

function recordLine(
  ctx: Ctx,
  state: PopcornRunState,
  scene: PopcornScene,
  maxWidth: number
): { text: string; good: boolean } {
  const { labels } = scene;
  if (scene.passed) return { text: fittedPassedLine(ctx, scene, maxWidth), good: true };
  if (scene.newBest) return { text: labels.newBest, good: true };
  const behind = scene.best - state.score;
  if (behind > 0) return { text: labels.behindBest(String(behind)), good: false };
  return { text: labels.equalBest, good: false };
}

function drawOverStats(ctx: Ctx, state: PopcornRunState, scene: PopcornScene, panelWidth: number) {
  const { palette, fonts, labels } = scene;
  const centre = scene.view.width / 2;
  const reached = POPCORN_STAGES[popcornStageAt(state.score)]?.id ?? 'lobby';
  const stats = [
    { value: String(state.kernelsCaught), label: labels.stats.kernels(state.kernelsCaught) },
    { value: String(state.bestStreak), label: labels.stats.bestStreak },
    { value: labels.stages[reached], label: labels.stats.reached, text: true },
  ];
  const column = (panelWidth - PANEL.padding * 2) / stats.length;
  const startX = centre - (column * stats.length) / 2;
  const rowY = END_PANEL.top + 106;
  ctx.fillStyle = palette.textDim;
  withAlpha(ctx, 0.25, () =>
    ctx.fillRect(centre - panelWidth / 2 + 18, rowY - 22, panelWidth - 36, 1)
  );
  stats.forEach((stat, index) => {
    const x = startX + column * (index + 0.5);
    const font = 'text' in stat ? `700 12px ${fonts.body}` : `700 16px ${fonts.mono}`;
    centredLine(ctx, stat.value, x, rowY, font, palette.text);
    centredLine(ctx, stat.label, x, rowY + 16, `600 11px ${fonts.body}`, palette.textDim);
  });
}

function drawOverSummary(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const centre = scene.view.width / 2;
  const panelWidth = Math.min(scene.view.width - PANEL.margin * 2, PANEL.width);
  const top = END_PANEL.top;
  centredLine(ctx, labels.over, centre, top + 22, `800 14px ${fonts.body}`, palette.textDim);
  const record = recordLine(ctx, state, scene, panelWidth - PANEL.padding * 2);
  centredLine(
    ctx,
    popcornCounter(state.score),
    centre,
    top + 52,
    `800 28px ${fonts.mono}`,
    scene.newBest ? palette.highlight : palette.text
  );
  centredLine(
    ctx,
    record.text,
    centre,
    top + 70,
    `700 12px ${fonts.body}`,
    record.good ? palette.highlight : palette.textDim
  );
  drawOverStats(ctx, state, scene, panelWidth);
  centredLine(
    ctx,
    labels.replay,
    centre,
    top + END_PANEL.height - 12,
    `600 12px ${fonts.body}`,
    palette.textDim
  );
}

function drawTextPanel(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const width = Math.min(scene.view.width - PANEL.margin * 2, PANEL.width);
  const left = (scene.view.width - width) / 2;
  if (state.phase === 'over') {
    roundRect(ctx, left, END_PANEL.top, width, END_PANEL.height, PANEL.radius);
    return;
  }
  const top = scene.view.height * PANEL.top;
  roundRect(ctx, left, top, width, scene.view.height * PANEL.bottom - top, PANEL.radius);
}

function drawFittedSummary(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const fit = Math.min(1, scene.view.height / END_PANEL_SPACE);
  const centre = scene.view.width / 2;
  ctx.save();
  ctx.translate(centre, 0);
  ctx.scale(fit, fit);
  ctx.translate(-centre, 0);
  drawTextPanel(ctx, state, scene);
  drawOverSummary(ctx, state, scene);
  ctx.restore();
}

function drawOverlay(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  if (!popcornOverlayShown(state, scene.effects)) return;
  const { palette, fonts, labels } = scene;
  const centre = scene.view.width / 2;
  ctx.fillStyle = palette.scrim;
  ctx.fillRect(0, 0, scene.view.width, scene.view.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (state.phase === 'pause') drawTextPanel(ctx, state, scene);
  switch (state.phase) {
    case 'ready':
      centredLine(
        ctx,
        labels.start,
        centre,
        scene.view.height * 0.42,
        `700 18px ${fonts.body}`,
        palette.text
      );
      return;
    case 'pause':
      centredLine(
        ctx,
        labels.pause,
        centre,
        scene.view.height * 0.4,
        `800 22px ${fonts.body}`,
        palette.text
      );
      centredLine(
        ctx,
        labels.resume,
        centre,
        scene.view.height * 0.4 + 26,
        `600 13px ${fonts.body}`,
        palette.textDim
      );
      return;
    case 'resume':
      centredLine(
        ctx,
        String(Math.max(1, Math.ceil(state.resumeLeft / RESUME_STEP_SECONDS))),
        centre,
        scene.view.height * 0.46,
        `800 40px ${fonts.mono}`,
        palette.text
      );
      return;
    default:
      drawFittedSummary(ctx, state, scene);
  }
}

function drawBucketWithPowers(ctx: Ctx, state: PopcornRunState, scene: PopcornScene, time: number) {
  const { effects, palette, skin } = scene;
  const pose = { ...state, squash: effects.squash, deathTime: effects.deathTime };
  const warning =
    state.shieldLeft < SHIELD_WARNING_SECONDS && Math.floor(effects.clock * 8) % 2 === 0;
  if (state.shieldLeft > 0 && state.phase !== 'over' && !warning)
    drawShieldHalo(ctx, palette.paint, pose, time);
  const blinking = state.guardLeft > 0 && Math.floor(effects.clock * 14) % 2 === 0;
  withAlpha(ctx, blinking ? 0.35 : 1, () => drawPopcornBucket(ctx, palette, skin, pose, time));
}

export function drawPopcornRun(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { effects, palette, layers, labels, fonts } = scene;
  const time = effects.idle + state.elapsed;
  const genre = popcornGenreOf(state, effects.stageTo);
  ctx.save();
  ctx.translate(effects.shakeX, effects.shakeY);
  ctx.scale(scene.view.scale, scene.view.scale);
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
      stageTime: effects.stageShownAt === null ? time : effects.clock - effects.stageShownAt,
      genre,
      crawl: { ...labels.crawl, font: fonts.body },
      closing: state.phase === 'over' ? effects.deathTime : 0,
    },
    scene
  );
  for (const kernel of state.kernels)
    drawPopcornKernel(ctx, palette, kernel, popcornKernelY(state, kernel), layers);
  for (const bonus of state.bonuses)
    drawPopcornBonus(ctx, palette.paint, bonus.kind, bonus.x, popcornBonusY(state, bonus), time);
  for (const obstacle of state.obstacles)
    drawPopcornObstacle(ctx, palette, obstacle, state.groundY, time, layers);
  drawBucketWithPowers(ctx, state, scene, time);
  for (const particle of effects.particles)
    drawPopcornParticle(ctx, particleColor(scene, particle.color), particle);
  ctx.restore();
  if (effects.flash > 0) {
    ctx.fillStyle = palette.paint.orange100;
    withAlpha(ctx, effects.flash * 0.9, () =>
      ctx.fillRect(0, 0, scene.view.width, scene.view.height)
    );
  }
  drawStageTitle(ctx, scene, genre);
  if (state.phase !== 'over' || !popcornOverlayShown(state, effects))
    drawCounters(ctx, state, scene);
  drawPowerIcons(ctx, state, scene);
  drawBanner(ctx, state, scene);
  drawPopups(ctx, scene);
  drawOverlay(ctx, state, scene);
}
