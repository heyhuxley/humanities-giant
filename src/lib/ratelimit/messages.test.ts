import { describe, expect, it } from 'vitest';
import { formatWait, limitedMessage } from './messages';
import { ALL_RULE_IDS } from './rules';

describe('rate limit messages', () => {
  it('formats approximate waits and clamps long durations', () => {
    expect(formatWait(Number.NaN)).toBe('a moment');
    expect(formatWait(0)).toBe('a moment');
    expect(formatWait(0.5)).toBe('a moment');
    expect(formatWait(1)).toBe('a few seconds');
    expect(formatWait(10)).toBe('a few seconds');
    expect(formatWait(11)).toBe('about 11 seconds');
    expect(formatWait(59)).toBe('about 59 seconds');
    expect(formatWait(60)).toBe('about 1 minute');
    expect(formatWait(61)).toBe('about 2 minutes');
    expect(formatWait(3600)).toBe('about 60 minutes');
    expect(formatWait(100_000)).toBe('about 60 minutes');
  });

  it('uses the fixed friendly wording for each rule', () => {
    expect(limitedMessage('join_flood', 5))
      .toBe('Too many attempts from this network. Try again in a few seconds.');
    expect(limitedMessage('join_fail', 11))
      .toBe('Too many attempts from this network. Try again in about 11 seconds.');
    expect(limitedMessage('host_signin', 60))
      .toBe('Too many sign-in attempts. Try again in about 1 minute.');
    expect(limitedMessage('vote', 61))
      .toBe("You're going too fast. Wait about 2 minutes and try again.");
    expect(limitedMessage('player_action', 3600))
      .toBe("You're going too fast. Wait about 60 minutes and try again.");
    expect(limitedMessage('knock', 10)).toBe('');
  });

  it('never exposes a long digit run, an IP, a limit, or Redis', () => {
    const messages = ALL_RULE_IDS.flatMap((rule) =>
      [1, 10, 11, 59, 60, 61, 3600, 100_000].map((wait) =>
        limitedMessage(rule, wait),
      ),
    );

    for (const message of messages) {
      expect(message).not.toMatch(/\d{3,}/);
      expect(message).not.toMatch(/\b(?:IP|limit|redis)\b/i);
    }
    expect(messages.filter((message) => message === '')).toHaveLength(8);
  });
});
