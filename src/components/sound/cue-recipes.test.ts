import { describe, expect, it } from 'vitest';
import { BED_FALLBACKS, CUE_RECIPES } from './cue-recipes';
import {
  ALL_CUES,
  BED_CUES,
  cueMaxMs,
  type BedCue,
  type CueName,
} from './cue-map';

function isOneShotCue(cue: CueName): cue is Exclude<CueName, BedCue> {
  return cue !== 'question' && cue !== 'lock';
}

describe('cue recipes', () => {
  it('defines a deeply frozen recipe for every one-shot cue', () => {
    const oneShotCues = ALL_CUES.filter(isOneShotCue);
    expect(Object.keys(CUE_RECIPES).sort()).toEqual([...oneShotCues].sort());
    for (const cue of oneShotCues) {
      const current = CUE_RECIPES[cue];
      expect(Object.isFrozen(current)).toBe(true);
      expect(Object.isFrozen(current.notes)).toBe(true);
      for (const note of current.notes) expect(Object.isFrozen(note)).toBe(true);
    }
  });

  it('keeps every note within its frequency, timing, and gain bounds', () => {
    const oneShotCues = ALL_CUES.filter(isOneShotCue);
    for (const cue of oneShotCues) {
      const current = CUE_RECIPES[cue];
      expect(Number.isFinite(current.totalMs), cue).toBe(true);
      expect(current.totalMs, cue).toBeGreaterThan(0);
      expect(current.totalMs, cue).toBeLessThanOrEqual(3000);
      expect(current.totalMs, cue).toBeLessThanOrEqual(cueMaxMs[cue]);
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

  it('defines deeply frozen, low gain oscillators for both beds', () => {
    expect(Object.keys(BED_FALLBACKS).sort()).toEqual([...BED_CUES].sort());
    expect(Object.isFrozen(BED_FALLBACKS)).toBe(true);
    for (const bed of BED_CUES) {
      const fallback = BED_FALLBACKS[bed];
      expect(Object.isFrozen(fallback)).toBe(true);
      expect(Object.isFrozen(fallback.oscillators)).toBe(true);
      for (const oscillator of fallback.oscillators) {
        expect(Object.isFrozen(oscillator)).toBe(true);
        expect(oscillator.freq).toBeGreaterThanOrEqual(40);
        expect(oscillator.freq).toBeLessThanOrEqual(4000);
        expect(oscillator.gain).toBeGreaterThan(0);
        expect(oscillator.gain).toBeLessThanOrEqual(0.1);
        expect(oscillator.type).toBe('sine');
      }
    }
    expect(BED_FALLBACKS.question).toEqual({
      oscillators: [
        { freq: 110, gain: 0.06, type: 'sine' },
        { freq: 165, gain: 0.06, type: 'sine' },
      ],
    });
    expect(BED_FALLBACKS.lock).toEqual({
      oscillators: [
        { freq: 82, gain: 0.07, type: 'sine' },
        { freq: 87, gain: 0.07, type: 'sine' },
      ],
    });
  });
});
