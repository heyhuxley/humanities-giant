import { describe, expect, it } from 'vitest';
import { toDecision } from './decision';

describe('rate limit decisions', () => {
  it('fails open only when the limiter result is unavailable', () => {
    expect(toDecision(null, 1000)).toEqual({ allowed: true, failedOpen: true });
    expect(toDecision({ success: true, reset: 1000 }, 1000))
      .toEqual({ allowed: true, failedOpen: false });
  });

  it('computes a minimum one second wait for failed results', () => {
    expect(toDecision({ success: false, reset: 5000 }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 4 });
    expect(toDecision({ success: false, reset: 1000 }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 1 });
    expect(toDecision({ success: false, reset: 500 }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 1 });
  });

  it('rounds fractional seconds up and clamps long waits', () => {
    expect(toDecision({ success: false, reset: 2001 }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 2 });
    expect(toDecision({ success: false, reset: 10_000_000 }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 3600 });
  });

  it('uses a 60 second fallback for non-finite timestamps', () => {
    expect(toDecision({ success: false, reset: Number.NaN }, 1000))
      .toEqual({ allowed: false, retryAfterSec: 60 });
    expect(toDecision({ success: false, reset: 1000 }, Number.POSITIVE_INFINITY))
      .toEqual({ allowed: false, retryAfterSec: 60 });
  });
});
