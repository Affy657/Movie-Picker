import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWheelSound, readWheelSound, saveWheelSound, WHEEL_SOUND_KEY } from './wheelSound';

function fakeAudio() {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const node = () => ({
    connect: vi.fn((next: unknown) => next),
    start: vi.fn(),
    stop: vi.fn(),
    type: '',
    buffer: null,
    frequency: param(),
    detune: param(),
    gain: param(),
    Q: param(),
  });
  const oscillators: ReturnType<typeof node>[] = [];
  const sources: ReturnType<typeof node>[] = [];
  const raw = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 1000,
    destination: {},
    resume: vi.fn(async () => undefined),
    createOscillator: vi.fn(() => {
      const oscillator = node();
      oscillators.push(oscillator);
      return oscillator;
    }),
    createBufferSource: vi.fn(() => {
      const source = node();
      sources.push(source);
      return source;
    }),
    createGain: vi.fn(node),
    createBiquadFilter: vi.fn(node),
    createConvolver: vi.fn(node),
    createDynamicsCompressor: vi.fn(node),
    createBuffer: vi.fn((channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
      numberOfChannels: channels,
    })),
  };
  return { audio: raw as unknown as AudioContext, raw, oscillators, sources };
}

afterEach(() => localStorage.clear());

describe('wheel sound', () => {
  it('plays by default until it is turned off', () => {
    expect(readWheelSound()).toBe(true);
    saveWheelSound(false);
    expect(localStorage.getItem(WHEEL_SOUND_KEY)).toBe('0');
    expect(readWheelSound()).toBe(false);
    saveWheelSound(true);
    expect(readWheelSound()).toBe(true);
  });

  it('opens the audio only on the launch press', () => {
    const { audio, raw, sources } = fakeAudio();
    const create = vi.fn(() => audio);
    const sound = createWheelSound(create);

    sound.tick(1);
    expect(create).not.toHaveBeenCalled();

    sound.unlock();
    expect(raw.resume).toHaveBeenCalled();
    sound.tick(1);
    expect(sources).toHaveLength(1);
  });

  it('keeps the clicks apart when the wheel turns fast', () => {
    const { audio, raw, sources } = fakeAudio();
    const sound = createWheelSound(() => audio);
    sound.unlock();

    sound.tick(1);
    sound.tick(1);
    raw.currentTime = 0.05;
    sound.tick(0.5);

    expect(sources).toHaveLength(2);
  });

  it('plays a short chord then a held one for the winner', () => {
    const { audio, oscillators } = fakeAudio();
    const sound = createWheelSound(() => audio);
    sound.unlock();

    sound.fanfare();

    const startTimes = new Set(
      oscillators.map((oscillator) => oscillator.start.mock.calls[0]?.[0])
    );
    expect(oscillators.length).toBeGreaterThan(0);
    expect(startTimes.size).toBe(2);
  });

  it('stays silent once turned off, and never opens the audio for it', () => {
    saveWheelSound(false);
    const { audio, oscillators, sources } = fakeAudio();
    const create = vi.fn(() => audio);
    const sound = createWheelSound(create);

    sound.unlock();
    sound.tick(1);
    sound.fanfare();

    expect(create).not.toHaveBeenCalled();
    expect(oscillators).toHaveLength(0);
    expect(sources).toHaveLength(0);
  });

  it('turns back on from the mute button, which counts as a press', () => {
    saveWheelSound(false);
    const { audio, sources } = fakeAudio();
    const sound = createWheelSound(() => audio);

    sound.setEnabled(true);
    sound.tick(1);

    expect(readWheelSound()).toBe(true);
    expect(sources).toHaveLength(1);
  });

  it('does nothing where the browser has no audio', () => {
    const sound = createWheelSound(() => null);

    expect(() => {
      sound.unlock();
      sound.tick(1);
      sound.fanfare();
    }).not.toThrow();
  });
});
