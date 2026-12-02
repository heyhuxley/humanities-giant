import type { RuleId } from './rules';

export function formatWait(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 1) return 'a moment';

  const roundedSeconds = Math.ceil(seconds);
  if (roundedSeconds <= 10) return 'a few seconds';
  if (roundedSeconds <= 59) return `about ${roundedSeconds} seconds`;

  const minutes = Math.min(60, Math.ceil(roundedSeconds / 60));
  return minutes === 1 ? 'about 1 minute' : `about ${minutes} minutes`;
}

export function limitedMessage(rule: RuleId, retryAfterSec: number): string {
  const wait = formatWait(retryAfterSec);

  switch (rule) {
    case 'join_flood':
    case 'join_fail':
      return `Too many attempts from this network. Try again in ${wait}.`;
    case 'host_signin':
      return `Too many sign-in attempts. Try again in ${wait}.`;
    case 'vote':
    case 'player_action':
      return `You're going too fast. Wait ${wait} and try again.`;
    case 'knock':
      return '';
  }
}
