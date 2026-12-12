import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';
import type { PopcornEvent } from './popcornRun';

export const POPCORN_SOUND_KEY = 'mp.popcorn-sound';

type Tone = {
  from: number;
  to: number;
  seconds: number;
  wave: OscillatorType;
  volume: number;
  delay?: number;
};

const TONES: Partial<Record<PopcornEvent['type'], ReadonlyArray<Tone>>> = {
  jump: [{ from: 420, to: 760, seconds: 0.09, wave: 'square', volume: 0.035 }],
  pickup: [
    { from: 880, to: 880, seconds: 0.07, wave: 'sine', volume: 0.06 },
    { from: 1320, to: 1320, seconds: 0.1, wave: 'sine', volume: 0.06, delay: 0.07 },
  ],
  stage: [{ from: 330, to: 495, seconds: 0.3, wave: 'triangle', volume: 0.05 }],
  milestone: [{ from: 1046, to: 1046, seconds: 0.06, wave: 'sine', volume: 0.04 }],
  over: [{ from: 320, to: 70, seconds: 0.4, wave: 'sawtooth', volume: 0.045 }],
};

export function readPopcornSound(): boolean {
  return safeLocalStorageGet(POPCORN_SOUND_KEY) !== '0';
}

export function savePopcornSound(enabled: boolean) {
  safeLocalStorageSet(POPCORN_SOUND_KEY, enabled ? '1' : '0');
}

export type PopcornSound = {
  enabled: boolean;
  unlock: () => void;
  play: (event: PopcornEvent) => void;
  close: () => void;
};

function playTone(audio: AudioContext, tone: Tone) {
  const start = audio.currentTime + (tone.delay ?? 0);
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = tone.wave;
  oscillator.frequency.setValueAtTime(tone.from, start);
  oscillator.frequency.exponentialRampToValueAtTime(tone.to, start + tone.seconds);
  gain.gain.setValueAtTime(tone.volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + tone.seconds + 0.02);
}

export function createPopcornSound(
  enabled: boolean,
  createContext: () => AudioContext | null = () =>
    typeof AudioContext === 'function' ? new AudioContext() : null
): PopcornSound {
  let audio: AudioContext | null = null;
  return {
    enabled,
    unlock() {
      if (!this.enabled) return;
      audio ??= createContext();
      if (audio?.state === 'suspended') void audio.resume();
    },
    play(event) {
      if (!this.enabled || !audio) return;
      for (const tone of TONES[event.type] ?? []) playTone(audio, tone);
    },
    close() {
      void audio?.close();
      audio = null;
    },
  };
}
