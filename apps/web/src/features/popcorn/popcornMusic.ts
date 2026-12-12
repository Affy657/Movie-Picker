type Voice = 'bass' | 'pluck' | 'lead';
type Drum = 'kick' | 'snare' | 'hat';
type Bar = { chord: ReadonlyArray<string>; melody: string };

const NOTE_INDEX: Readonly<Record<string, number>> = {
  C: 0,
  'C#': 1,
  D: 2,
  'D#': 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  'G#': 8,
  A: 9,
  'A#': 10,
  B: 11,
};

const BARS: ReadonlyArray<Bar> = [
  { chord: ['A3', 'C4', 'E4'], melody: 'E5 - A5 - G5 E5 D5 E5' },
  { chord: ['F3', 'A3', 'C4'], melody: 'C5 - F5 - E5 C5 A4 C5' },
  { chord: ['C3', 'E3', 'G3'], melody: 'G4 - C5 E5 G5 - E5 G5' },
  { chord: ['G3', 'B3', 'D4'], melody: 'B4 - A4 G4 D5 - B4 D5' },
  { chord: ['A3', 'C4', 'E4'], melody: 'E5 - A5 - B5 C6 B5 A5' },
  { chord: ['F3', 'A3', 'C4'], melody: 'A5 - C6 - A5 G5 F5 E5' },
  { chord: ['C3', 'E3', 'G3'], melody: 'G5 - E5 - C5 E5 G5 C6' },
  { chord: ['G3', 'B3', 'D4'], melody: 'B5 - - - D6 - B5 .' },
];

const ARPEGGIO = [0, 1, 2, 3, 2, 1] as const;
const STEPS_PER_BAR = 16;
const BPM = 138;
const TEMPO_BOOST = 0.22;
const CREDITS_TEMPO = 0.9;
const CREDITS_STAGE = 4;
const FINALE_STAGE = 3;
const START_SPEED = 300;
const SPEED_RANGE = 750;

export const POPCORN_MUSIC_LEVEL = 0.14;
export const POPCORN_MUSIC_TICK_MS = 25;
const LOOKAHEAD_SECONDS = 0.15;
const FADE_IN_SECONDS = 0.25;
const FADE_OUT_SECONDS = 0.5;
const SILENCE = 0.0001;

const VOICES: Readonly<
  Record<Voice, { waves: ReadonlyArray<OscillatorType>; level: number; cutoff: number }>
> = {
  bass: { waves: ['triangle', 'sine'], level: 0.24, cutoff: 700 },
  pluck: { waves: ['square'], level: 0.06, cutoff: 2200 },
  lead: { waves: ['square', 'square'], level: 0.06, cutoff: 2600 },
};

const NOISES: Readonly<Record<Exclude<Drum, 'kick'>, [BiquadFilterType, number, number, number]>> =
  {
    snare: ['bandpass', 1900, 0.16, 0.14],
    hat: ['highpass', 7500, 0.05, 0.035],
  };

export function popcornNoteMidi(note: string): number {
  const match = /^([A-G]#?)(\d)$/.exec(note);
  if (!match) return 60;
  return 12 * (Number(match[2]) + 1) + (NOTE_INDEX[match[1] ?? 'C'] ?? 0);
}

function frequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function popcornMusicTempo(stage: number, speed: number): number {
  if (stage === CREDITS_STAGE) return BPM * CREDITS_TEMPO;
  const pace = Math.min(1, Math.max(0, (speed - START_SPEED) / SPEED_RANGE));
  return BPM * (1 + TEMPO_BOOST * pace);
}

function drumIntensity(stage: number): number {
  if (stage === 0) return 0;
  if (stage === CREDITS_STAGE || stage === 1) return 1;
  return stage >= FINALE_STAGE ? 3 : 2;
}

export function popcornDrumsAt(step: number, stage: number): Drum[] {
  const intensity = drumIntensity(stage);
  if (intensity === 0) return [];
  const hits: Drum[] = [];
  if (step % 8 === 0 || (intensity >= 3 && step % 16 === 10)) hits.push('kick');
  if (intensity >= 2 && step % 8 === 4) hits.push('snare');
  if (step % 4 === 2 || (intensity >= 3 && step % 2 === 1)) hits.push('hat');
  return hits;
}

export type PopcornMusic = {
  update: (playing: boolean, stage: number, speed: number) => void;
  stop: () => void;
};

export function createPopcornMusic(
  getContext: () => AudioContext | null,
  random: () => number = Math.random
): PopcornMusic {
  let bus: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let timer: number | null = null;
  let step = 0;
  let nextTime = 0;
  let stage = 0;
  let speed = START_SPEED;
  let active = false;

  const setup = (audio: AudioContext) => {
    if (bus) return;
    bus = audio.createGain();
    bus.gain.value = 0;
    bus.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = random() * 2 - 1;
  };

  const envelope = (audio: AudioContext, time: number, peak: number, decay: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(SILENCE, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(SILENCE, time + 0.005 + decay);
    return gain;
  };

  const tone = (
    audio: AudioContext,
    out: AudioNode,
    time: number,
    midi: number,
    length: number,
    voice: Voice
  ) => {
    const { waves, level, cutoff } = VOICES[voice];
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.connect(envelope(audio, time, level, length)).connect(out);
    waves.forEach((wave, index) => {
      const oscillator = audio.createOscillator();
      oscillator.type = wave;
      oscillator.frequency.value = frequency(midi);
      oscillator.detune.value = index * 8;
      oscillator.connect(filter);
      oscillator.start(time);
      oscillator.stop(time + length + 0.05);
    });
  };

  const drum = (audio: AudioContext, out: AudioNode, time: number, kind: Drum) => {
    if (kind === 'kick') {
      const oscillator = audio.createOscillator();
      oscillator.frequency.setValueAtTime(130, time);
      oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      oscillator.connect(envelope(audio, time, 0.45, 0.2)).connect(out);
      oscillator.start(time);
      oscillator.stop(time + 0.25);
      return;
    }
    if (!noise) return;
    const [type, cutoff, level, decay] = NOISES[kind];
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    source
      .connect(filter)
      .connect(envelope(audio, time, level, decay))
      .connect(out);
    source.start(time, random() * 0.5);
    source.stop(time + decay + 0.05);
  };

  const melodyAt = (
    audio: AudioContext,
    out: AudioNode,
    bar: Bar,
    inBar: number,
    time: number,
    stepLength: number,
    lift: number
  ) => {
    const line = bar.melody.split(' ');
    const index = inBar / 2;
    const token = line[index];
    if (!token || token === '-' || token === '.') return;
    let length = 1;
    while (line[index + length] === '-') length += 1;
    const octave = stage === CREDITS_STAGE ? -12 : 0;
    tone(audio, out, time, popcornNoteMidi(token) + lift + octave, stepLength * 2 * length, 'lead');
  };

  const schedule = (audio: AudioContext, out: AudioNode, time: number, stepLength: number) => {
    const bar = BARS[Math.floor(step / STEPS_PER_BAR) % BARS.length];
    if (!bar) return;
    const inBar = step % STEPS_PER_BAR;
    const lift = stage === FINALE_STAGE ? 2 : 0;
    const chord = bar.chord.map((note) => popcornNoteMidi(note) + lift);
    const root = chord[0] ?? 48;
    if (inBar % 2 === 0)
      tone(audio, out, time, root - 12 + (inBar % 4 === 2 ? 12 : 0), stepLength * 1.6, 'bass');
    const pick = ARPEGGIO[step % ARPEGGIO.length] ?? 0;
    tone(
      audio,
      out,
      time,
      (pick === 3 ? root + 12 : (chord[pick] ?? root)) + 12,
      stepLength,
      'pluck'
    );
    if (stage >= 1 && inBar % 2 === 0) melodyAt(audio, out, bar, inBar, time, stepLength, lift);
    for (const hit of popcornDrumsAt(inBar, stage)) drum(audio, out, time, hit);
  };

  const pump = () => {
    const audio = getContext();
    if (!audio || !bus) return;
    const stepLength = 60 / popcornMusicTempo(stage, speed) / 4;
    if (nextTime < audio.currentTime) nextTime = audio.currentTime + 0.05;
    while (nextTime < audio.currentTime + LOOKAHEAD_SECONDS) {
      schedule(audio, bus, nextTime, stepLength);
      nextTime += stepLength;
      step += 1;
    }
  };

  const fade = (audio: AudioContext, to: number, seconds: number) => {
    if (!bus) return;
    bus.gain.cancelScheduledValues(audio.currentTime);
    bus.gain.setValueAtTime(bus.gain.value, audio.currentTime);
    bus.gain.linearRampToValueAtTime(to, audio.currentTime + seconds);
  };

  const halt = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  };

  return {
    update(playing, nextStage, nextSpeed) {
      stage = nextStage;
      speed = nextSpeed;
      const audio = getContext();
      if (!audio) return;
      if (playing && !active) {
        setup(audio);
        active = true;
        step = 0;
        nextTime = audio.currentTime + 0.05;
        fade(audio, POPCORN_MUSIC_LEVEL, FADE_IN_SECONDS);
        halt();
        timer = window.setInterval(pump, POPCORN_MUSIC_TICK_MS);
        pump();
        return;
      }
      if (playing || !active) return;
      active = false;
      halt();
      fade(audio, 0, FADE_OUT_SECONDS);
    },
    stop() {
      active = false;
      halt();
      const audio = getContext();
      if (audio) fade(audio, 0, 0.1);
    },
  };
}
