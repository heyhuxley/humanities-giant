export type LimitResult = { success: boolean; reset: number } | null;

export type Decision =
  | { allowed: true; failedOpen: boolean }
  | { allowed: false; retryAfterSec: number };

export function toDecision(result: LimitResult, nowMs: number): Decision {
  if (result === null) return { allowed: true, failedOpen: true };
  if (result.success) return { allowed: true, failedOpen: false };
  if (!Number.isFinite(result.reset) || !Number.isFinite(nowMs)) {
    return { allowed: false, retryAfterSec: 60 };
  }

  const retryAfterSec = Math.min(
    3600,
    Math.max(1, Math.ceil((result.reset - nowMs) / 1000)),
  );
  return { allowed: false, retryAfterSec };
}
