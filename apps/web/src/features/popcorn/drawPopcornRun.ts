import { CLAP } from '@/shared/brand/brandArt';
import { readCssToken } from '@/shared/utils/cssToken';
import { POPCORN_PLAYER, type PopcornObstacle, type PopcornRunState } from './popcornRun';

export const POPCORN_PALETTE_TOKENS = {
  skyTop: '--color-popcorn-sky-top',
  sky: '--color-popcorn-sky',
  wall: '--color-popcorn-wall',
  beam: '--color-popcorn-beam',
  beamFade: '--color-popcorn-beam-fade',
  dust: '--color-popcorn-dust',
  seat: '--color-popcorn-seat',
  seatEdge: '--color-popcorn-seat-edge',
  strip: '--color-popcorn-strip',
  stripEdge: '--color-popcorn-strip-edge',
  hole: '--color-popcorn-hole',
  shadow: '--color-popcorn-shadow',
  shade: '--color-popcorn-shade',
  stripe: '--color-popcorn-stripe',
  stripeAlt: '--color-popcorn-stripe-alt',
  rim: '--color-popcorn-rim',
  corn: '--color-popcorn-corn',
  cornLight: '--color-popcorn-corn-light',
  cornShade: '--color-popcorn-corn-shade',
  eye: '--color-popcorn-eye',
  eyeWhite: '--color-popcorn-eye-white',
  clap: '--color-popcorn-clap',
  clapInk: '--color-popcorn-clap-ink',
  cup: '--color-popcorn-cup',
  cupLight: '--color-popcorn-cup-light',
  lid: '--color-popcorn-lid',
  reel: '--color-popcorn-reel',
  reelHole: '--color-popcorn-reel-hole',
  ticket: '--color-popcorn-ticket',
  ticketInk: '--color-popcorn-ticket-ink',
  text: '--color-popcorn-text',
  textDim: '--color-popcorn-text-dim',
  highlight: '--color-popcorn-highlight',
  scrim: '--color-popcorn-scrim',
} as const;

export type PopcornPalette = Record<keyof typeof POPCORN_PALETTE_TOKENS, string>;

export type PopcornLabels = {
  best: string;
  start: string;
  over: string;
  newBest: string;
  replay: string;
};

export type PopcornScene = {
  palette: PopcornPalette;
  fonts: { body: string; mono: string };
  idle: number;
  best: number;
  newBest: boolean;
  labels: PopcornLabels;
};

type Ctx = CanvasRenderingContext2D;

const FULL_TURN = Math.PI * 2;
const COUNTER_MARGIN = 14;
const COUNTER_GAP = 74;
const MILESTONE = 500;
const CROWN: ReadonlyArray<readonly [number, number, number]> = [
  [5, 13, 6],
  [11, 9, 7],
  [18, 8, 7],
  [25, 11, 6],
  [29, 15, 5],
  [3, 16, 5],
  [15, 13, 6],
];

let clapPaths: { play: Path2D; stripes: Path2D } | null = null;

function brandPaths() {
  clapPaths ??= { play: new Path2D(CLAP.play), stripes: new Path2D(CLAP.stripes) };
  return clapPaths;
}

export function readPopcornPalette(element: Element): PopcornPalette {
  const entries = Object.entries(POPCORN_PALETTE_TOKENS).map(([key, token]) => [
    key,
    readCssToken(token, element),
  ]);
  return Object.fromEntries(entries) as PopcornPalette;
}

function roundRect(ctx: Ctx, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, radius);
  else ctx.rect(x, y, width, height);
  ctx.fill();
}

function dot(ctx: Ctx, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, FULL_TURN);
  ctx.fill();
}

function groundShadow(ctx: Ctx, color: string, x: number, y: number, radius: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, 2.5, 0, 0, FULL_TURN);
  ctx.fill();
}

function drawRoom(ctx: Ctx, state: PopcornRunState, palette: PopcornPalette, scroll: number) {
  const { width, height, groundY } = state;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.sky);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const screenTop = 18;
  const screenHeight = groundY * 0.42;
  ctx.fillStyle = palette.wall;
  roundRect(ctx, width * 0.18, screenTop, width * 0.64, screenHeight, 6);
  const beam = ctx.createLinearGradient(width, 0, width * 0.5, groundY);
  beam.addColorStop(0, palette.beam);
  beam.addColorStop(1, palette.beamFade);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(width + 4, -4);
  ctx.lineTo(width * 0.18, screenTop);
  ctx.lineTo(width * 0.18, screenTop + screenHeight);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.dust;
  for (let index = 0; index < 14; index++) {
    const drift = (index * 97 + scroll * 0.05) % width;
    const y = ((index * 53) % screenHeight) + 22;
    ctx.fillRect(width - ((drift * 1.3) % width) * 0.6, y, 1.5, 1.5);
  }
}

function drawSeats(ctx: Ctx, state: PopcornRunState, palette: PopcornPalette, scroll: number) {
  const pitch = 46;
  const offset = (scroll * 0.35) % pitch;
  for (let x = -offset - pitch; x < state.width + pitch; x += pitch) {
    ctx.fillStyle = palette.seat;
    roundRect(ctx, x, state.groundY - 20, 40, 22, 8);
    ctx.fillStyle = palette.seatEdge;
    ctx.fillRect(x + 6, state.groundY - 17, 28, 2);
  }
}

function drawFilmStrip(ctx: Ctx, state: PopcornRunState, palette: PopcornPalette, scroll: number) {
  const { width, height, groundY } = state;
  ctx.fillStyle = palette.strip;
  ctx.fillRect(0, groundY, width, height - groundY);
  ctx.fillStyle = palette.stripEdge;
  ctx.fillRect(0, groundY, width, 1);
  for (let x = -(scroll % 120); x < width; x += 120)
    ctx.fillRect(x, groundY + 14, 1, height - groundY - 28);
  ctx.fillStyle = palette.hole;
  for (let x = -(scroll % 24); x < width; x += 24) {
    roundRect(ctx, x + 7, groundY + 5, 10, 6, 2);
    roundRect(ctx, x + 7, height - 11, 10, 6, 2);
  }
}

function drawClap(ctx: Ctx, obstacle: PopcornObstacle, top: number, palette: PopcornPalette) {
  const paths = brandPaths();
  const { body, bar } = CLAP;
  const scale = obstacle.width / body.width;
  ctx.save();
  ctx.translate(Math.round(obstacle.x), top - 2);
  ctx.scale(scale, scale);
  ctx.translate(-body.x, -bar.y + 2.5);
  ctx.fillStyle = palette.clap;
  roundRect(ctx, body.x, body.y, body.width, body.height, body.rx);
  ctx.fillStyle = palette.clapInk;
  ctx.fill(paths.play);
  ctx.save();
  ctx.translate(body.x, body.y - 1);
  ctx.rotate(-0.19);
  ctx.translate(-body.x, -(body.y - 1));
  ctx.fillStyle = palette.clap;
  roundRect(ctx, bar.x, bar.y, bar.width, bar.height, bar.rx);
  ctx.fillStyle = palette.clapInk;
  ctx.fill(paths.stripes);
  ctx.restore();
  ctx.restore();
}

function cupOutline(ctx: Ctx, x: number, right: number, top: number, base: number) {
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right - 4, base);
  ctx.lineTo(x + 4, base);
  ctx.closePath();
  ctx.fill();
}

function drawCup(
  ctx: Ctx,
  obstacle: PopcornObstacle,
  top: number,
  base: number,
  palette: PopcornPalette
) {
  const x = Math.round(obstacle.x);
  const { width } = obstacle;
  ctx.fillStyle = palette.cup;
  cupOutline(ctx, x, x + width, top + 7, base);
  ctx.fillStyle = palette.cupLight;
  ctx.fillRect(x + 2, top + 18, width - 4, 4);
  ctx.fillStyle = palette.shade;
  cupOutline(ctx, x + width * 0.62, x + width, top + 7, base);
  ctx.fillStyle = palette.lid;
  roundRect(ctx, x - 2, top + 3, width + 4, 5, 2);
  ctx.fillRect(x + width * 0.62, top - 8, 3, 12);
  ctx.fillRect(x + width * 0.62, top - 8, 7, 3);
}

function drawReels(ctx: Ctx, obstacle: PopcornObstacle, base: number, palette: PopcornPalette) {
  const centerX = Math.round(obstacle.x) + obstacle.width / 2;
  for (let level = 0; level < 2; level++) {
    const centerY = base - 14 - level * 27;
    ctx.fillStyle = palette.reel;
    dot(ctx, centerX, centerY, 14);
    ctx.fillStyle = palette.reelHole;
    for (let hole = 0; hole < 6; hole++) {
      const angle = (hole * FULL_TURN) / 6 + level;
      dot(ctx, centerX + Math.cos(angle) * 8, centerY + Math.sin(angle) * 8, 2.8);
    }
    dot(ctx, centerX, centerY, 2.4);
  }
}

function drawTicket(
  ctx: Ctx,
  obstacle: PopcornObstacle,
  top: number,
  palette: PopcornPalette,
  time: number
) {
  const { width, height } = obstacle;
  ctx.save();
  ctx.translate(Math.round(obstacle.x) + width / 2, top + height / 2);
  ctx.rotate(Math.sin(time * 9) * 0.18);
  ctx.fillStyle = palette.ticket;
  roundRect(ctx, -width / 2, -height / 2, width, height, 3);
  ctx.fillStyle = palette.sky;
  dot(ctx, -width / 2, 0, 3);
  dot(ctx, width / 2, 0, 3);
  ctx.fillStyle = palette.ticketInk;
  ctx.fillRect(-9, -3, 10, 2);
  ctx.fillRect(-9, 1, 7, 2);
  ctx.fillRect(6, -6, 1, 12);
  ctx.restore();
}

function drawObstacle(
  ctx: Ctx,
  obstacle: PopcornObstacle,
  state: PopcornRunState,
  palette: PopcornPalette,
  time: number
) {
  const base = state.groundY - obstacle.lift;
  const top = base - obstacle.height;
  if (obstacle.kind === 'ticket') {
    drawTicket(ctx, obstacle, top, palette, time);
    return;
  }
  groundShadow(
    ctx,
    palette.shadow,
    Math.round(obstacle.x) + obstacle.width / 2,
    state.groundY + 1,
    obstacle.width * 0.55
  );
  if (obstacle.kind === 'clap') drawClap(ctx, obstacle, top, palette);
  else if (obstacle.kind === 'cup') drawCup(ctx, obstacle, top, base, palette);
  else drawReels(ctx, obstacle, base, palette);
}

function drawCrown(ctx: Ctx, x: number, y: number, palette: PopcornPalette) {
  ctx.fillStyle = palette.cornShade;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy + 1, radius);
  ctx.fillStyle = palette.corn;
  for (const [dx, dy, radius] of CROWN) dot(ctx, x + dx, y + dy - 0.5, radius - 0.8);
  ctx.fillStyle = palette.cornLight;
  for (const [dx, dy] of CROWN.slice(0, 4)) dot(ctx, x + dx - 1.5, y + dy - 2.5, 1.6);
}

function drawBucketBody(ctx: Ctx, x: number, top: number, bottom: number, palette: PopcornPalette) {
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
  const stripeWidth = (width + 2) / 6;
  for (let index = 0; index < 6; index++) {
    ctx.fillStyle = index % 2 ? palette.stripeAlt : palette.stripe;
    ctx.fillRect(x - 1 + index * stripeWidth, top, stripeWidth, height);
  }
  ctx.fillStyle = palette.shade;
  ctx.fillRect(x + width * 0.68, top, width, height);
  ctx.restore();
  ctx.fillStyle = palette.rim;
  roundRect(ctx, x - 2, top - 1, width + 4, 4, 2);
}

function drawEyes(
  ctx: Ctx,
  x: number,
  eyeY: number,
  state: PopcornRunState,
  palette: PopcornPalette,
  time: number
) {
  const centers = [x + 11, x + 20];
  if (state.phase === 'over') {
    ctx.strokeStyle = palette.eye;
    ctx.lineWidth = 1.6;
    for (const center of centers) {
      ctx.beginPath();
      ctx.moveTo(center - 2.2, eyeY - 2.2);
      ctx.lineTo(center + 2.2, eyeY + 2.2);
      ctx.moveTo(center + 2.2, eyeY - 2.2);
      ctx.lineTo(center - 2.2, eyeY + 2.2);
      ctx.stroke();
    }
    return;
  }
  const blinking = time % 3.2 < 0.12;
  for (const center of centers) {
    ctx.fillStyle = palette.eyeWhite;
    ctx.beginPath();
    ctx.ellipse(center, eyeY, 3, blinking ? 0.6 : 3.4, 0, 0, FULL_TURN);
    ctx.fill();
    if (!blinking) {
      ctx.fillStyle = palette.eye;
      dot(ctx, center + 0.8, eyeY + 0.6, 1.7);
    }
  }
}

function drawBucket(ctx: Ctx, state: PopcornRunState, palette: PopcornPalette, time: number) {
  const { x, width, height } = POPCORN_PLAYER;
  const bob = state.phase === 'ready' ? Math.round(Math.sin(time * 4) * 1.5) : 0;
  const y = Math.round(state.groundY - height + state.y) + bob;
  const lift = -state.y;
  groundShadow(
    ctx,
    palette.shadow,
    x + width / 2,
    state.groundY + 1,
    width * 0.42 * Math.max(0.4, 1 - lift / 160)
  );
  drawCrown(ctx, x, y, palette);
  const top = y + 11;
  const bottom = y + height - 4;
  drawBucketBody(ctx, x, top, bottom, palette);
  drawEyes(ctx, x, top + 9, state, palette, time);
  const running = state.phase === 'play' && state.y === 0;
  const stride = running ? Math.sin(time * 26) * 2.5 : 0;
  ctx.fillStyle = palette.rim;
  roundRect(ctx, x + 7 + stride, bottom, 6, 4, 2);
  roundRect(ctx, x + width - 13 - stride, bottom, 6, 4, 2);
}

function padScore(score: number): string {
  return String(score).padStart(5, '0');
}

function drawCounter(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const right = state.width - COUNTER_MARGIN;
  const blinking =
    state.phase === 'play' &&
    state.score >= MILESTONE &&
    state.score % MILESTONE < 12 &&
    Math.floor(state.elapsed * 10) % 2 === 0;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `600 14px ${fonts.mono}`;
  if (scene.best > 0) {
    ctx.fillStyle = palette.textDim;
    ctx.fillText(`${labels.best} ${padScore(scene.best)}`, right - COUNTER_GAP, 12);
  }
  if (!blinking) {
    ctx.fillStyle = palette.text;
    ctx.fillText(padScore(state.score), right, 12);
  }
}

function drawMessage(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const { palette, fonts, labels } = scene;
  const { width, height } = state;
  ctx.fillStyle = palette.scrim;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = palette.text;
  if (state.phase === 'ready') {
    ctx.font = `700 18px ${fonts.body}`;
    ctx.fillText(labels.start, width / 2, height * 0.42);
    return;
  }
  const titleY = height * 0.36;
  ctx.font = `800 22px ${fonts.body}`;
  ctx.fillText(labels.over, width / 2, titleY);
  ctx.font = `600 15px ${fonts.mono}`;
  ctx.fillStyle = scene.newBest ? palette.highlight : palette.textDim;
  const result = scene.newBest
    ? `${labels.newBest} ${padScore(state.score)}`
    : padScore(state.score);
  ctx.fillText(result, width / 2, titleY + 26);
  ctx.font = `600 13px ${fonts.body}`;
  ctx.fillStyle = palette.textDim;
  ctx.fillText(labels.replay, width / 2, titleY + 50);
}

export function drawPopcornRun(ctx: Ctx, state: PopcornRunState, scene: PopcornScene) {
  const time = scene.idle + state.elapsed;
  const scroll = state.distance + scene.idle * 30;
  drawRoom(ctx, state, scene.palette, scroll);
  drawSeats(ctx, state, scene.palette, scroll);
  drawFilmStrip(ctx, state, scene.palette, scroll);
  for (const obstacle of state.obstacles) drawObstacle(ctx, obstacle, state, scene.palette, time);
  drawBucket(ctx, state, scene.palette, time);
  drawCounter(ctx, state, scene);
  if (state.phase !== 'play') drawMessage(ctx, state, scene);
}
