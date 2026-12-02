import { type LimitResult } from './decision';
import { ruleKey, type RuleId } from './rules';

export type Backend = {
  limit(rule: RuleId, identifier: string): Promise<{ success: boolean; reset: number }>;
  remaining(rule: RuleId, identifier: string): Promise<{ remaining: number; reset: number }>;
};

export type Limiter = {
  consume(rule: RuleId, parts: readonly string[]): Promise<LimitResult>;
  peek(rule: RuleId, parts: readonly string[]): Promise<LimitResult>;
};

type Timers = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

function mapLimitResult(result: unknown): LimitResult {
  if (
    typeof result !== 'object' ||
    result === null ||
    !('success' in result) ||
    !('reset' in result) ||
    typeof result.success !== 'boolean' ||
    typeof result.reset !== 'number' ||
    !Number.isFinite(result.reset)
  ) {
    return null;
  }

  return { success: result.success, reset: result.reset };
}

function mapRemainingResult(result: unknown): LimitResult {
  if (
    typeof result !== 'object' ||
    result === null ||
    !('remaining' in result) ||
    !('reset' in result) ||
    typeof result.remaining !== 'number' ||
    !Number.isFinite(result.remaining) ||
    typeof result.reset !== 'number' ||
    !Number.isFinite(result.reset)
  ) {
    return null;
  }

  return { success: result.remaining > 0, reset: result.reset };
}

export function createLimiterCore(deps: {
  backend: Backend | null;
  timeoutMs?: number;
  timers: Timers;
}): Limiter {
  const timeoutMs = deps.timeoutMs ?? 700;

  function run(
    request: () => Promise<unknown>,
    mapResult: (result: unknown) => LimitResult,
  ): Promise<LimitResult> {
    if (deps.backend === null) return Promise.resolve(null);

    return new Promise((resolve) => {
      let settled = false;
      let timerHandle: unknown;

      try {
        timerHandle = deps.timers.setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve(null);
        }, timeoutMs);
      } catch {
        resolve(null);
        return;
      }

      const finish = (result: unknown): void => {
        if (settled) return;
        settled = true;
        try {
          deps.timers.clearTimeout(timerHandle);
        } catch {
          // A timer cleanup failure must not change the fail-open result.
        }
        try {
          resolve(mapResult(result));
        } catch {
          resolve(null);
        }
      };

      const fail = (): void => {
        if (settled) return;
        settled = true;
        try {
          deps.timers.clearTimeout(timerHandle);
        } catch {
          // A timer cleanup failure must not change the fail-open result.
        }
        resolve(null);
      };

      Promise.resolve().then(request).then(finish, fail);
    });
  }

  return {
    consume(rule, parts) {
      if (deps.backend === null) return Promise.resolve(null);
      const identifier = ruleKey(parts);
      return run(() => deps.backend!.limit(rule, identifier), mapLimitResult);
    },
    peek(rule, parts) {
      if (deps.backend === null) return Promise.resolve(null);
      const identifier = ruleKey(parts);
      return run(() => deps.backend!.remaining(rule, identifier), mapRemainingResult);
    },
  };
}
