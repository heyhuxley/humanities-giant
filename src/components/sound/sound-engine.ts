import { CUE_FILE, cueMaxMs, PRELOAD_ORDER, type CueName } from './cue-map';
import { CUE_RECIPES } from './cue-recipes';
import {
  clampDelayMs,
  decideConcurrency,
  overlappingCueNames,
  playbackTiming,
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

export type SoundEngine = {
  unlock(): Promise<void>;
  play(cue: CueName, opts?: { delayMs?: number }): void;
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
  const buffers = new Map<CueName, AudioBuffer>();
  const activeCues = new Set<ActiveCue>();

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

  const finishSource = (entry: ActiveCue, source: ActiveSource) => {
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

  const stopAll = (): void => {
    for (const entry of [...activeCues]) stopCue(entry);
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

  const play = (cue: CueName, opts?: { delayMs?: number }): void => {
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
      if (buffer !== undefined) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(cueGain);
        const sourceEntry = { source, gain: cueGain };
        cueEntry.sources.add(sourceEntry);
        source.onended = () => finishSource(cueEntry, sourceEntry);
        source.start(startAt);
        source.stop(timing.stopAt);
        return;
      }

      const recipe = CUE_RECIPES[cue];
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
        oscillator.onended = () => finishSource(cueEntry, sourceEntry);
        oscillator.start(noteStart);
        oscillator.stop(noteEnd);
      }
      if (cueEntry.sources.size === 0) {
        activeCues.delete(cueEntry);
        cueGain.disconnect();
      }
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

  return { unlock, play, stopAll, isUnlocked: () => unlocked, dispose };
}
