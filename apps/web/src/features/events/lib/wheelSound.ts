import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';
import { randomSignedUnits } from '@/shared/utils/random';

export const WHEEL_SOUND_KEY = 'mp.wheel-sound';

const MASTER_VOLUME = 0.38;
const REVERB_SECONDS = 1.6;
const REVERB_LEVEL = 0.3;
const MUTE_FADE_SECONDS = 0.015;
const CLICK_SECONDS = 0.03;
const CLICK_MIN_GAP_SECONDS = 0.035;
const CLICK_VOLUME = 0.5;
const BRASS_VOLUME = 0.025;
const BRASS_DETUNE_CENTS = 6;
const BRASS_CUTOFF_HZ = 1700;
const BRASS_ATTACK_SECONDS = 0.03;
const BRASS_REVERB_SEND = 0.4;
const PICKUP_CHORD = [233.08, 293.66, 349.23];
const PICKUP_SECONDS = 0.16;
const HELD_CHORD = [261.63, 329.63, 392, 523.25];
const HELD_DELAY_SECONDS = 0.2;
const HELD_SECONDS = 1.3;

export function readWheelSound(): boolean {
  return safeLocalStorageGet(WHEEL_SOUND_KEY) !== '0';
}

export function saveWheelSound(enabled: boolean) {
  safeLocalStorageSet(WHEEL_SOUND_KEY, enabled ? '1' : '0');
}

export type WheelSound = {
  readonly enabled: boolean;
  readonly active: boolean;
  setEnabled: (enabled: boolean) => void;
  unlock: () => void;
  tick: (speed: number) => void;
  fanfare: () => void;
};

type WheelAudio = {
  context: AudioContext;
  master: GainNode;
  reverb: ConvolverNode;
  click: AudioBuffer;
};

function decayingNoise(context: AudioContext, channels: number, seconds: number, power: number) {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(channels, length, context.sampleRate);
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel);
    const noise = randomSignedUnits(length);
    for (let i = 0; i < length; i++) {
      data[i] = (noise[i] ?? 0) * Math.pow(1 - i / length, power);
    }
  }
  return buffer;
}

function buildAudio(context: AudioContext): WheelAudio {
  const master = context.createGain();
  master.gain.value = MASTER_VOLUME;
  const compressor = context.createDynamicsCompressor();
  master.connect(compressor);
  compressor.connect(context.destination);
  const reverb = context.createConvolver();
  reverb.buffer = decayingNoise(context, 2, REVERB_SECONDS, 3);
  const wet = context.createGain();
  wet.gain.value = REVERB_LEVEL;
  reverb.connect(wet);
  wet.connect(master);
  return { context, master, reverb, click: decayingNoise(context, 1, CLICK_SECONDS, 4) };
}

function playBrassNote(audio: WheelAudio, frequency: number, start: number, seconds: number) {
  const { context } = audio;
  for (const detune of [-BRASS_DETUNE_CENTS, BRASS_DETUNE_CENTS]) {
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = BRASS_CUTOFF_HZ;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(BRASS_VOLUME, start + BRASS_ATTACK_SECONDS);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    const send = context.createGain();
    send.gain.value = BRASS_REVERB_SEND;
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    gain.connect(send);
    send.connect(audio.reverb);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }
}

export function createWheelSound(
  createContext: () => AudioContext | null = () =>
    typeof AudioContext === 'function' ? new AudioContext() : null
): WheelSound {
  let enabled = readWheelSound();
  let audio: WheelAudio | null = null;
  let unavailable = false;
  let waking = false;
  let lastClickAt = Number.NEGATIVE_INFINITY;

  const openAudio = () => {
    if (audio || unavailable) return audio;
    let context: AudioContext | null = null;
    try {
      context = createContext();
      audio = context ? buildAudio(context) : null;
    } catch {
      context?.close().catch(() => undefined);
      audio = null;
    }
    unavailable = audio === null;
    return audio;
  };

  const playing = (): WheelAudio | null =>
    enabled && audio?.context.state === 'running' ? audio : null;

  const unlock = () => {
    if (!enabled) return;
    const opened = openAudio();
    if (!opened) return;
    const now = opened.context.currentTime;
    opened.master.gain.cancelScheduledValues(now);
    opened.master.gain.setValueAtTime(MASTER_VOLUME, now);
    const state: string = opened.context.state;
    if (state === 'suspended' || state === 'interrupted') {
      waking = true;
      opened.context
        .resume()
        .catch(() => undefined)
        .finally(() => {
          waking = false;
        });
    }
  };

  return {
    get enabled() {
      return enabled;
    },
    get active() {
      return playing() !== null || (enabled && waking);
    },
    setEnabled(next) {
      enabled = next;
      saveWheelSound(next);
      if (next) {
        unlock();
      } else if (audio) {
        const now = audio.context.currentTime;
        audio.master.gain.cancelScheduledValues(now);
        audio.master.gain.setTargetAtTime(0, now, MUTE_FADE_SECONDS);
      }
    },
    unlock,
    tick(speed) {
      const audio = playing();
      if (!audio) return;
      const { context } = audio;
      const now = context.currentTime;
      if (now - lastClickAt < CLICK_MIN_GAP_SECONDS) return;
      lastClickAt = now;
      const source = context.createBufferSource();
      source.buffer = audio.click;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2200 + speed * 800;
      filter.Q.value = 3;
      const gain = context.createGain();
      gain.gain.value = CLICK_VOLUME;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      source.start(now);
    },
    fanfare() {
      const audio = playing();
      if (!audio) return;
      const start = audio.context.currentTime + 0.02;
      for (const note of PICKUP_CHORD) playBrassNote(audio, note, start, PICKUP_SECONDS);
      for (const note of HELD_CHORD) {
        playBrassNote(audio, note, start + HELD_DELAY_SECONDS, HELD_SECONDS);
      }
    },
  };
}

export const wheelSound = createWheelSound();
