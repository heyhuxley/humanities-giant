import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from './sound-engine';

type AudioCall = {
  operation: string;
  time?: number;
};

class FakeAudioParam {
  value = 0;
  readonly calls: AudioCall[] = [];

  cancelScheduledValues(time: number): void {
    this.calls.push({ operation: 'cancelScheduledValues', time });
  }

  setValueAtTime(value: number, time: number): void {
    this.value = value;
    this.calls.push({ operation: 'setValueAtTime', time });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.calls.push({ operation: 'linearRampToValueAtTime', time });
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.calls.push({ operation: 'exponentialRampToValueAtTime', time });
  }

  cancelAndHoldAtTime(time: number): void {
    this.calls.push({ operation: 'cancelAndHoldAtTime', time });
  }
}

class FakeAudioNode {
  readonly calls: AudioCall[] = [];

  connect(destination: FakeAudioNode): void {
    void destination;
    this.calls.push({ operation: 'connect' });
  }

  disconnect(): void {
    this.calls.push({ operation: 'disconnect' });
  }
}

class FakeGain extends FakeAudioNode {
  readonly gain = new FakeAudioParam();
}

class FakeSource extends FakeAudioNode {
  onended: (() => void) | null = null;
  readonly startedAt: number[] = [];
  readonly stoppedAt: number[] = [];

  start(time: number): void {
    this.startedAt.push(time);
    this.calls.push({ operation: 'start', time });
  }

  stop(time = 0): void {
    this.stoppedAt.push(time);
    this.calls.push({ operation: 'stop', time });
  }

  end(): void {
    this.onended?.();
  }
}

class FakeOscillator extends FakeSource {
  type = 'sine';
  readonly frequency = new FakeAudioParam();
}

class FakeBufferSource extends FakeSource {
  buffer: unknown = null;
  loop = false;
}

class FakeAudioContext {
  state = 'running';
  currentTime = 1;
  readonly destination = new FakeAudioNode();
  onstatechange: (() => void) | null = null;
  readonly sources: FakeSource[] = [];
  readonly gains: FakeGain[] = [];

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  createOscillator(): FakeOscillator {
    const source = new FakeOscillator();
    this.sources.push(source);
    return source;
  }

  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
}

let fakeContext: FakeAudioContext;

function prepareEngine() {
  vi.stubGlobal('AudioContext', class {
    constructor() {
      fakeContext = new FakeAudioContext();
      return fakeContext;
    }
  });
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
  return createSoundEngine();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sound engine mixer execution', () => {
  it('starts and stops a question bed independently of one-shot cues', async () => {
    const engine = prepareEngine();
    await engine.unlock();
    engine.play('question');

    expect(engine.currentBed()).toBe('question');
    expect(fakeContext.sources).toHaveLength(2);
    expect(fakeContext.sources.every((source) => source.startedAt.length === 1)).toBe(true);

    fakeContext.currentTime = 2;
    engine.stopBed();
    expect(fakeContext.sources.every((source) => source.stoppedAt.includes(2.3))).toBe(true);
    expect(engine.currentBed()).toBeNull();
    engine.dispose();
  });

  it('crossfades beds and ignores a repeated bed', async () => {
    const engine = prepareEngine();
    await engine.unlock();
    engine.startBed('question');
    const questionSources = [...fakeContext.sources];
    engine.startBed('question');
    expect(fakeContext.sources).toHaveLength(questionSources.length);

    fakeContext.currentTime = 2;
    engine.startBed('lock');
    expect(engine.currentBed()).toBe('lock');
    expect(questionSources.every((source) => source.stoppedAt.includes(2.3))).toBe(true);
    engine.dispose();
  });

  it('does not duck ticks or beds and ducks a one-shot cue', async () => {
    const engine = prepareEngine();
    await engine.unlock();
    engine.startBed('question');
    const bedGain = fakeContext.gains[1];
    expect(bedGain).toBeDefined();
    engine.play('tick');
    const tickGainCalls = bedGain?.gain.calls.length ?? 0;
    expect(bedGain?.gain.calls.length).toBe(tickGainCalls);
    engine.play('correct');
    expect(bedGain?.gain.calls).toContainEqual({
      operation: 'setValueAtTime',
      time: 1,
    });
    expect(bedGain?.gain.calls).toContainEqual({
      operation: 'linearRampToValueAtTime',
      time: 1.9,
    });
    engine.dispose();
  });
});
