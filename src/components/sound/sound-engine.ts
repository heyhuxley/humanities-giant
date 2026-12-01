import {
  BED_DUCK_GAIN,
  BED_DUCK_RESTORE_MS,
  BED_FADE_OUT_MS,
  BED_GAIN,
  CUE_FILE,
  cueMaxMs,
  isBedCue,
  PRELOAD_ORDER,
  type BedCue,
  type CueName,
} from './cue-map';
import { BED_FALLBACKS, CUE_RECIPES } from './cue-recipes';
import {
  clampDelayMs,
  decideConcurrency,
  overlappingCueNames,
  planBedStart,
  planBedStop,
  planDuck,
  playbackTiming,
  shouldDuck,
  shouldSkipAudioFile,
} from './engine-math';

type ActiveSource = {
  source: AudioScheduledSourceNode;
  gain: GainNode;
};

type ActiveCue = {
  cue: CueName;
  startAt: number;
  stopAt: number;
  gain: GainNode;
  sources: Set<ActiveSource>;
};

type ActiveBedSource = {
  source: AudioScheduledSourceNode;
  gain: GainNode | null;
};

type ActiveBed = {
  cue: BedCue;
  gain: GainNode;
  sources: Set<ActiveBedSource>;
  safetyStopAt: number;
  duckEndAt: number | null;
  duckRestoreEnd: number | null;
  stopped: boolean;
};

export type SoundEngine = {
  unlock(): Promise<void>;
  play(cue: CueName, opts?: { delayMs?: number }): void;
  startBed(bed: BedCue): void;
  stopBed(fadeOutMs?: number): void;
  currentBed(): BedCue | null;
  stopAll(): void;
  isUnlocked(): boolean;
  dispose(): void;
};

export function createSoundEngine(): SoundEngine {
  let context: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let unlocked = false;
  let preloading = false;
  let visibilityListenerAttached = false;
  let activeBed: ActiveBed | null = null;
  const buffers = new Map<CueName, AudioBuffer>();
  const activeCues = new Set<ActiveCue>();
  const fadingBeds = new Set<ActiveBed>();

  const disconnectSource = (entry: ActiveSource) => {
    try {
      entry.source.disconnect();
    } catch {
      // Disconnection can fail after a source has ended.
    }
    try {
      entry.gain.disconnect();
    } catch {
      // Disconnection can fail after a source has ended.
    }
  };

  const stopCue = (entry: ActiveCue) => {
    activeCues.delete(entry);
    for (const source of [...entry.sources]) {
      try {
        source.source.stop();
      } catch {
        // A source may already have ended.
      }
      disconnectSource(source);
      entry.sources.delete(source);
    }
    try {
      entry.gain.disconnect();
    } catch {
      // Disconnection can fail after all cue sources have ended.
    }
  };

  const finishCueSource = (entry: ActiveCue, source: ActiveSource) => {
    disconnectSource(source);
    entry.sources.delete(source);
    if (entry.sources.size === 0) {
      activeCues.delete(entry);
      try {
        entry.gain.disconnect();
      } catch {
        // Disconnection can fail after all cue sources have ended.
      }
    }
  };

  const disconnectBedSource = (entry: ActiveBedSource) => {
    try {
      entry.source.disconnect();
    } catch {
      // Disconnection can fail after a source has ended.
    }
    if (entry.gain !== null) {
      try {
        entry.gain.disconnect();
      } catch {
        // Disconnection can fail after a source has ended.
      }
    }
  };

  const finishBed = (bed: ActiveBed) => {
    if (activeBed === bed) activeBed = null;
    fadingBeds.delete(bed);
    try {
      bed.gain.disconnect();
    } catch {
      // Disconnection can fail after all bed sources have ended.
    }
  };

  const finishBedSource = (bed: ActiveBed, source: ActiveBedSource) => {
    disconnectBedSource(source);
    bed.sources.delete(source);
    if (bed.sources.size !== 0) return;
    finishBed(bed);
  };

  const scheduleBedSafetyFade = (bed: ActiveBed, fromTime: number): void => {
    try {
      if (context === null) return;
      const fadeStart = Math.max(
        fromTime,
        bed.safetyStopAt - BED_FADE_OUT_MS / 1000,
      );
      if (fadeStart >= bed.safetyStopAt) {
        bed.gain.gain.setValueAtTime(0, bed.safetyStopAt);
        return;
      }
      bed.gain.gain.setValueAtTime(BED_GAIN, fadeStart);
      bed.gain.gain.linearRampToValueAtTime(0, bed.safetyStopAt);
    } catch {
      // The safety stop still ends the source if its fade cannot be scheduled.
    }
  };

  const stopBedPlayback = (
    bed: ActiveBed,
    fadeOutMs: number,
    immediate: boolean,
  ): void => {
    if (bed.stopped && !immediate) return;
    bed.stopped = true;
    if (activeBed === bed) activeBed = null;
    fadingBeds.add(bed);
    try {
      const now = context?.currentTime ?? 0;
      const timing = planBedStop(now, fadeOutMs);
      const stopAt = immediate
        ? now
        : Math.min(timing.stopAt, bed.safetyStopAt);
      if (typeof bed.gain.gain.cancelAndHoldAtTime === 'function') {
        bed.gain.gain.cancelAndHoldAtTime(now);
      } else {
        bed.gain.gain.cancelScheduledValues(now);
      }
      if (stopAt <= now) {
        bed.gain.gain.setValueAtTime(0, now);
      } else {
        bed.gain.gain.linearRampToValueAtTime(0, stopAt);
      }
      for (const source of bed.sources) source.source.stop(stopAt);
      if (bed.sources.size === 0) finishBed(bed);
    } catch {
      // Stopping a bed is best effort, and it cannot affect game behavior.
      for (const source of [...bed.sources]) {
        try {
          source.source.stop(context?.currentTime ?? 0);
        } catch {
          // A source may already have ended.
        }
      }
    }
  };

  const stopBed = (fadeOutMs = BED_FADE_OUT_MS): void => {
    if (activeBed === null) return;
    stopBedPlayback(activeBed, fadeOutMs, false);
  };

  const stopBedImmediately = (): void => {
    if (activeBed !== null) stopBedPlayback(activeBed, 0, true);
    for (const bed of [...fadingBeds]) stopBedPlayback(bed, 0, true);
  };

  const duckBed = (startAt: number, cueLengthMs: number): void => {
    const bed = activeBed;
    if (bed === null || bed.stopped) return;
    try {
      const plan = planDuck(startAt, cueLengthMs);
      const now = context?.currentTime ?? plan.duckStart;
      const overlaps = bed.duckRestoreEnd !== null &&
        plan.duckStart <= bed.duckRestoreEnd;
      const duckEnd = overlaps && bed.duckEndAt !== null
        ? Math.max(plan.duckEnd, bed.duckEndAt)
        : plan.duckEnd;
      const restoreEnd = duckEnd + BED_DUCK_RESTORE_MS / 1000;

      if (typeof bed.gain.gain.cancelAndHoldAtTime === 'function') {
        bed.gain.gain.cancelAndHoldAtTime(now);
      } else {
        bed.gain.gain.cancelScheduledValues(now);
      }
      if (overlaps) {
        bed.gain.gain.setValueAtTime(BED_DUCK_GAIN, Math.max(now, plan.duckStart));
      } else {
        bed.gain.gain.setValueAtTime(BED_GAIN, plan.duckStart);
        bed.gain.gain.setValueAtTime(BED_DUCK_GAIN, plan.duckStart);
      }
      bed.gain.gain.setValueAtTime(BED_DUCK_GAIN, duckEnd);
      bed.gain.gain.linearRampToValueAtTime(BED_GAIN, restoreEnd);
      bed.duckEndAt = duckEnd;
      bed.duckRestoreEnd = restoreEnd;
      scheduleBedSafetyFade(bed, now);
    } catch {
      // Ducking is cosmetic and must not interrupt a cue.
    }
  };

  const stopAll = (): void => {
    for (const entry of [...activeCues]) stopCue(entry);
    stopBedImmediately();
    try {
      if (context !== null && masterGain !== null) {
        const now = context.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(0, now);
        masterGain.gain.linearRampToValueAtTime(0.6, now + 0.01);
      }
    } catch {
      // Stopping audio is best effort.
    }
  };

  const onVisibilityChange = () => {
    try {
      if (document.visibilityState !== 'visible') stopAll();
    } catch {
      // Visibility changes must never affect the game.
    }
  };

  const createContext = (): AudioContext | null => {
    try {
      const AudioContextConstructor = globalThis.AudioContext;
      if (typeof AudioContextConstructor !== 'function') return null;
      const nextContext = new AudioContextConstructor();
      const nextMaster = nextContext.createGain();
      nextMaster.gain.value = 0.6;
      nextMaster.connect(nextContext.destination);
      nextContext.onstatechange = () => {
        try {
          if (nextContext.state !== 'running') stopAll();
        } catch {
          // A context state change cannot affect the game.
        }
      };
      context = nextContext;
      masterGain = nextMaster;
      return nextContext;
    } catch {
      context = null;
      masterGain = null;
      return null;
    }
  };

  const preload = async (cue: CueName): Promise<void> => {
    try {
      const response = await fetch(CUE_FILE(cue));
      if (!response.ok) return;
      const contentType = response.headers.get('content-type');
      if (shouldSkipAudioFile(0, contentType)) return;
      const encoded = await response.arrayBuffer();
      if (shouldSkipAudioFile(encoded.byteLength, contentType) || context === null) return;
      const buffer = await context.decodeAudioData(encoded);
      buffers.set(cue, buffer);
    } catch {
      // Missing or unsupported real files silently fall back to synthesis.
    }
  };

  const preloadFiles = async (): Promise<void> => {
    if (preloading || !unlocked) return;
    preloading = true;
    for (const cue of PRELOAD_ORDER) await preload(cue);
    preloading = false;
  };

  const unlock = async (): Promise<void> => {
    try {
      if (context === null) createContext();
      if (context === null) return;
      if (context.state === 'suspended') await context.resume();
      unlocked = context.state === 'running';
      if (unlocked) {
        if (!visibilityListenerAttached) {
          document.addEventListener('visibilitychange', onVisibilityChange);
          visibilityListenerAttached = true;
        }
        void preloadFiles();
      }
    } catch {
      unlocked = false;
    }
  };

  const startBed = (cue: BedCue): void => {
    if (!unlocked || context === null || masterGain === null) return;
    try {
      if (context.state !== 'running' || document.visibilityState !== 'visible') return;
      if (activeBed?.cue === cue && !activeBed.stopped) return;
      if (activeBed !== null) stopBed();

      const plan = planBedStart(context.currentTime);
      const bedGain = context.createGain();
      bedGain.gain.setValueAtTime(0, plan.startAt);
      bedGain.gain.linearRampToValueAtTime(BED_GAIN, plan.fadeInEnd);
      bedGain.connect(masterGain);

      const bed: ActiveBed = {
        cue,
        gain: bedGain,
        sources: new Set(),
        safetyStopAt: plan.safetyStopAt,
        duckEndAt: null,
        duckRestoreEnd: null,
        stopped: false,
      };
      activeBed = bed;
      const buffer = buffers.get(cue);
      if (buffer !== undefined) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(bedGain);
        const sourceEntry = { source, gain: null };
        bed.sources.add(sourceEntry);
        source.onended = () => finishBedSource(bed, sourceEntry);
        source.start(plan.startAt);
        source.stop(plan.safetyStopAt);
      } else {
        for (const oscillatorSpec of BED_FALLBACKS[cue].oscillators) {
          const oscillator = context.createOscillator();
          const oscillatorGain = context.createGain();
          oscillator.type = oscillatorSpec.type;
          oscillator.frequency.setValueAtTime(oscillatorSpec.freq, plan.startAt);
          oscillatorGain.gain.setValueAtTime(oscillatorSpec.gain, plan.startAt);
          oscillator.connect(oscillatorGain);
          oscillatorGain.connect(bedGain);
          const sourceEntry = { source: oscillator, gain: oscillatorGain };
          bed.sources.add(sourceEntry);
          oscillator.onended = () => finishBedSource(bed, sourceEntry);
          oscillator.start(plan.startAt);
          oscillator.stop(plan.safetyStopAt);
        }
      }
      scheduleBedSafetyFade(bed, plan.startAt);
    } catch {
      if (activeBed !== null) stopBedPlayback(activeBed, 0, true);
      // An unsupported or failed bed is cosmetic.
    }
  };

  const play = (cue: CueName, opts?: { delayMs?: number }): void => {
    if (isBedCue(cue)) {
      startBed(cue);
      return;
    }
    if (!unlocked || context === null || masterGain === null) return;
    let activeCue: ActiveCue | null = null;
    try {
      if (context.state !== 'running') return;
      if (document.visibilityState !== 'visible') return;

      const startAt = context.currentTime + clampDelayMs(opts?.delayMs ?? 0) / 1000;
      const timing = playbackTiming(startAt, cueMaxMs[cue]);
      const activeCueList = [...activeCues];
      const overlapping = overlappingCueNames(activeCueList, startAt, timing.stopAt);
      const decision = decideConcurrency(cue, overlapping);
      if (decision === 'drop') return;
      if (decision === 'replace-tick') {
        const tick = activeCueList.find((entry) =>
          entry.cue === 'tick' &&
          entry.startAt < timing.stopAt &&
          startAt < entry.stopAt,
        );
        if (tick === undefined) return;
        stopCue(tick);
      }

      const cueGain = context.createGain();
      cueGain.gain.setValueAtTime(1, startAt);
      cueGain.gain.setValueAtTime(1, timing.fadeStartAt);
      cueGain.gain.linearRampToValueAtTime(0, timing.stopAt);
      cueGain.connect(masterGain);
      const cueEntry: ActiveCue = {
        cue,
        startAt,
        stopAt: timing.stopAt,
        gain: cueGain,
        sources: new Set(),
      };
      activeCue = cueEntry;
      activeCues.add(cueEntry);

      const buffer = buffers.get(cue);
      let duckLengthMs = cueMaxMs[cue];
      if (buffer !== undefined) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(cueGain);
        const sourceEntry = { source, gain: cueGain };
        cueEntry.sources.add(sourceEntry);
        source.onended = () => finishCueSource(cueEntry, sourceEntry);
        source.start(startAt);
        source.stop(timing.stopAt);
      } else {
        const recipe = CUE_RECIPES[cue];
        duckLengthMs = recipe.totalMs;
        for (const note of recipe.notes) {
          const noteStart = startAt + note.startMs / 1000;
          if (noteStart >= timing.stopAt) continue;
          const noteEnd = Math.min(
            noteStart + note.durationMs / 1000,
            timing.stopAt,
          );
          const oscillator = context.createOscillator();
          const noteGain = context.createGain();
          oscillator.type = note.type;
          oscillator.frequency.setValueAtTime(note.freq, noteStart);
          if (note.glideToFreq !== undefined) {
            oscillator.frequency.exponentialRampToValueAtTime(
              note.glideToFreq,
              noteEnd,
            );
          }
          noteGain.gain.setValueAtTime(0.0001, noteStart);
          noteGain.gain.exponentialRampToValueAtTime(note.gain, noteStart + 0.008);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
          oscillator.connect(noteGain);
          noteGain.connect(cueGain);

          const sourceEntry = { source: oscillator, gain: noteGain };
          cueEntry.sources.add(sourceEntry);
          oscillator.onended = () => finishCueSource(cueEntry, sourceEntry);
          oscillator.start(noteStart);
          oscillator.stop(noteEnd);
        }
        if (cueEntry.sources.size === 0) {
          activeCues.delete(cueEntry);
          cueGain.disconnect();
        }
      }
      if (shouldDuck(cue)) duckBed(startAt, duckLengthMs);
    } catch {
      if (activeCue !== null) stopCue(activeCue);
      // Any unsupported or failed Web Audio operation is cosmetic.
    }
  };

  const dispose = (): void => {
    stopAll();
    try {
      if (visibilityListenerAttached) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    } catch {
      // Disposal is best effort.
    }
    try {
      if (context !== null) void context.close().catch(() => undefined);
    } catch {
      // Disposal is best effort.
    }
    context = null;
    masterGain = null;
    unlocked = false;
    visibilityListenerAttached = false;
    buffers.clear();
  };

  return {
    unlock,
    play,
    startBed,
    stopBed,
    currentBed: () => activeBed?.cue ?? null,
    stopAll,
    isUnlocked: () => unlocked,
    dispose,
  };
}
