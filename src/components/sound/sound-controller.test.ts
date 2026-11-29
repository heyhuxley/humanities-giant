import { describe, expect, it, vi } from 'vitest';
import {
  addStagePhaseObserverOnce,
  disconnectStagePhaseObserver,
  type StagePhaseObserverState,
} from './sound-controller';

class TestMutationObserver implements MutationObserver {
  disconnectCalls = 0;
  observeCalls = 0;

  constructor(private readonly callback: MutationCallback) {}

  disconnect(): void {
    this.disconnectCalls += 1;
  }

  observe(_target: Node, _options?: MutationObserverInit): void {
    void _target;
    void _options;
  }

  takeRecords(): MutationRecord[] {
    return [];
  }

  notify(): void {
    this.callback([], this);
  }
}

describe('stage phase observer bookkeeping', () => {
  it('does not attach a second observer to the same stage root', () => {
    const root = { getAttribute: () => 'question_active' };
    const state: StagePhaseObserverState = { root: null, observer: null };
    const created: TestMutationObserver[] = [];
    const createObserver = (_root: Pick<Element, 'getAttribute'>, callback: MutationCallback) => {
      const observer = new TestMutationObserver(callback);
      created.push(observer);
      return observer;
    };

    addStagePhaseObserverOnce(state, root, vi.fn(), createObserver);
    addStagePhaseObserverOnce(state, root, vi.fn(), createObserver);

    expect(created).toHaveLength(1);
    expect(created[0].disconnectCalls).toBe(0);
    disconnectStagePhaseObserver(state);
    expect(created[0].disconnectCalls).toBe(1);
  });

  it('disconnects the prior root before observing a replacement', () => {
    const firstRoot = { getAttribute: () => 'question_active' };
    const nextRoot = { getAttribute: () => 'locked' };
    const state: StagePhaseObserverState = { root: null, observer: null };
    const created: TestMutationObserver[] = [];
    const createObserver = (_root: Pick<Element, 'getAttribute'>, callback: MutationCallback) => {
      const observer = new TestMutationObserver(callback);
      created.push(observer);
      return observer;
    };

    addStagePhaseObserverOnce(state, firstRoot, vi.fn(), createObserver);
    addStagePhaseObserverOnce(state, nextRoot, vi.fn(), createObserver);

    expect(created).toHaveLength(2);
    expect(created[0].disconnectCalls).toBe(1);
    disconnectStagePhaseObserver(state);
    expect(created[1].disconnectCalls).toBe(1);
  });
});
