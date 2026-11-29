import {
  BED_DUCK_RESTORE_MS,
  BED_FADE_IN_MS,
  BED_SAFETY_MAX_MS,
  isBedCue,
  type CueName,
} from './cue-map';

export const MAX_CUE_DELAY_MS = 2000;
export const MAX_AUDIO_FILE_BYTES = 1_500_000;
export const MAX_CONCURRENT_CUES = 4;
export const CUE_FADE_MS = 80;

export function clampDelayMs(delayMs: number): number {
  if (!Number.isFinite(delayMs)) return 0;
  return Math.min(MAX_CUE_DELAY_MS, Math.max(0, delayMs));
}

export function playbackTiming(
  startAt: number,
  maximumDurationMs: number,
): { stopAt: number; fadeStartAt: number } {
  const durationMs = Math.max(0, maximumDurationMs);
  return {
    stopAt: startAt + durationMs / 1000,
    fadeStartAt: startAt + Math.max(0, durationMs - CUE_FADE_MS) / 1000,
  };
}

export function shouldSkipAudioFile(size: number, contentType: string | null): boolean {
  return (
    !Number.isFinite(size) ||
    size < 0 ||
    size > MAX_AUDIO_FILE_BYTES ||
    contentType === null ||
    !contentType.trim().toLowerCase().startsWith('audio/')
  );
}

export type ConcurrencyDecision = 'allow' | 'drop' | 'replace-tick';

export type CueInterval = {
  cue: CueName;
  startAt: number;
  stopAt: number;
};

export function overlappingCueNames(
  cues: readonly CueInterval[],
  startAt: number,
  stopAt: number,
): CueName[] {
  return cues
    .filter((entry) => entry.startAt < stopAt && startAt < entry.stopAt)
    .map((entry) => entry.cue);
}

export function decideConcurrency(
  cue: CueName,
  overlappingCues: readonly CueName[],
): ConcurrencyDecision {
  const countedCues = overlappingCues.filter((overlappingCue) => !isBedCue(overlappingCue));
  if (countedCues.length < MAX_CONCURRENT_CUES) return 'allow';
  if (cue === 'tick') return 'drop';
  if (countedCues.includes('tick')) return 'replace-tick';
  return 'drop';
}

export function planBedStart(nowSec: number): {
  startAt: number;
  fadeInEnd: number;
  safetyStopAt: number;
} {
  return {
    startAt: nowSec,
    fadeInEnd: nowSec + BED_FADE_IN_MS / 1000,
    safetyStopAt: nowSec + BED_SAFETY_MAX_MS / 1000,
  };
}

export function planBedStop(nowSec: number, fadeOutMs: number): {
  fadeStart: number;
  stopAt: number;
} {
  const durationMs = Number.isFinite(fadeOutMs) ? Math.max(0, fadeOutMs) : 0;
  return {
    fadeStart: nowSec,
    stopAt: nowSec + durationMs / 1000,
  };
}

export function planDuck(nowSec: number, cueLengthMs: number): {
  duckStart: number;
  duckEnd: number;
  restoreEnd: number;
} {
  const durationMs = Number.isFinite(cueLengthMs)
    ? Math.min(MAX_CUE_DELAY_MS, Math.max(0, cueLengthMs))
    : 0;
  const duckEnd = nowSec + durationMs / 1000;
  return {
    duckStart: nowSec,
    duckEnd,
    restoreEnd: duckEnd + BED_DUCK_RESTORE_MS / 1000,
  };
}

export function shouldDuck(cue: CueName): boolean {
  return cue !== 'tick' && !isBedCue(cue);
}
