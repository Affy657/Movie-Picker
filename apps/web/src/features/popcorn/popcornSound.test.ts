import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createPopcornSound,
  POPCORN_MUSIC_KEY,
  POPCORN_SOUND_KEY,
  readPopcornMusic,
  readPopcornSound,
  savePopcornMusic,
  savePopcornSound,
} from './popcornSound';

function fakeAudio() {
  const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  const node = () => ({
    connect: vi.fn((next) => next),
    start: vi.fn(),
    stop: vi.fn(),
    type: 'sine',
    frequency: param,
    gain: param,
  });
  const oscillators: ReturnType<typeof node>[] = [];
  const audio = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    createOscillator: vi.fn(() => {
      const oscillator = node();
      oscillators.push(oscillator);
      return oscillator;
    }),
    createGain: vi.fn(node),
  };
  return { audio: audio as unknown as AudioContext, raw: audio, oscillators };
}

afterEach(() => localStorage.clear());

describe('popcorn sound', () => {
  it('plays by default until it is turned off', () => {
    expect(readPopcornSound()).toBe(true);
    savePopcornSound(false);
    expect(localStorage.getItem(POPCORN_SOUND_KEY)).toBe('0');
    expect(readPopcornSound()).toBe(false);
    savePopcornSound(true);
    expect(readPopcornSound()).toBe(true);
  });

  it('opens the audio only on a press, and plays one tone per note', () => {
    const { audio, raw, oscillators } = fakeAudio();
    const create = vi.fn(() => audio);
    const sound = createPopcornSound({ enabled: true, musicEnabled: false }, create);
    sound.play({ type: 'jump' });
    expect(create).not.toHaveBeenCalled();
    sound.unlock();
    expect(raw.resume).toHaveBeenCalled();
    sound.play({ type: 'pickup', x: 0, y: 0, points: 25 });
    sound.play({ type: 'land' });
    expect(oscillators).toHaveLength(2);
    sound.close();
    expect(raw.close).toHaveBeenCalled();
  });

  it('plays nothing once turned off', () => {
    const { audio, oscillators } = fakeAudio();
    const sound = createPopcornSound({ enabled: true, musicEnabled: false }, () => audio);
    sound.unlock();
    sound.enabled = false;
    sound.play({ type: 'over' });
    expect(oscillators).toHaveLength(0);
  });

  it('keeps the music setting apart from the sound effects', () => {
    expect(readPopcornMusic()).toBe(true);
    savePopcornMusic(false);
    expect(localStorage.getItem(POPCORN_MUSIC_KEY)).toBe('0');
    expect(readPopcornMusic()).toBe(false);
    expect(readPopcornSound()).toBe(true);
  });

  it('opens the audio for the music even when the sound effects are off', () => {
    const { audio, oscillators } = fakeAudio();
    const sound = createPopcornSound({ enabled: false, musicEnabled: true }, () => audio);
    expect(sound.context()).toBeNull();
    sound.unlock();
    expect(sound.context()).toBe(audio);
    sound.play({ type: 'jump' });
    expect(oscillators).toHaveLength(0);
  });

  it('opens nothing when both the music and the sound effects are off', () => {
    const create = vi.fn(() => fakeAudio().audio);
    createPopcornSound({ enabled: false, musicEnabled: false }, create).unlock();
    expect(create).not.toHaveBeenCalled();
  });
});
