import { describe, expect, it } from 'vitest';
import {
  clampDelayMs,
  decideConcurrency,
  overlappingCueNames,
  playbackTiming,
  shouldSkipAudioFile,
  type CueInterval,
} from './engine-math';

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
      'question', 'lock', 'tick', 'wrong',
    ])).toBe('replace-tick');
    expect(decideConcurrency('tick', [
      'question', 'lock', 'tick', 'wrong',
    ])).toBe('drop');
    expect(decideConcurrency('correct', [
      'question', 'lock', 'wrong', 'timeout',
    ])).toBe('drop');
    expect(decideConcurrency('correct', ['question', 'lock', 'wrong'])).toBe('allow');
  });

  it('counts a delayed cue only when its scheduled interval begins to overlap', () => {
    const delayed: CueInterval[] = [{ cue: 'coins', startAt: 2, stopAt: 3 }];
    expect(overlappingCueNames(delayed, 0, 1)).toEqual([]);
    expect(overlappingCueNames(delayed, 2, 2.5)).toEqual(['coins']);
  });
});
