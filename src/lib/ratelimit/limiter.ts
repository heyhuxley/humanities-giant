import 'server-only';

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { createLimiterCore, type Backend, type Limiter } from './limiter-core';
import { RULES, type RuleId } from './rules';

let cachedLimiter: Limiter | null = null;
let disabledLogged = false;

function createBackend(url: string, token: string): Backend {
  const redis = new Redis({ url, token });
  const ratelimiters = new Map<RuleId, Ratelimit>();

  function getRatelimit(rule: RuleId): Ratelimit {
    const cached = ratelimiters.get(rule);
    if (cached) return cached;

    const config = RULES[rule];
    const ratelimit = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(config.limit, `${config.windowSec} s`),
      prefix: `hg:rl:${rule}`,
      analytics: false,
      timeout: 0,
      ephemeralCache: false,
    });
    ratelimiters.set(rule, ratelimit);
    return ratelimit;
  }

  return {
    async limit(rule, identifier) {
      const result = await getRatelimit(rule).limit(identifier);
      return { success: result.success, reset: result.reset };
    },
    async remaining(rule, identifier) {
      const result = await getRatelimit(rule).getRemaining(identifier);
      return { remaining: result.remaining, reset: result.reset };
    },
  };
}

export function getLimiter(): Limiter {
  if (cachedLimiter !== null) return cachedLimiter;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (typeof url !== 'string' || url.trim() === '' || typeof token !== 'string' || token.trim() === '') {
    if (!disabledLogged) {
      console.error('ratelimit_disabled');
      disabledLogged = true;
    }
    cachedLimiter = createLimiterCore({
      backend: null,
      timers: {
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
    });
    return cachedLimiter;
  }

  try {
    const backend = createBackend(url, token);
    cachedLimiter = createLimiterCore({
      backend,
      timers: {
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
    });
  } catch {
    console.error('ratelimit_failed_open');
    cachedLimiter = createLimiterCore({
      backend: null,
      timers: {
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
    });
  }

  return cachedLimiter;
}
