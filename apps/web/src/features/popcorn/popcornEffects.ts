import {
  POPCORN_PLAYER,
  type PopcornBonusKind,
  type PopcornEvent,
  type PopcornRunState,
} from './popcornRun';

export type PopcornParticleColor = 'corn' | 'kernel' | 'dust';

export type PopcornParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  max: number;
  color: PopcornParticleColor;
};

export type PopcornPopup = { x: number; y: number; points: number; life: number };

export type PopcornEffects = {
  particles: PopcornParticle[];
  popups: PopcornPopup[];
  squash: number;
  shake: number;
  shakeX: number;
  shakeY: number;
  deathTime: number;
  stageFrom: number;
  stageTo: number;
  stageBlend: number;
  stageShownAt: number | null;
  clock: number;
  idle: number;
  drift: number;
  banner: { kind: PopcornBonusKind; life: number } | null;
  flash: number;
};

type Random = () => number;

type Burst = {
  count: number;
  x: number;
  y: number;
  spread: number;
  up: number;
  color: PopcornParticleColor;
  radius: number;
  life: number;
};

export const POPCORN_EFFECTS = {
  particleGravity: 900,
  popupRise: 40,
  popupLife: 0.8,
  squashDecay: 12,
  shakeSeconds: 0.28,
  shakeAmplitude: 18,
  stageBlendSeconds: 1.5,
  readyDrift: 30,
  overlayDelay: 0.45,
  bonusFlash: 0.35,
  shieldFlash: 0.25,
} as const;

export const POPCORN_BANNER_SECONDS = 1.6;

export function createPopcornEffects(stage = 0): PopcornEffects {
  return {
    particles: [],
    popups: [],
    squash: 0,
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    deathTime: 0,
    stageFrom: stage,
    stageTo: stage,
    stageBlend: 1,
    stageShownAt: null,
    clock: 0,
    idle: 0,
    drift: 0,
    banner: null,
    flash: 0,
  };
}

export function resetPopcornEffects(effects: PopcornEffects) {
  Object.assign(effects, createPopcornEffects(), {
    clock: effects.clock,
    idle: effects.idle,
    drift: effects.drift,
  });
}

function burst(effects: PopcornEffects, state: PopcornRunState, random: Random, shape: Burst) {
  for (let index = 0; index < shape.count; index++) {
    effects.particles.push({
      x: shape.x,
      y: shape.y,
      vx: (random() - 0.5) * shape.spread - state.speed * 0.15,
      vy: -shape.up * (0.6 + random() * 0.6),
      radius: shape.radius * (0.7 + random() * 0.5),
      life: shape.life,
      max: shape.life,
      color: shape.color,
    });
  }
}

function playerCentre() {
  return POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2;
}

export function applyPopcornEvent(
  effects: PopcornEffects,
  event: PopcornEvent,
  state: PopcornRunState,
  random: Random,
  reducedMotion: boolean
) {
  const feet = state.groundY + state.y;
  switch (event.type) {
    case 'jump':
      effects.squash = 1;
      burst(effects, state, random, {
        count: 3,
        x: playerCentre(),
        y: feet - POPCORN_PLAYER.height + 6,
        spread: 160,
        up: 260,
        color: 'corn',
        radius: 2.6,
        life: 0.6,
      });
      return;
    case 'land':
      effects.squash = -0.9;
      burst(effects, state, random, {
        count: 4,
        x: playerCentre(),
        y: state.groundY - 1,
        spread: 120,
        up: 70,
        color: 'dust',
        radius: 1.6,
        life: 0.3,
      });
      return;
    case 'pickup':
      effects.popups.push({
        x: event.x,
        y: event.y - 14,
        points: event.points,
        life: POPCORN_EFFECTS.popupLife,
      });
      burst(effects, state, random, {
        count: 6,
        x: event.x,
        y: event.y,
        spread: 180,
        up: 160,
        color: 'kernel',
        radius: 1.8,
        life: 0.45,
      });
      return;
    case 'stage':
      effects.stageFrom = effects.stageTo;
      effects.stageTo = event.stage;
      effects.stageBlend = 0;
      effects.stageShownAt = effects.clock;
      return;
    case 'bonus':
      effects.banner = { kind: event.kind, life: POPCORN_BANNER_SECONDS };
      effects.flash = reducedMotion ? 0 : POPCORN_EFFECTS.bonusFlash;
      burst(effects, state, random, {
        count: 14,
        x: event.x,
        y: event.y,
        spread: 260,
        up: 220,
        color: 'kernel',
        radius: 2.2,
        life: 0.6,
      });
      return;
    case 'shieldUsed':
      effects.shake = reducedMotion ? 0 : POPCORN_EFFECTS.shakeSeconds * 0.6;
      effects.flash = reducedMotion ? 0 : POPCORN_EFFECTS.shieldFlash;
      burst(effects, state, random, {
        count: 16,
        x: event.x,
        y: event.y,
        spread: 340,
        up: 260,
        color: 'kernel',
        radius: 2.4,
        life: 0.7,
      });
      return;
    case 'over':
      effects.deathTime = 0;
      effects.shake = reducedMotion ? 0 : POPCORN_EFFECTS.shakeSeconds;
      burst(effects, state, random, {
        count: 10,
        x: POPCORN_PLAYER.x + POPCORN_PLAYER.width,
        y: feet - POPCORN_PLAYER.height + 8,
        spread: 320,
        up: 240,
        color: 'corn',
        radius: 2.8,
        life: 0.9,
      });
      return;
    default:
      return;
  }
}

export function stepPopcornEffects(
  effects: PopcornEffects,
  state: PopcornRunState,
  seconds: number,
  random: Random
) {
  effects.clock += seconds;
  if (state.phase !== 'play') effects.idle += seconds;
  if (state.phase === 'ready') effects.drift += seconds * POPCORN_EFFECTS.readyDrift;
  if (state.phase === 'over') effects.deathTime += seconds;
  effects.squash *= Math.exp(-seconds * POPCORN_EFFECTS.squashDecay);
  effects.flash = Math.max(0, effects.flash - seconds);
  if (effects.banner) {
    effects.banner.life -= seconds;
    if (effects.banner.life <= 0) effects.banner = null;
  }
  effects.shake = Math.max(0, effects.shake - seconds);
  const amplitude = effects.shake * POPCORN_EFFECTS.shakeAmplitude;
  effects.shakeX = amplitude ? (random() - 0.5) * amplitude : 0;
  effects.shakeY = amplitude ? (random() - 0.5) * amplitude : 0;
  effects.stageBlend = Math.min(
    1,
    effects.stageBlend + seconds / POPCORN_EFFECTS.stageBlendSeconds
  );
  for (const particle of effects.particles) {
    particle.vy += POPCORN_EFFECTS.particleGravity * seconds;
    particle.x += particle.vx * seconds;
    particle.y += particle.vy * seconds;
    particle.life -= seconds;
  }
  effects.particles = effects.particles.filter((particle) => particle.life > 0);
  for (const popup of effects.popups) {
    popup.y -= POPCORN_EFFECTS.popupRise * seconds;
    popup.life -= seconds;
  }
  effects.popups = effects.popups.filter((popup) => popup.life > 0);
}

export function popcornOverlayShown(state: PopcornRunState, effects: PopcornEffects): boolean {
  if (state.phase === 'play') return false;
  return state.phase !== 'over' || effects.deathTime >= POPCORN_EFFECTS.overlayDelay;
}
