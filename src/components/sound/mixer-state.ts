import {
  BED_FADE_IN_MS,
  BED_FADE_OUT_MS,
  BED_SAFETY_MAX_MS,
  cueMaxMs,
  isBedCue,
  type CueName,
} from './cue-map';
import {
  MAX_CUE_DELAY_MS,
  planBedStart,
  planBedStop as planFadeOut,
  shouldDuck,
} from './engine-math';

export type MixerChannel = 'bed' | 'sting' | 'accent' | 'tick';

export type MixerSlot = Readonly<{
  id: number;
  cue: CueName;
  startAt: number;
  expectedEndAt: number;
  stopping?: true;
}>;

export type MixerState = Readonly<Partial<Record<MixerChannel, MixerSlot>>>;

export type MixerRequest = Readonly<{
  cue: CueName;
  nowSec: number;
  delaySec?: number;
  durationSec?: number;
  nextId: number;
}>;

export type MixerBatchRequest = Readonly<{
  cue: CueName;
  delaySec?: number;
  durationSec?: number;
}>;

export type StartAction = Readonly<{
  type: 'start';
  id: number;
  cue: CueName;
  channel: MixerChannel;
  startAt: number;
  stopAt: number;
  loop: boolean;
  fadeInMs: number;
  duck: boolean;
}>;

export type FadeOutAction = Readonly<{
  type: 'fadeOut';
  id: number;
  cue: CueName;
  channel: MixerChannel;
  fadeStart: number;
  stopAt: number;
  fadeOutMs: number;
}>;

export type StopAction = Readonly<{
  type: 'stop';
  id: number;
  cue: CueName;
  channel: MixerChannel;
}>;

export type MixerAction = StartAction | FadeOutAction | StopAction;

export type MixerResult = Readonly<{
  state: MixerState;
  actions: readonly MixerAction[];
}>;

const CHANNELS: readonly MixerChannel[] = Object.freeze([
  'bed',
  'sting',
  'accent',
  'tick',
]);

export function channelOf(cue: CueName): MixerChannel {
  if (isBedCue(cue)) return 'bed';
  if (cue === 'tick') return 'tick';
  if (cue === 'coins') return 'accent';
  return 'sting';
}

function finiteTime(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function maximumDurationSec(cue: CueName): number {
  if (isBedCue(cue)) return BED_SAFETY_MAX_MS / 1000;
  return cueMaxMs[cue] / 1000;
}

function copyState(state: MixerState): Partial<Record<MixerChannel, MixerSlot>> {
  const copied: Partial<Record<MixerChannel, MixerSlot>> = {};
  for (const channel of CHANNELS) {
    const slot = state[channel];
    if (slot !== undefined) copied[channel] = { ...slot };
  }
  return copied;
}

function fadeAction(
  slot: MixerSlot,
  channel: MixerChannel,
  fadeOutMs: number,
  fadeStart: number,
): FadeOutAction {
  const timing = planFadeOut(fadeStart, fadeOutMs);
  return {
    type: 'fadeOut',
    id: slot.id,
    cue: slot.cue,
    channel,
    fadeStart: timing.fadeStart,
    stopAt: Math.min(timing.stopAt, slot.expectedEndAt),
    fadeOutMs,
  };
}

export function expire(state: MixerState, nowSec: number): MixerResult {
  const now = finiteTime(nowSec);
  const next = copyState(state);
  for (const channel of CHANNELS) {
    const slot = next[channel];
    if (slot !== undefined && slot.expectedEndAt <= now) delete next[channel];
  }
  return { state: next, actions: [] };
}

export function planRequest(state: MixerState, request: MixerRequest): MixerResult {
  const now = finiteTime(request.nowSec);
  const expired = expire(state, now);
  const next = copyState(expired.state);
  const channel = channelOf(request.cue);
  const current = next[channel];
  const delayMs = Number.isFinite(request.delaySec)
    ? Math.min(MAX_CUE_DELAY_MS, Math.max(0, (request.delaySec ?? 0) * 1000))
    : 0;
  const startAt = now + delayMs / 1000;
  const actions: MixerAction[] = [];

  if (channel === 'sting' && current?.cue === request.cue) {
    const elapsed = now - current.startAt;
    if (elapsed >= 0 && elapsed < 0.15) {
      return { state: next, actions };
    }
  }

  if (current !== undefined) {
    if (
      channel === 'bed' &&
      current.cue === request.cue &&
      current.stopping !== true
    ) {
      return { state: next, actions };
    }
    const fadeOutMs = channel === 'bed' ? BED_FADE_OUT_MS : 100;
    const fadeStart = channel === 'bed' ? startAt : now;
    actions.push(fadeAction(current, channel, fadeOutMs, fadeStart));
  }

  const bed = channel === 'bed';
  const bedTiming = bed ? planBedStart(startAt) : null;
  const maximumDuration = maximumDurationSec(request.cue);
  const suppliedDuration = request.durationSec;
  const durationSec = suppliedDuration === undefined
    ? maximumDuration
    : Number.isFinite(suppliedDuration)
      ? Math.min(maximumDuration, Math.max(0, suppliedDuration))
      : 0;
  const stopAt = bed
    ? bedTiming?.safetyStopAt ?? startAt + maximumDuration
    : startAt + durationSec;
  const slot: MixerSlot = {
    id: request.nextId,
    cue: request.cue,
    startAt,
    expectedEndAt: stopAt,
  };
  next[channel] = slot;
  actions.push({
    type: 'start',
    id: request.nextId,
    cue: request.cue,
    channel,
    startAt,
    stopAt,
    loop: bed,
    fadeInMs: bed ? BED_FADE_IN_MS : 0,
    duck: shouldDuck(request.cue),
  });
  return { state: next, actions };
}

export function planBatch(
  state: MixerState,
  requests: readonly MixerBatchRequest[],
  nowSec: number,
  firstId: number,
): MixerResult {
  let nextState: MixerState = expire(state, nowSec).state;
  const actions: MixerAction[] = [];
  let lastStingIndex = -1;
  requests.forEach((request, index) => {
    if (channelOf(request.cue) === 'sting') lastStingIndex = index;
  });

  let batchNextId = firstId;
  requests.forEach((request, index) => {
    if (channelOf(request.cue) === 'sting' && index !== lastStingIndex) return;
    const result = planRequest(nextState, {
      ...request,
      nowSec,
      nextId: batchNextId,
    });
    nextState = result.state;
    actions.push(...result.actions);
    if (result.actions.some((action) => action.type === 'start')) {
      batchNextId += 1;
    }
  });
  return { state: nextState, actions };
}

export function planEnded(state: MixerState, id: number): MixerResult {
  const next = copyState(state);
  for (const channel of CHANNELS) {
    if (next[channel]?.id === id) delete next[channel];
  }
  return { state: next, actions: [] };
}

export function planBedStop(
  state: MixerState,
  nowSec: number,
  fadeOutMs: number,
): MixerResult {
  const expired = expire(state, nowSec);
  const next = copyState(expired.state);
  const slot = next.bed;
  if (slot === undefined || slot.stopping === true) {
    return { state: next, actions: [] };
  }
  const safeFadeMs = Number.isFinite(fadeOutMs) ? Math.max(0, fadeOutMs) : 0;
  next.bed = { ...slot, stopping: true };
  return {
    state: next,
    actions: [fadeAction(slot, 'bed', safeFadeMs, finiteTime(nowSec))],
  };
}

export function planStopAll(state: MixerState): MixerResult {
  const actions: StopAction[] = [];
  for (const channel of CHANNELS) {
    const slot = state[channel];
    if (slot !== undefined) {
      actions.push({ type: 'stop', id: slot.id, cue: slot.cue, channel });
    }
  }
  return { state: {}, actions };
}

export function activeCount(state: MixerState): number {
  return CHANNELS.reduce((count, channel) =>
    count + (state[channel] === undefined ? 0 : 1), 0);
}
