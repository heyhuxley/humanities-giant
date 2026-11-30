import { type BedCue, type CueName } from './cue-map';

export type CueNote = {
  freq: number;
  startMs: number;
  durationMs: number;
  gain: number;
  type: 'sine' | 'triangle' | 'square' | 'sawtooth';
  glideToFreq?: number;
};

export type CueRecipe = {
  notes: readonly CueNote[];
  totalMs: number;
};

function recipe(notes: CueNote[], totalMs: number): CueRecipe {
  return Object.freeze({
    notes: Object.freeze(notes.map((note) => Object.freeze({ ...note }))),
    totalMs,
  });
}

export const CUE_RECIPES: Readonly<Record<Exclude<CueName, BedCue>, CueRecipe>> = Object.freeze({
  correct: recipe([
    { freq: 523, startMs: 0, durationMs: 150, gain: 0.3, type: 'triangle' },
    { freq: 659, startMs: 115, durationMs: 165, gain: 0.3, type: 'triangle' },
    { freq: 784, startMs: 245, durationMs: 220, gain: 0.32, type: 'sine' },
  ], 500),
  wrong: recipe([
    {
      freq: 330,
      startMs: 0,
      durationMs: 350,
      gain: 0.3,
      type: 'sine',
      glideToFreq: 110,
    },
  ], 390),
  timeout: recipe([
    {
      freq: 262,
      startMs: 0,
      durationMs: 400,
      gain: 0.2,
      type: 'sine',
      glideToFreq: 98,
    },
  ], 440),
  milestone: recipe([
    { freq: 392, startMs: 0, durationMs: 240, gain: 0.28, type: 'triangle' },
    { freq: 523, startMs: 180, durationMs: 260, gain: 0.3, type: 'triangle' },
    { freq: 659, startMs: 370, durationMs: 300, gain: 0.32, type: 'sine' },
    { freq: 784, startMs: 590, durationMs: 420, gain: 0.34, type: 'sine' },
  ], 1050),
  win: recipe([
    { freq: 523, startMs: 0, durationMs: 260, gain: 0.28, type: 'triangle' },
    { freq: 659, startMs: 180, durationMs: 280, gain: 0.3, type: 'triangle' },
    { freq: 784, startMs: 380, durationMs: 330, gain: 0.32, type: 'sine' },
    { freq: 659, startMs: 760, durationMs: 280, gain: 0.28, type: 'triangle' },
    { freq: 784, startMs: 940, durationMs: 330, gain: 0.32, type: 'triangle' },
    { freq: 1047, startMs: 1160, durationMs: 520, gain: 0.35, type: 'sine' },
  ], 1720),
  walkaway: recipe([
    { freq: 392, startMs: 0, durationMs: 180, gain: 0.18, type: 'triangle' },
    { freq: 494, startMs: 95, durationMs: 210, gain: 0.17, type: 'triangle' },
    { freq: 587, startMs: 190, durationMs: 260, gain: 0.19, type: 'sine' },
  ], 480),
  fiftyfifty: recipe([
    {
      freq: 740,
      startMs: 0,
      durationMs: 120,
      gain: 0.18,
      type: 'sine',
      glideToFreq: 494,
    },
    {
      freq: 587,
      startMs: 105,
      durationMs: 135,
      gain: 0.16,
      type: 'triangle',
      glideToFreq: 392,
    },
  ], 260),
  phone: recipe([
    { freq: 784, startMs: 0, durationMs: 150, gain: 0.2, type: 'sine' },
    { freq: 1047, startMs: 190, durationMs: 180, gain: 0.2, type: 'sine' },
  ], 410),
  audience: recipe([
    {
      freq: 220,
      startMs: 0,
      durationMs: 620,
      gain: 0.16,
      type: 'sine',
      glideToFreq: 440,
    },
  ], 660),
  coins: recipe([
    { freq: 1319, startMs: 0, durationMs: 65, gain: 0.18, type: 'sine' },
    { freq: 1568, startMs: 75, durationMs: 65, gain: 0.18, type: 'sine' },
    { freq: 1976, startMs: 150, durationMs: 70, gain: 0.2, type: 'sine' },
  ], 240),
  tick: recipe([
    { freq: 1760, startMs: 0, durationMs: 45, gain: 0.12, type: 'sine' },
  ], 60),
});

export type BedOscillator = {
  freq: number;
  gain: number;
  type: 'sine';
};

function bedOscillators(entries: BedOscillator[]): readonly BedOscillator[] {
  return Object.freeze(entries.map((oscillator) => Object.freeze({ ...oscillator })));
}

export type BedFallback = {
  oscillators: readonly BedOscillator[];
};

export const BED_FALLBACKS: Readonly<Record<BedCue, Readonly<BedFallback>>> = Object.freeze({
  question: Object.freeze({
    oscillators: bedOscillators([
      { freq: 110, gain: 0.06, type: 'sine' },
      { freq: 165, gain: 0.06, type: 'sine' },
    ]),
  }),
  lock: Object.freeze({
    oscillators: bedOscillators([
      { freq: 82, gain: 0.07, type: 'sine' },
      { freq: 87, gain: 0.07, type: 'sine' },
    ]),
  }),
});
