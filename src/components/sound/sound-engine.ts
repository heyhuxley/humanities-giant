import { CUE_RECIPES } from './cue-recipes';
import type { CueName } from './cue-map';

type ActiveSource = {
  source: AudioScheduledSourceNode;
  cue: CueName;
};

export type SoundEngine = {
  unlock(): Promise<void>;
  play(cue: CueName): void;
  stopAll(): void;
  isUnlocked(): boolean;
  dispose(): void;
};

export function createSoundEngine(): SoundEngine {
  let context: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let unlocked = false;
  const buffers = new Map<CueName, AudioBuffer>();
  const activeSources = new Set<ActiveSource>();

  const stopSource = (entry: ActiveSource) => {
    try {
      entry.source.stop();
    } catch {
      // The source may already have ended.
    }
    try {
      entry.source.disconnect();
    } catch {
      // Audio nodes are safe to discard even if disconnect is rejected.
    }
  };

  const stopAndDisconnect = (entry: ActiveSource) => {
    stopSource(entry);
    activeSources.delete(entry);
  };

  const createContext = (): AudioContext | null => {
    try {
      const AudioContextConstructor = globalThis.AudioContext;
      if (typeof AudioContextConstructor !== 'function') return null;
      const nextContext = new AudioContextConstructor();
      const nextMaster = nextContext.createGain();
      nextMaster.gain.value = 0.6;
      nextMaster.connect(nextContext.destination);
      context = nextContext;
      masterGain = nextMaster;
      return nextContext;
    } catch {
      context = null;
      masterGain = null;
      return null;
    }
  };

  const preload = async (cue: CueName) => {
    try {
      const response = await fetch(`/audio/${cue}.mp3`);
      if (!response.ok) return;
      const encoded = await response.arrayBuffer();
      if (context === null) return;
      const buffer = await context.decodeAudioData(encoded);
      buffers.set(cue, buffer);
    } catch {
      // Missing or unsupported real files silently fall back to synthesis.
    }
  };

  const unlock = async (): Promise<void> => {
    try {
      if (context === null) createContext();
      if (context === null) return;
      if (context.state === 'suspended') await context.resume();
      unlocked = context.state === 'running';

      if (unlocked) {
        const cues: CueName[] = [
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
        for (const cue of cues) void preload(cue);
      }
    } catch {
      unlocked = false;
    }
  };

  const play = (cue: CueName): void => {
    if (!unlocked || context === null || masterGain === null) return;
    try {
      if (context.state !== 'running') return;
      if (document.visibilityState !== 'visible') return;

      if (activeSources.size >= 4) {
        if (cue === 'tick') return;
        const tickEntry = [...activeSources].find((entry) => entry.cue === 'tick');
        if (tickEntry !== undefined) stopAndDisconnect(tickEntry);
        else return;
      }

      const now = context.currentTime;
      const buffer = buffers.get(cue);
      if (buffer !== undefined) {
        const source = context.createBufferSource();
        const gain = context.createGain();
        gain.gain.value = 0.6;
        gain.connect(masterGain);
        source.buffer = buffer;
        source.connect(gain);
        const entry: ActiveSource = { source, cue };
        activeSources.add(entry);
        source.onended = () => {
          try {
            source.disconnect();
            gain.disconnect();
          } catch {
            // Ended nodes are no longer usable.
          }
          activeSources.delete(entry);
        };
        source.start(now);
        return;
      }

      const recipe = CUE_RECIPES[cue];
      if (activeSources.size + recipe.notes.length > 4) return;
      for (const note of recipe.notes) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + note.startMs / 1000;
        const end = start + note.durationMs / 1000;
        oscillator.type = note.type;
        oscillator.frequency.setValueAtTime(note.freq, start);
        if (note.glideToFreq !== undefined) {
          oscillator.frequency.exponentialRampToValueAtTime(
            note.glideToFreq,
            end,
          );
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(note.gain, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(gain);
        gain.connect(masterGain);

        const entry: ActiveSource = { source: oscillator, cue };
        activeSources.add(entry);
        oscillator.onended = () => {
          try {
            oscillator.disconnect();
            gain.disconnect();
          } catch {
            // Ended nodes are no longer usable.
          }
          activeSources.delete(entry);
        };
        oscillator.start(start);
        oscillator.stop(end);
      }
    } catch {
      // Any unsupported or failed Web Audio operation is cosmetic.
    }
  };

  const stopAll = (): void => {
    try {
      for (const entry of [...activeSources]) stopAndDisconnect(entry);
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

  const dispose = (): void => {
    stopAll();
    try {
      if (context !== null) void context.close();
    } catch {
      // Disposal is best effort.
    }
    context = null;
    masterGain = null;
    unlocked = false;
    buffers.clear();
  };

  return { unlock, play, stopAll, isUnlocked: () => unlocked, dispose };
}
