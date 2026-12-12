import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPopcornMusic,
  POPCORN_MUSIC_LEVEL,
  POPCORN_MUSIC_TICK_MS,
  popcornDrumsAt,
  popcornMusicTempo,
  popcornNoteMidi,
} from './popcornMusic';

function fakeAudio() {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = () => ({
    connect: vi.fn((next: unknown) => next),
    start: vi.fn(),
    stop: vi.fn(),
    type: 'sine',
    buffer: null,
    frequency: param(),
    detune: param(),
    gain: param(),
  });
  const gains: ReturnType<typeof node>[] = [];
  const oscillators: ReturnType<typeof node>[] = [];
  const audio = {
    currentTime: 0,
    sampleRate: 100,
    destination: {},
    createGain: vi.fn(() => {
      const gain = node();
      gains.push(gain);
      return gain;
    }),
    createOscillator: vi.fn(() => {
      const oscillator = node();
      oscillators.push(oscillator);
      return oscillator;
    }),
    createBiquadFilter: vi.fn(node),
    createBufferSource: vi.fn(node),
    createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(100) })),
  };
  return { audio: audio as unknown as AudioContext, gains, oscillators };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('popcorn music', () => {
  it('reads note names as midi numbers', () => {
    expect(popcornNoteMidi('A4')).toBe(69);
    expect(popcornNoteMidi('C#5')).toBe(73);
    expect(popcornNoteMidi('nope')).toBe(60);
  });

  it('speeds up with the bucket and slows down for the credits', () => {
    expect(popcornMusicTempo(1, 300)).toBe(138);
    expect(popcornMusicTempo(2, 1050)).toBeCloseTo(138 * 1.22);
    expect(popcornMusicTempo(2, 1300)).toBeCloseTo(138 * 1.22);
    expect(popcornMusicTempo(4, 1300)).toBeCloseTo(138 * 0.9);
  });

  it('adds drums as the screening goes on', () => {
    expect(popcornDrumsAt(0, 0)).toEqual([]);
    expect(popcornDrumsAt(4, 1)).toEqual([]);
    expect(popcornDrumsAt(4, 2)).toEqual(['snare']);
    expect(popcornDrumsAt(10, 3)).toEqual(['kick', 'hat']);
  });

  it('stays far under the sound effects', () => {
    expect(POPCORN_MUSIC_LEVEL).toBeLessThanOrEqual(0.08);
  });

  it('fades in quietly while playing, then fades out and stops scheduling', () => {
    const { audio, gains, oscillators } = fakeAudio();
    const music = createPopcornMusic(() => audio);
    music.update(true, 1, 300);
    const bus = gains[0];
    expect(bus?.gain.linearRampToValueAtTime).toHaveBeenCalledWith(POPCORN_MUSIC_LEVEL, 0.25);
    expect(oscillators.length).toBeGreaterThan(0);
    music.update(false, 1, 300);
    expect(bus?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 0.5);
    const scheduled = oscillators.length;
    (audio as unknown as { currentTime: number }).currentTime = 2;
    vi.advanceTimersByTime(POPCORN_MUSIC_TICK_MS * 4);
    expect(oscillators).toHaveLength(scheduled);
  });

  it('keeps scheduling notes ahead while the game runs', () => {
    const { audio, oscillators } = fakeAudio();
    const music = createPopcornMusic(() => audio);
    music.update(true, 2, 600);
    const first = oscillators.length;
    (audio as unknown as { currentTime: number }).currentTime = 1;
    vi.advanceTimersByTime(POPCORN_MUSIC_TICK_MS);
    expect(oscillators.length).toBeGreaterThan(first);
    music.stop();
  });

  it('waits for the audio to exist', () => {
    const music = createPopcornMusic(() => null);
    expect(() => music.update(true, 1, 300)).not.toThrow();
    music.stop();
  });
});
