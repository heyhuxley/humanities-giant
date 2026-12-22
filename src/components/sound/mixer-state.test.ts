import { describe, expect, it } from 'vitest';
import { ALL_CUES, BED_SAFETY_MAX_MS, cueMaxMs } from './cue-map';
import {
  activeCount,
  channelOf,
  expire,
  planBatch,
  planBedStop,
  planEnded,
  planRequest,
  planStopAll,
  type MixerAction,
  type MixerRequest,
  type MixerState,
} from './mixer-state';

function startActions(actions: readonly MixerAction[]) {
  return actions.filter((action) => action.type === 'start');
}

function freezeDeep<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freezeDeep(child);
  return Object.freeze(value);
}

function mulberry32(seed: number): () => number {
  return () => {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

describe('mixer channel assignments', () => {
  it.each([
    ['question', 'bed'],
    ['lock', 'bed'],
    ['correct', 'sting'],
    ['milestone', 'sting'],
    ['win', 'sting'],
    ['wrong', 'sting'],
    ['timeout', 'sting'],
    ['walkaway', 'sting'],
    ['fiftyfifty', 'sting'],
    ['phone', 'sting'],
    ['audience', 'sting'],
    ['coins', 'accent'],
    ['tick', 'tick'],
  ] as const)('maps %s to %s', (cue, channel) => {
    expect(channelOf(cue)).toBe(channel);
  });
});

describe('mixer requests', () => {
  it('preempts the prior sting with a 100 millisecond fade and starts immediately', () => {
    const first = planRequest({}, {
      cue: 'correct',
      nowSec: 4,
      nextId: 1,
    });
    const next = planRequest(first.state, {
      cue: 'wrong',
      nowSec: 5,
      nextId: 2,
    });
    expect(next.actions).toEqual([
      {
        type: 'fadeOut',
        id: 1,
        cue: 'correct',
        channel: 'sting',
        fadeStart: 5,
        stopAt: 5.1,
        fadeOutMs: 100,
      },
      {
        type: 'start',
        id: 2,
        cue: 'wrong',
        channel: 'sting',
        startAt: 5,
        stopAt: 7.5,
        loop: false,
        fadeInMs: 0,
        duck: true,
      },
    ]);
  });

  it.each([
    [0.149, false],
    [0.15, true],
    [0.2, true],
  ])('deduplicates the same sting at %s seconds only when recent', (elapsed, expectedStart) => {
    const first = planRequest({}, { cue: 'phone', nowSec: 8, nextId: 1 });
    const repeated = planRequest(first.state, {
      cue: 'phone',
      nowSec: 8 + elapsed,
      nextId: 2,
    });
    expect(startActions(repeated.actions).length > 0).toBe(expectedStart);
  });

  it('keeps accents independent from stings in both directions', () => {
    const sting = planRequest({}, { cue: 'correct', nowSec: 1, nextId: 1 });
    const accent = planRequest(sting.state, { cue: 'coins', nowSec: 1.1, nextId: 2 });
    expect(accent.actions.map((action) => action.type)).toEqual(['start']);
    const nextSting = planRequest(accent.state, {
      cue: 'wrong',
      nowSec: 1.2,
      nextId: 3,
    });
    expect(nextSting.actions.map((action) => action.type)).toEqual(['fadeOut', 'start']);
    expect(nextSting.state.accent?.cue).toBe('coins');
  });

  it('keeps ticks independent and replaces the previous tick', () => {
    const sting = planRequest({}, { cue: 'correct', nowSec: 1, nextId: 1 });
    const tick = planRequest(sting.state, { cue: 'tick', nowSec: 1.1, nextId: 2 });
    expect(tick.actions.map((action) => action.type)).toEqual(['start']);
    const nextTick = planRequest(tick.state, { cue: 'tick', nowSec: 1.2, nextId: 3 });
    expect(nextTick.actions.map((action) => action.type)).toEqual(['fadeOut', 'start']);
    expect(nextTick.state.sting?.cue).toBe('correct');
  });

  it('crossfades question to lock and ignores the same active bed', () => {
    const question = planRequest({}, { cue: 'question', nowSec: 1, nextId: 1 });
    const lock = planRequest(question.state, { cue: 'lock', nowSec: 2, nextId: 2 });
    expect(lock.actions.map((action) => action.type)).toEqual(['fadeOut', 'start']);
    expect(lock.actions[0]).toMatchObject({ fadeOutMs: 300, fadeStart: 2 });
    expect(lock.actions[1]).toMatchObject({ cue: 'lock', startAt: 2, loop: true });

    const repeated = planRequest(question.state, {
      cue: 'question',
      nowSec: 1.2,
      nextId: 3,
    });
    expect(repeated.actions).toEqual([]);
    expect(repeated.state.bed?.id).toBe(1);
  });

  it('starts a bed after its expected end even if ended was not delivered', () => {
    const bed = planRequest({}, { cue: 'question', nowSec: 2, nextId: 1 });
    const expired = expire(bed.state, 2 + BED_SAFETY_MAX_MS / 1000);
    expect(expired.state.bed).toBeUndefined();
    const restarted = planRequest(expired.state, {
      cue: 'question',
      nowSec: 182,
      nextId: 2,
    });
    expect(startActions(restarted.actions)).toHaveLength(1);
  });

  it('expires a one shot slot whose ended event never arrives, then accepts a request', () => {
    const first = planRequest({}, { cue: 'wrong', nowSec: 0, nextId: 1 });
    const expired = expire(first.state, cueMaxMs.wrong / 1000);
    expect(expired.state.sting).toBeUndefined();
    expect(planRequest(expired.state, {
      cue: 'wrong',
      nowSec: 3,
      nextId: 2,
    }).actions.map((action) => action.type)).toEqual(['start']);
  });

  it('does not change state when an unknown id ends', () => {
    const state = planRequest({}, { cue: 'coins', nowSec: 1, nextId: 1 }).state;
    expect(planEnded(state, 999).state).toEqual(state);
  });

  it.each([
    [['fiftyfifty', 'phone', 'audience'], ['audience']],
    [['milestone', 'coins'], ['milestone', 'coins']],
    [['win'], ['win']],
    [['wrong'], ['wrong']],
  ] as const)('processes batch %j as %j', (cues, expected) => {
    const requests = cues.map((cue) => ({ cue }));
    const batch = planBatch({}, requests, 0, 10);
    expect(startActions(batch.actions).map((action) => action.cue)).toEqual(expected);
  });

  it('plays only the last sting in a batch and preserves the accent delay', () => {
    const batch = planBatch({}, [
      { cue: 'fiftyfifty' },
      { cue: 'phone' },
      { cue: 'audience' },
      { cue: 'coins', delaySec: 0.3 },
    ], 4, 20);
    expect(startActions(batch.actions).map((action) => action.cue)).toEqual([
      'audience',
      'coins',
    ]);
    expect(startActions(batch.actions)[1]).toMatchObject({ startAt: 4.3 });
  });

  it('clears all channels and returns a stop action for every slot', () => {
    const filled = planBatch({}, [
      { cue: 'question' },
      { cue: 'correct' },
      { cue: 'coins' },
      { cue: 'tick' },
    ], 0, 1);
    const stopped = planStopAll(filled.state);
    expect(activeCount(stopped.state)).toBe(0);
    expect(stopped.actions.map((action) => action.type)).toEqual([
      'stop',
      'stop',
      'stop',
      'stop',
    ]);
  });

  it('marks a bed as stopping and clears it only when ended or expired', () => {
    const bed = planRequest({}, { cue: 'question', nowSec: 2, nextId: 1 });
    const stopping = planBedStop(bed.state, 3, 300);
    expect(stopping.state.bed?.stopping).toBe(true);
    expect(stopping.actions).toMatchObject([{
      type: 'fadeOut',
      id: 1,
      fadeStart: 3,
      stopAt: 3.3,
    }]);
    expect(planEnded(stopping.state, 1).state.bed).toBeUndefined();
  });

  it('clamps delay and duration inputs and uses cue maximum when duration is absent', () => {
    const badDelay = planRequest({}, {
      cue: 'correct',
      nowSec: 1,
      delaySec: Number.NaN,
      durationSec: -2,
      nextId: 1,
    });
    expect(badDelay.actions[0]).toMatchObject({ startAt: 1, stopAt: 1 });

    const long = planRequest({}, {
      cue: 'wrong',
      nowSec: 1,
      delaySec: 9,
      durationSec: 999,
      nextId: 2,
    });
    expect(long.actions[0]).toMatchObject({
      startAt: 1 + 2,
      stopAt: 1 + 2 + cueMaxMs.wrong / 1000,
    });

    const missingDuration = planRequest({}, {
      cue: 'correct',
      nowSec: 0,
      nextId: 3,
    });
    expect(missingDuration.actions[0]).toMatchObject({
      stopAt: cueMaxMs.correct / 1000,
    });
  });

  it('returns fresh state and action objects without mutating deeply frozen inputs', () => {
    const input: MixerState = freezeDeep({
      sting: { id: 1, cue: 'wrong', startAt: 0, expectedEndAt: 2.5 },
    });
    const first = planRequest(input, { cue: 'correct', nowSec: 3, nextId: 2 });
    const second = planRequest(input, { cue: 'correct', nowSec: 3, nextId: 2 });
    expect(input.sting?.cue).toBe('wrong');
    expect(first.state).not.toBe(input);
    expect(first.state).not.toBe(second.state);
    expect(first.state.sting).not.toBe(second.state.sting);
    expect(first.actions).not.toBe(second.actions);
    expect(first.actions[0]).not.toBe(second.actions[0]);
  });

  it('keeps every channel bounded through seeded random request, end, expiry, and stop sequences', () => {
    const random = mulberry32(0x10d4);
    let state: MixerState = {};
    let nowSec = 0;
    let nextId = 1;
    let lastStartedId = 0;
    for (let sequence = 0; sequence < 2000; sequence += 1) {
      const requestCount = Math.floor(random() * 40) + 1;
      for (let step = 0; step < requestCount; step += 1) {
        nowSec += random() * 2;
        const choice = Math.floor(random() * 10);
        let result;
        if (choice < 6) {
          const cue = ALL_CUES[Math.floor(random() * ALL_CUES.length)];
          const request: MixerRequest = {
            cue,
            nowSec,
            delaySec: random() * 3,
            durationSec: random() * 12,
            nextId,
          };
          const priorSlot = state[channelOf(cue)];
          result = planRequest(state, request);
          const started = result.actions.some((action) =>
            action.type === 'start' && action.id === nextId,
          );
          if (channelOf(cue) === 'sting' && !started) {
            expect(priorSlot?.cue).toBe(cue);
            expect(nowSec - (priorSlot?.startAt ?? nowSec)).toBeGreaterThanOrEqual(0);
            expect(nowSec - (priorSlot?.startAt ?? nowSec)).toBeLessThan(0.15);
          }
          nextId += 1;
        } else if (choice < 8) {
          result = planEnded(state, Math.floor(random() * nextId));
        } else if (choice === 8) {
          result = expire(state, nowSec);
        } else {
          result = planStopAll(state);
          expect(activeCount(result.state)).toBe(0);
        }
        state = result.state;

        const slots = Object.values(state).filter((slot) => slot !== undefined);
        expect(activeCount(state)).toBeLessThanOrEqual(4);
        expect(new Set(slots.map((slot) => slot.id)).size).toBe(slots.length);
        for (const action of result.actions) {
          if (action.type === 'start') {
            expect(action.id).toBeGreaterThan(lastStartedId);
            lastStartedId = action.id;
            expect(action.stopAt).toBeGreaterThan(action.startAt);
          }
        }
      }
    }
    expect(activeCount(planStopAll(state).state)).toBe(0);
  }, 15_000);
});
