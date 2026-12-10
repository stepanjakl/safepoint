export const SOUND_STORAGE_KEY = 'safepoint.sounds.v1';
export const SOUND_LEVELS = ['off', 'moments', 'all'] as const;
export type SoundLevel = (typeof SOUND_LEVELS)[number];
export const DEFAULT_SOUND_LEVEL: SoundLevel = 'off';
export const SOUND_LEVEL_LABELS: Record<SoundLevel, string> = {
  off: 'Off',
  moments: 'Key moments',
  all: 'All',
};

type Tone = {
  at: number;
  hz: number;
  toHz?: number;
  wave: OscillatorType;
  gain: number;
  attack: number;
  decay: number;
};

type Noise = {
  at: number;
  hz: number;
  q: number;
  gain: number;
  decay: number;
};

type Recipe = {
  level: Exclude<SoundLevel, 'off'>;
  label: string;
  use: string;
  tones: Tone[];
  noise?: Noise;
};

const tone = (hz: number, rest: Partial<Tone> = {}): Tone => ({
  at: 0,
  hz,
  wave: 'sine',
  gain: 0.1,
  attack: 0.004,
  decay: 0.08,
  ...rest,
});

const chime = (notes: number[], step: number, decay: number): Tone[] =>
  notes.flatMap((hz, index) => [
    tone(hz, { at: index * step, gain: 0.09, attack: 0.006, decay }),
    tone(hz * 2, {
      at: index * step,
      gain: 0.018,
      attack: 0.006,
      decay: decay / 2,
    }),
  ]);

export const SOUNDS = {
  accept: {
    level: 'moments',
    label: 'Accept',
    use: 'A rule accepted or a decision approved',
    tones: [
      tone(587.33, { gain: 0.09, decay: 0.12 }),
      tone(880, { at: 0.07, gain: 0.08, decay: 0.2 }),
    ],
  },
  deny: {
    level: 'moments',
    label: 'Send back',
    use: 'A rule rejected or sent back',
    tones: [
      tone(233, { toHz: 185, wave: 'triangle', gain: 0.12, decay: 0.16 }),
    ],
  },
  done: {
    level: 'moments',
    label: 'Done',
    use: 'A draft, proposal or cross-check finished while you were away',
    tones: chime([1046.5, 1318.5], 0.09, 0.7),
  },
  turn: {
    level: 'moments',
    label: 'Your turn',
    use: 'A run is waiting for you',
    tones: chime([1174.66, 1568], 0.11, 0.8),
  },
  failed: {
    level: 'moments',
    label: 'Failed',
    use: 'A job stopped with an error',
    tones: [
      tone(880, { wave: 'triangle', gain: 0.07, decay: 0.22 }),
      tone(698.46, { at: 0.13, wave: 'triangle', gain: 0.07, decay: 0.32 }),
    ],
  },
  copied: {
    level: 'moments',
    label: 'Copied',
    use: 'Something copied to the clipboard',
    tones: [
      tone(1568, { gain: 0.05, decay: 0.04 }),
      tone(2093, { at: 0.045, gain: 0.05, decay: 0.06 }),
    ],
  },
  press: {
    level: 'all',
    label: 'Press',
    use: 'A text button pressed',
    tones: [tone(392, { toHz: 294, gain: 0.11, decay: 0.07 })],
    noise: { at: 0, hz: 2200, q: 1.2, gain: 0.05, decay: 0.012 },
  },
  tap: {
    level: 'all',
    label: 'Tap',
    use: 'An icon button pressed',
    tones: [tone(880, { toHz: 660, gain: 0.06, decay: 0.035 })],
    noise: { at: 0, hz: 3200, q: 1.5, gain: 0.05, decay: 0.008 },
  },
  'switch-on': {
    level: 'all',
    label: 'Switch on',
    use: 'A switch turned on',
    tones: [
      tone(660, { gain: 0.06, decay: 0.03 }),
      tone(990, { at: 0.04, gain: 0.06, decay: 0.05 }),
    ],
  },
  'switch-off': {
    level: 'all',
    label: 'Switch off',
    use: 'A switch turned off',
    tones: [
      tone(990, { gain: 0.06, decay: 0.03 }),
      tone(660, { at: 0.04, gain: 0.06, decay: 0.05 }),
    ],
  },
  select: {
    level: 'all',
    label: 'Select',
    use: 'A choice, tab or filter picked',
    tones: [tone(1318.5, { wave: 'triangle', gain: 0.045, decay: 0.045 })],
  },
  pick: {
    level: 'all',
    label: 'Pick',
    use: 'An option chosen from a list',
    tones: [tone(784, { gain: 0.07, decay: 0.05 })],
  },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof SOUNDS;

const listeners = new Set<() => void>();
let level: SoundLevel | null = null;
let context: AudioContext | null = null;
let master: GainNode | null = null;
const lastPlayed = new Map<SoundName, number>();
const REPEAT_MS = 80;

function isSoundLevel(value: unknown): value is SoundLevel {
  return SOUND_LEVELS.includes(value as SoundLevel);
}

export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readSoundLevel(): SoundLevel {
  if (level) return level;
  try {
    const stored = window.localStorage.getItem(SOUND_STORAGE_KEY);
    level = isSoundLevel(stored) ? stored : DEFAULT_SOUND_LEVEL;
  } catch {
    level = DEFAULT_SOUND_LEVEL;
  }
  return level;
}

export function setSoundLevel(next: SoundLevel) {
  level = next;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, next);
  } catch {}
  for (const listener of listeners) listener();
  if (next !== 'off') playSound(next === 'all' ? 'select' : 'accept');
}

function audio() {
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.7;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') void context.resume();
  return { context, master: master! };
}

function envelope(
  gain: GainNode,
  start: number,
  peak: number,
  attack: number,
  decay: number,
) {
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
}

export function soundAllowed(name: SoundName) {
  const chosen = readSoundLevel();
  if (chosen === 'off') return false;
  return chosen === 'all' || SOUNDS[name].level === 'moments';
}

export function playSound(name: SoundName, { force = false } = {}) {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return;
  if (!force && !soundAllowed(name)) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < REPEAT_MS) return;
  lastPlayed.set(name, now);
  const { context, master } = audio();
  const recipe: Recipe = SOUNDS[name];
  const base = context.currentTime + 0.005;
  for (const part of recipe.tones) {
    const start = base + part.at;
    const end = start + part.attack + part.decay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = part.wave;
    oscillator.frequency.setValueAtTime(part.hz, start);
    if (part.toHz)
      oscillator.frequency.exponentialRampToValueAtTime(part.toHz, end);
    envelope(gain, start, part.gain, part.attack, part.decay);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
  if (recipe.noise) {
    const { at, hz, q, gain: peak, decay } = recipe.noise;
    const start = base + at;
    const length = Math.ceil(context.sampleRate * (decay + 0.01));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1)
      samples[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = context.createGain();
    envelope(gain, start, peak, 0.001, decay);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
  }
}
