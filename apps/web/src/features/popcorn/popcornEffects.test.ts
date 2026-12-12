import { describe, expect, it } from 'vitest';
import {
  applyPopcornEvent,
  createPopcornEffects,
  POPCORN_BANNER_SECONDS,
  POPCORN_EFFECTS,
  popcornOverlayShown,
  resetPopcornEffects,
  stepPopcornEffects,
} from './popcornEffects';
import { createPopcornRun } from './popcornRun';

function state(phase: 'ready' | 'play' | 'over' = 'play') {
  const run = createPopcornRun({ width: 600, height: 230, createRandom: () => () => 0.5 });
  run.state.phase = phase;
  return run.state;
}

const half = () => 0.5;

describe('popcorn effects', () => {
  it('squashes the bucket and throws kernels on a jump', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(effects, { type: 'jump' }, state(), half, false);
    expect(effects.squash).toBe(1);
    expect(effects.particles).toHaveLength(3);
  });

  it('shows the points of a caught kernel, then lets them fade', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(effects, { type: 'pickup', x: 120, y: 80, points: 50 }, state(), half, false);
    expect(effects.popups).toEqual([
      { x: 120, y: 66, points: 50, life: POPCORN_EFFECTS.popupLife },
    ]);
    stepPopcornEffects(effects, state(), 1, half);
    expect(effects.popups).toHaveLength(0);
    expect(effects.particles).toHaveLength(0);
  });

  it('cross-fades the screen to the new part of the show', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(effects, { type: 'stage', stage: 1 }, state(), half, false);
    expect([effects.stageFrom, effects.stageTo, effects.stageBlend]).toEqual([0, 1, 0]);
    stepPopcornEffects(effects, state(), POPCORN_EFFECTS.stageBlendSeconds, half);
    expect(effects.stageBlend).toBe(1);
  });

  it('names the bonus that was caught, flashes the room, then lets the banner go', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(
      effects,
      { type: 'bonus', kind: 'magnet', x: 90, y: 80 },
      state(),
      half,
      false
    );
    expect(effects.banner).toEqual({ kind: 'magnet', life: POPCORN_BANNER_SECONDS });
    expect(effects.flash).toBeGreaterThan(0);
    expect(effects.particles.length).toBeGreaterThan(0);
    stepPopcornEffects(effects, state(), POPCORN_BANNER_SECONDS, half);
    expect(effects.banner).toBeNull();
    expect(effects.flash).toBe(0);
  });

  it('keeps the room still when the VIP ticket takes a hit for a player who reduces motion', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(effects, { type: 'shieldUsed', x: 90, y: 80 }, state(), half, true);
    expect(effects.shake).toBe(0);
    expect(effects.flash).toBe(0);
    applyPopcornEvent(effects, { type: 'shieldUsed', x: 90, y: 80 }, state(), half, false);
    expect(effects.shake).toBeGreaterThan(0);
  });

  it('shakes the room at the crash unless motion is reduced', () => {
    const shaken = createPopcornEffects();
    applyPopcornEvent(shaken, { type: 'over' }, state('over'), () => 0.9, false);
    stepPopcornEffects(shaken, state('over'), 0.01, () => 0.9);
    expect(shaken.shakeX).not.toBe(0);
    const still = createPopcornEffects();
    applyPopcornEvent(still, { type: 'over' }, state('over'), () => 0.9, true);
    stepPopcornEffects(still, state('over'), 0.01, () => 0.9);
    expect(still.shakeX).toBe(0);
  });

  it('moves the floor while waiting, and freezes it once the run is over', () => {
    const effects = createPopcornEffects();
    stepPopcornEffects(effects, state('ready'), 1, half);
    expect(effects.drift).toBe(POPCORN_EFFECTS.readyDrift);
    stepPopcornEffects(effects, state('over'), 1, half);
    expect(effects.drift).toBe(POPCORN_EFFECTS.readyDrift);
  });

  it('covers the room only once the bucket has fallen', () => {
    const effects = createPopcornEffects();
    expect(popcornOverlayShown(state('over'), effects)).toBe(false);
    stepPopcornEffects(effects, state('over'), POPCORN_EFFECTS.overlayDelay, half);
    expect(popcornOverlayShown(state('over'), effects)).toBe(true);
    expect(popcornOverlayShown(state('play'), effects)).toBe(false);
  });

  it('starts a new run from a clean room but keeps the clock', () => {
    const effects = createPopcornEffects();
    applyPopcornEvent(effects, { type: 'stage', stage: 3 }, state(), half, false);
    stepPopcornEffects(effects, state(), 2, half);
    resetPopcornEffects(effects);
    expect(effects.stageTo).toBe(0);
    expect(effects.clock).toBe(2);
  });
});
