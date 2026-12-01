import { describe, expect, it } from 'vitest';
import {
  clampDelayMs,
  decideConcurrency,
  overlappingCueNames,
  planBedStart,
  planBedStop,
  planDuck,
  playbackTiming,
  shouldSkipAudioFile,
  shouldDuck,
  type CueInterval,
} from './engine-math';
import { ALL_CUES, isBedCue } from './cue-map';

describe('engine math', () => {
  it.each([
    [-10, 0],
    [0, 0],
    [300, 300],
    [2000, 2000],
    [2400, 2000],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('clamps a %s millisecond delay to %s', (input, expected) => {
    expect(clampDelayMs(input)).toBe(expected);
  });

  it('computes a stop time from the cue start and maximum duration', () => {
    expect(playbackTiming(12.5, 1500).stopAt).toBe(14);
  });

  it('keeps the fade start at or after the cue start, including short cues', () => {
    expect(playbackTiming(3, 1500).fadeStartAt).toBe(4.42);
    expect(playbackTiming(3, 50).fadeStartAt).toBe(3);
  });

  it.each([
    [400_000, 'audio/mpeg', false],
    [1_500_000, 'audio/mpeg', false],
    [1_500_001, 'audio/mpeg', true],
    [1, 'text/plain', true],
    [1, null, true],
  ])('checks file size %s and type %s', (size, contentType, expected) => {
    expect(shouldSkipAudioFile(size, contentType)).toBe(expected);
  });

  it('replaces a tick before dropping another cue at the concurrency limit', () => {
    expect(decideConcurrency('correct', [
      'tick', 'wrong', 'timeout', 'correct', 'coins',
    ])).toBe('replace-tick');
    expect(decideConcurrency('tick', [
      'tick', 'wrong', 'timeout', 'correct',
    ])).toBe('drop');
    expect(decideConcurrency('correct', [
      'wrong', 'timeout', 'correct', 'coins',
    ])).toBe('drop');
    expect(decideConcurrency('correct', ['question', 'lock', 'wrong', 'timeout', 'coins']))
      .toBe('allow');
  });

  it('counts a delayed cue only when its scheduled interval begins to overlap', () => {
    const delayed: CueInterval[] = [{ cue: 'coins', startAt: 2, stopAt: 3 }];
    expect(overlappingCueNames(delayed, 0, 1)).toEqual([]);
    expect(overlappingCueNames(delayed, 2, 2.5)).toEqual(['coins']);
  });

  it('plans bed start fade and safety stop from the audio clock', () => {
    expect(planBedStart(12)).toEqual({
      startAt: 12,
      fadeInEnd: 12.3,
      safetyStopAt: 192,
    });
  });

  it.each([
    [10, 300, { fadeStart: 10, stopAt: 10.3 }],
    [10, 0, { fadeStart: 10, stopAt: 10 }],
    [10, -5, { fadeStart: 10, stopAt: 10 }],
  ])('plans a bed stop at %s with fade %s', (now, fade, expected) => {
    expect(planBedStop(now, fade)).toEqual(expected);
  });

  it.each([
    [5, 800, { duckStart: 5, duckEnd: 5.8, restoreEnd: 6.2 }],
    [5, 0, { duckStart: 5, duckEnd: 5, restoreEnd: 5.4 }],
    [5, 2400, { duckStart: 5, duckEnd: 7, restoreEnd: 7.4 }],
    [5, -1, { duckStart: 5, duckEnd: 5, restoreEnd: 5.4 }],
    [5, Number.NaN, { duckStart: 5, duckEnd: 5, restoreEnd: 5.4 }],
    [5, Number.POSITIVE_INFINITY, { duckStart: 5, duckEnd: 5, restoreEnd: 5.4 }],
  ])('plans a duck at %s for %s milliseconds', (now, length, expected) => {
    expect(planDuck(now, length)).toEqual(expected);
  });

  it('ducks one shots but excludes ticks and beds', () => {
    for (const cue of ALL_CUES) {
      expect(shouldDuck(cue)).toBe(cue !== 'tick' && !isBedCue(cue));
    }
  });

  it('keeps plans finite for finite inputs', () => {
    expect(Object.values(planBedStart(1)).every(Number.isFinite)).toBe(true);
    expect(Object.values(planBedStop(1, 200)).every(Number.isFinite)).toBe(true);
    expect(Object.values(planDuck(1, 200)).every(Number.isFinite)).toBe(true);
    expect(Object.values(planBedStop(1, Number.NaN)).every(Number.isFinite)).toBe(true);
    expect(Object.values(planDuck(1, Number.NaN)).every(Number.isFinite)).toBe(true);
  });
});
