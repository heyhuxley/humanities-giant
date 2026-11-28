import { describe, expect, it } from 'vitest';
import { CUE_RECIPES } from './cue-recipes';
import { type CueName } from './cue-map';

const CUE_NAMES: CueName[] = [
  'question',
  'lock',
  'correct',
  'wrong',
  'timeout',
  'milestone',
  'win',
  'lifeline',
  'tick',
];

describe('cue recipes', () => {
  it('defines a deeply frozen recipe for every cue name', () => {
    expect(Object.keys(CUE_RECIPES).sort()).toEqual([...CUE_NAMES].sort());
    for (const cue of CUE_NAMES) {
      const current = CUE_RECIPES[cue];
      expect(Object.isFrozen(current)).toBe(true);
      expect(Object.isFrozen(current.notes)).toBe(true);
      for (const note of current.notes) expect(Object.isFrozen(note)).toBe(true);
    }
  });

  it('keeps every note within its frequency, timing, and gain bounds', () => {
    for (const [cue, current] of Object.entries(CUE_RECIPES)) {
      expect(Number.isFinite(current.totalMs), cue).toBe(true);
      expect(current.totalMs, cue).toBeGreaterThan(0);
      expect(current.totalMs, cue).toBeLessThanOrEqual(3000);
      if (cue === 'tick') expect(current.totalMs).toBeLessThanOrEqual(120);

      for (const note of current.notes) {
        expect(Number.isFinite(note.freq)).toBe(true);
        expect(note.freq).toBeGreaterThanOrEqual(40);
        expect(note.freq).toBeLessThanOrEqual(4000);
        expect(Number.isFinite(note.startMs)).toBe(true);
        expect(note.startMs).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(note.durationMs)).toBe(true);
        expect(note.durationMs).toBeGreaterThanOrEqual(0);
        expect(note.startMs + note.durationMs).toBeLessThanOrEqual(current.totalMs);
        expect(Number.isFinite(note.gain)).toBe(true);
        expect(note.gain).toBeGreaterThanOrEqual(0);
        expect(note.gain).toBeLessThanOrEqual(0.5);
        if (note.glideToFreq !== undefined) {
          expect(Number.isFinite(note.glideToFreq)).toBe(true);
          expect(note.glideToFreq).toBeGreaterThanOrEqual(40);
          expect(note.glideToFreq).toBeLessThanOrEqual(4000);
        }
      }
    }
  });
});
