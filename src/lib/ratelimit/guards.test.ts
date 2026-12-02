import { afterEach, describe, expect, it, vi } from 'vitest';
import { guardHostSignIn, guardJoinBefore, guardUser, recordJoinFailure } from './guards';
import { limitedMessage } from './messages';
import type { Limiter } from './limiter-core';
import type { RuleId } from './rules';
import type { LimitResult } from './decision';

type Mode = 'consume' | 'peek';
type RecordedCall = { rule: RuleId; parts: readonly string[]; mode: Mode };
type ScriptedResult = LimitResult | 'throw';

function stubLimiter(results: ScriptedResult[] = []) {
  const calls: RecordedCall[] = [];

  async function next(rule: RuleId, parts: readonly string[], mode: Mode): Promise<LimitResult> {
    calls.push({ rule, parts: [...parts], mode });
    const scripted = results.shift();
    const result = scripted === undefined ? { success: true, reset: 5000 } : scripted;
    if (result === 'throw') throw new Error('private limiter failure');
    return result;
  }

  const limiter: Limiter = {
    consume: (rule, parts) => next(rule, parts, 'consume'),
    peek: (rule, parts) => next(rule, parts, 'peek'),
  };
  return { calls, limiter };
}

const now = 1000;
const depsFor = (limiter: Limiter) => ({ limiter, now: () => now });

afterEach(() => vi.restoreAllMocks());

describe('rate limit guards', () => {
  it('allows join when flood consumption and failure peek both pass', async () => {
    const stub = stubLimiter([
      { success: true, reset: 2000 },
      { success: true, reset: 3000 },
    ]);

    await expect(guardJoinBefore(depsFor(stub.limiter), '198.51.100.31'))
      .resolves.toEqual({ allowed: true });
    expect(stub.calls).toEqual([
      { rule: 'join_flood', parts: ['198.51.100.31'], mode: 'consume' },
      { rule: 'join_fail', parts: ['198.51.100.31'], mode: 'peek' },
    ]);
  });

  it('stops after a blocked join flood consume', async () => {
    const stub = stubLimiter([{ success: false, reset: 12_000 }]);

    await expect(guardJoinBefore(depsFor(stub.limiter), '198.51.100.32'))
      .resolves.toEqual({
        allowed: false,
        message: limitedMessage('join_flood', 11),
      });
    expect(stub.calls).toEqual([
      { rule: 'join_flood', parts: ['198.51.100.32'], mode: 'consume' },
    ]);
  });

  it('returns the join failure message when the peek is blocked', async () => {
    const stub = stubLimiter([
      { success: true, reset: 2000 },
      { success: false, reset: 12_000 },
    ]);

    await expect(guardJoinBefore(depsFor(stub.limiter), '198.51.100.33'))
      .resolves.toEqual({
        allowed: false,
        message: limitedMessage('join_fail', 11),
      });
    expect(stub.calls.map((call) => call.mode)).toEqual(['consume', 'peek']);
  });

  it('fails open for unavailable join limit results and writes a fixed label', async () => {
    const stub = stubLimiter([null, null]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardJoinBefore(depsFor(stub.limiter), '198.51.100.34'))
      .resolves.toEqual({ allowed: true });
    expect(log.mock.calls).toEqual([
      ['ratelimit_failed_open'],
      ['ratelimit_failed_open'],
    ]);
  });

  it('fails open and logs a fixed label for malformed limiter results', async () => {
    const malformed = { success: true, reset: 5000 };
    Reflect.set(malformed, 'success', 'yes');
    const stub = stubLimiter([malformed]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardUser(depsFor(stub.limiter), 'vote', 'user-private-494'))
      .resolves.toEqual({ allowed: true });
    expect(log.mock.calls).toEqual([['ratelimit_failed_open']]);
  });

  it('skips both join rules for an unknown address and logs only its fixed label', async () => {
    const stub = stubLimiter();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardJoinBefore(depsFor(stub.limiter), 'unknown'))
      .resolves.toEqual({ allowed: true });
    expect(stub.calls).toEqual([]);
    expect(log.mock.calls).toEqual([['ratelimit_no_ip']]);
  });

  it('records a join failure using only the address and skips unknown addresses', async () => {
    const stub = stubLimiter([{ success: true, reset: 5000 }]);
    await recordJoinFailure(depsFor(stub.limiter), '198.51.100.35');
    await recordJoinFailure(depsFor(stub.limiter), 'unknown');

    expect(stub.calls).toEqual([
      { rule: 'join_fail', parts: ['198.51.100.35'], mode: 'consume' },
    ]);
  });

  it('swallows a throwing join failure limiter and logs a fixed label', async () => {
    const stub = stubLimiter(['throw']);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(recordJoinFailure(depsFor(stub.limiter), '198.51.100.36'))
      .resolves.toBeUndefined();
    expect(log.mock.calls).toEqual([['ratelimit_failed_open']]);
  });

  it('logs a fixed label when recording a join failure returns unavailable', async () => {
    const stub = stubLimiter([null]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await recordJoinFailure(depsFor(stub.limiter), '198.51.100.36');
    expect(log.mock.calls).toEqual([['ratelimit_failed_open']]);
  });

  it('uses the IP and email hash as the exact host sign-in key', async () => {
    const stub = stubLimiter([{ success: true, reset: 5000 }]);

    await expect(guardHostSignIn(
      depsFor(stub.limiter),
      '198.51.100.37',
      'hash-private-381',
    )).resolves.toEqual({ allowed: true });
    expect(stub.calls).toEqual([
      {
        rule: 'host_signin',
        parts: ['198.51.100.37', 'hash-private-381'],
        mode: 'consume',
      },
    ]);
  });

  it('uses noemail when the host email hash is null', async () => {
    const stub = stubLimiter([{ success: true, reset: 5000 }]);

    await guardHostSignIn(depsFor(stub.limiter), '198.51.100.38', null);
    expect(stub.calls[0]).toEqual({
      rule: 'host_signin',
      parts: ['198.51.100.38', 'noemail'],
      mode: 'consume',
    });
  });

  it('blocks host sign in with the computed retry message', async () => {
    const stub = stubLimiter([{ success: false, reset: 12_000 }]);

    await expect(guardHostSignIn(
      depsFor(stub.limiter),
      '198.51.100.39',
      'hash-private-382',
    )).resolves.toEqual({
      allowed: false,
      message: limitedMessage('host_signin', 11),
    });
  });

  it('fails open when host sign-in limiting is unavailable', async () => {
    const stub = stubLimiter([null]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardHostSignIn(
      depsFor(stub.limiter),
      '198.51.100.40',
      null,
    )).resolves.toEqual({ allowed: true });
    expect(log.mock.calls).toEqual([['ratelimit_failed_open']]);
  });

  it.each(['vote', 'knock', 'player_action'] as const)(
    'uses the exact user key for %s and allows it',
    async (rule) => {
      const stub = stubLimiter([{ success: true, reset: 5000 }]);

      await expect(guardUser(depsFor(stub.limiter), rule, 'user-private-491'))
        .resolves.toEqual({ allowed: true });
      expect(stub.calls).toEqual([
        { rule, parts: ['user-private-491'], mode: 'consume' },
      ]);
    },
  );

  it.each(['vote', 'knock', 'player_action'] as const)(
    'blocks %s with its retry message',
    async (rule) => {
      const stub = stubLimiter([{ success: false, reset: 12_000 }]);

      await expect(guardUser(depsFor(stub.limiter), rule, 'user-private-492'))
        .resolves.toEqual({
          allowed: false,
          message: limitedMessage(rule, 11),
        });
    },
  );

  it('fails open for unavailable user rules and leaves empty identifiers uncounted', async () => {
    const stub = stubLimiter([null]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardUser(depsFor(stub.limiter), 'vote', 'user-private-493'))
      .resolves.toEqual({ allowed: true });
    await expect(guardUser(depsFor(stub.limiter), 'vote', ''))
      .resolves.toEqual({ allowed: true });
    expect(stub.calls).toEqual([
      { rule: 'vote', parts: ['user-private-493'], mode: 'consume' },
    ]);
    expect(log.mock.calls).toEqual([['ratelimit_failed_open']]);
  });

  it('never throws when a limiter throws and logs no sensitive input', async () => {
    const ip = '198.51.100.77';
    const email = 'private-email-777@example.invalid';
    const hash = 'private-hash-777';
    const userId = 'private-user-777';
    const stub = stubLimiter(['throw', 'throw', 'throw', 'throw']);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(guardJoinBefore(depsFor(stub.limiter), ip))
      .resolves.toEqual({ allowed: true });
    await expect(guardHostSignIn(depsFor(stub.limiter), ip, hash))
      .resolves.toEqual({ allowed: true });
    await expect(guardUser(depsFor(stub.limiter), 'vote', userId))
      .resolves.toEqual({ allowed: true });
    await expect(recordJoinFailure(depsFor(stub.limiter), ip)).resolves.toBeUndefined();

    const output = JSON.stringify(log.mock.calls);
    for (const secret of [ip, email, hash, userId]) {
      expect(output).not.toContain(secret);
    }
    expect(log.mock.calls).toEqual([
      ['ratelimit_failed_open'],
      ['ratelimit_failed_open'],
      ['ratelimit_failed_open'],
      ['ratelimit_failed_open'],
    ]);
  });
});
