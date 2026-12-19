export type RuleId =
  | 'join_flood'
  | 'join_fail'
  | 'host_signin'
  | 'vote'
  | 'knock'
  | 'player_action';

type Rule = {
  limit: number;
  windowSec: number;
  scope: 'ip' | 'ip_email' | 'user';
  countsOn: 'every_attempt' | 'failures_only';
};

export const ALL_RULE_IDS = Object.freeze([
  'join_flood',
  'join_fail',
  'host_signin',
  'vote',
  'knock',
  'player_action',
] as const satisfies readonly RuleId[]);

export const RULES: Readonly<Record<RuleId, Readonly<Rule>>> = Object.freeze({
  join_flood: Object.freeze({
    limit: 300,
    windowSec: 600,
    scope: 'ip',
    countsOn: 'every_attempt',
  }),
  join_fail: Object.freeze({
    limit: 40,
    windowSec: 600,
    scope: 'ip',
    countsOn: 'failures_only',
  }),
  host_signin: Object.freeze({
    limit: 10,
    windowSec: 900,
    scope: 'ip_email',
    countsOn: 'every_attempt',
  }),
  vote: Object.freeze({
    limit: 20,
    windowSec: 10,
    scope: 'user',
    countsOn: 'every_attempt',
  }),
  knock: Object.freeze({
    limit: 60,
    windowSec: 60,
    scope: 'user',
    countsOn: 'every_attempt',
  }),
  player_action: Object.freeze({
    limit: 30,
    windowSec: 60,
    scope: 'user',
    countsOn: 'every_attempt',
  }),
});

function sanitizePart(part: unknown): string {
  if (typeof part !== 'string' || part.length === 0) return 'unknown';

  const sanitized = Array.from(part, (character) =>
    /^[A-Za-z0-9._:-]$/.test(character) ? character : '_',
  ).join('').slice(0, 128);

  return sanitized || 'unknown';
}

export function ruleKey(parts: readonly string[]): string {
  if (!Array.isArray(parts) || parts.length === 0) return 'unknown';
  return Array.from(parts, sanitizePart).join('|');
}

export function normalizeEmailForKey(email: unknown): string | null {
  if (typeof email !== 'string') return null;

  const normalized = email.trim().toLowerCase();
  return normalized.length === 0 || normalized.length > 254 ? null : normalized;
}
