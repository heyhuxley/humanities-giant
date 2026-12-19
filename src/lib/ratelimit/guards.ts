import { toDecision, type Decision, type LimitResult } from './decision';
import { limitedMessage } from './messages';
import type { Limiter } from './limiter-core';
import type { RuleId } from './rules';

export type GuardDeps = { limiter: Limiter; now: () => number };

type GuardResult = { allowed: true } | { allowed: false; message: string };
type CheckMode = 'consume' | 'peek';

const failedOpen: Decision = { allowed: true, failedOpen: true };

function isValidLimitResult(result: unknown): result is Exclude<LimitResult, null> {
  return (
    typeof result === 'object' &&
    result !== null &&
    'success' in result &&
    typeof result.success === 'boolean' &&
    'reset' in result &&
    typeof result.reset === 'number' &&
    Number.isFinite(result.reset)
  );
}

async function check(
  deps: GuardDeps,
  mode: CheckMode,
  rule: RuleId,
  parts: readonly string[],
): Promise<Decision> {
  try {
    const result = mode === 'consume'
      ? await deps.limiter.consume(rule, parts)
      : await deps.limiter.peek(rule, parts);
    if (!isValidLimitResult(result)) {
      console.error('ratelimit_failed_open');
      return failedOpen;
    }
    const decision = toDecision(result, deps.now());
    if (decision.allowed && decision.failedOpen) console.error('ratelimit_failed_open');
    return decision;
  } catch {
    console.error('ratelimit_failed_open');
    return failedOpen;
  }
}

function limited(rule: RuleId, decision: Decision): GuardResult {
  return decision.allowed
    ? { allowed: true }
    : { allowed: false, message: limitedMessage(rule, decision.retryAfterSec) };
}

export async function guardJoinBefore(deps: GuardDeps, ip: string): Promise<GuardResult> {
  if (ip === 'unknown') {
    console.error('ratelimit_no_ip');
    return { allowed: true };
  }

  const floodDecision = await check(deps, 'consume', 'join_flood', [ip]);
  if (!floodDecision.allowed) return limited('join_flood', floodDecision);

  const failureDecision = await check(deps, 'peek', 'join_fail', [ip]);
  return limited('join_fail', failureDecision);
}

export async function recordJoinFailure(deps: GuardDeps, ip: string): Promise<void> {
  if (ip === 'unknown') return;
  try {
    const result = await deps.limiter.consume('join_fail', [ip]);
    if (!isValidLimitResult(result)) console.error('ratelimit_failed_open');
  } catch {
    console.error('ratelimit_failed_open');
  }
}

export async function guardHostSignIn(
  deps: GuardDeps,
  ip: string,
  emailHash: string | null,
): Promise<GuardResult> {
  const keyEmail = emailHash === null ? 'noemail' : emailHash;
  const decision = await check(deps, 'consume', 'host_signin', [ip, keyEmail]);
  return limited('host_signin', decision);
}

export async function guardUser(
  deps: GuardDeps,
  rule: 'vote' | 'knock' | 'player_action',
  userId: string,
): Promise<GuardResult> {
  if (typeof userId !== 'string' || userId.length === 0) return { allowed: true };
  const decision = await check(deps, 'consume', rule, [userId]);
  return limited(rule, decision);
}
