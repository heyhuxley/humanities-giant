import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLimiterCore, type Backend } from './limiter-core';
import { ruleKey } from './rules';

function fakeTimers() {
  const pending = new Map<number, () => void>();
  const cleared: number[] = [];
  const durations: number[] = [];
  let nextId = 0;

  return {
    pending,
    cleared,
    durations,
    timers: {
      setTimeout(fn: () => void, ms: number): unknown {
        const id = nextId++;
        pending.set(id, fn);
        durations.push(ms);
        return id;
      },
      clearTimeout(handle: unknown): void {
        if (typeof handle !== 'number') return;
        cleared.push(handle);
        pending.delete(handle);
      },
    },
    fireAll(): void {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach((callback) => callback());
    },
  };
}

afterEach(() => vi.restoreAllMocks());

describe('createLimiterCore', () => {
  it('maps consume success and failure while preserving reset', async () => {
    const backend: Backend = {
      limit: vi.fn()
        .mockResolvedValueOnce({ success: true, reset: 1234 })
        .mockResolvedValueOnce({ success: false, reset: 5678 }),
      remaining: vi.fn(),
    };
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend, timers: timers.timers });

    await expect(limiter.consume('join_flood', ['client-ip']))
      .resolves.toEqual({ success: true, reset: 1234 });
    await expect(limiter.consume('join_flood', ['client-ip']))
      .resolves.toEqual({ success: false, reset: 5678 });
    expect(timers.pending.size).toBe(0);
    expect(timers.cleared).toHaveLength(2);
  });

  it.each([
    [0, false],
    [1, true],
    [5, true],
    [-1, false],
  ])('maps peek remaining %s to success %s', async (remaining, success) => {
    const backend: Backend = {
      limit: vi.fn(),
      remaining: vi.fn().mockResolvedValue({ remaining, reset: 9876 }),
    };
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend, timers: timers.timers });

    await expect(limiter.peek('join_fail', ['client-ip']))
      .resolves.toEqual({ success, reset: 9876 });
    expect(timers.pending.size).toBe(0);
  });

  it('uses the rule key as the backend identifier', async () => {
    const backend: Backend = {
      limit: vi.fn().mockResolvedValue({ success: true, reset: 42 }),
      remaining: vi.fn().mockResolvedValue({ remaining: 3, reset: 43 }),
    };
    const limiter = createLimiterCore({ backend, timers: fakeTimers().timers });
    const parts = ['a b', 'x|y'];

    await limiter.consume('host_signin', parts);
    await limiter.peek('host_signin', parts);

    expect(backend.limit).toHaveBeenCalledWith('host_signin', ruleKey(parts));
    expect(backend.remaining).toHaveBeenCalledWith('host_signin', ruleKey(parts));
  });

  it('fails open when the backend throws or rejects', async () => {
    const backend: Backend = {
      limit: () => {
        throw new Error('private backend detail');
      },
      remaining: () => Promise.reject(new Error('private backend detail')),
    };
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend, timers: timers.timers });

    await expect(limiter.consume('join_flood', ['client-ip'])).resolves.toBeNull();
    await expect(limiter.peek('join_fail', ['client-ip'])).resolves.toBeNull();
    expect(timers.pending.size).toBe(0);
  });

  it('returns null when the backend does not settle before the injected timeout', async () => {
    const backend: Backend = {
      limit: () => new Promise(() => undefined),
      remaining: vi.fn(),
    };
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend, timeoutMs: 25, timers: timers.timers });
    const result = limiter.consume('vote', ['user']);

    expect(timers.durations).toEqual([25]);
    expect(timers.pending.size).toBe(1);
    timers.fireAll();
    await expect(result).resolves.toBeNull();
    expect(timers.pending.size).toBe(0);
  });

  it('uses the default timeout and clears it when the backend settles first', async () => {
    const backend: Backend = {
      limit: vi.fn().mockResolvedValue({ success: true, reset: 987 }),
      remaining: vi.fn(),
    };
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend, timers: timers.timers });

    await expect(limiter.consume('vote', ['user']))
      .resolves.toEqual({ success: true, reset: 987 });
    expect(timers.durations).toEqual([700]);
    expect(timers.pending.size).toBe(0);
    expect(timers.cleared).toHaveLength(1);
  });

  it('fails open for malformed backend results', async () => {
    const malformedLimit = { success: true, reset: 1000 };
    Reflect.set(malformedLimit, 'success', 'yes');
    const malformedReset = { success: true, reset: 1000 };
    Reflect.set(malformedReset, 'reset', Number.POSITIVE_INFINITY);
    const malformedRemaining = { remaining: 1, reset: 1000 };
    Reflect.set(malformedRemaining, 'remaining', Number.NaN);
    const throwingResult = { success: true, reset: 1000 };
    Object.defineProperty(throwingResult, 'success', {
      get() {
        throw new Error('private malformed result');
      },
    });
    const backend: Backend = {
      limit: vi.fn()
        .mockResolvedValueOnce(malformedLimit)
        .mockResolvedValueOnce(malformedReset)
        .mockResolvedValueOnce(throwingResult),
      remaining: vi.fn()
        .mockResolvedValueOnce(malformedRemaining)
        .mockResolvedValueOnce({ remaining: 1, reset: Number.NaN }),
    };
    const limiter = createLimiterCore({ backend, timers: fakeTimers().timers });

    await expect(limiter.consume('vote', ['user'])).resolves.toBeNull();
    await expect(limiter.consume('vote', ['user'])).resolves.toBeNull();
    await expect(limiter.consume('vote', ['user'])).resolves.toBeNull();
    await expect(limiter.peek('vote', ['user'])).resolves.toBeNull();
    await expect(limiter.peek('vote', ['user'])).resolves.toBeNull();
  });

  it('returns null for a null backend without creating a timer', async () => {
    const timers = fakeTimers();
    const limiter = createLimiterCore({ backend: null, timers: timers.timers });

    await expect(limiter.consume('vote', ['user'])).resolves.toBeNull();
    await expect(limiter.peek('vote', ['user'])).resolves.toBeNull();
    expect(timers.pending.size).toBe(0);
  });

  it('does not write to the console', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const limiter = createLimiterCore({ backend: null, timers: fakeTimers().timers });

    await limiter.consume('vote', ['user']);
    await limiter.peek('vote', ['user']);

    expect(error).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});
