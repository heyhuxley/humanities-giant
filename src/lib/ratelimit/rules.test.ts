import { describe, expect, it } from 'vitest';
import { ALL_RULE_IDS, normalizeEmailForKey, RULES, ruleKey, type RuleId } from './rules';

describe('rate limit rules', () => {
  it('exports the exact policy values from the specification', () => {
    expect(RULES).toEqual({
      join_flood: { limit: 300, windowSec: 600, scope: 'ip', countsOn: 'every_attempt' },
      join_fail: { limit: 40, windowSec: 600, scope: 'ip', countsOn: 'failures_only' },
      host_signin: { limit: 10, windowSec: 900, scope: 'ip_email', countsOn: 'every_attempt' },
      vote: { limit: 20, windowSec: 10, scope: 'user', countsOn: 'every_attempt' },
      knock: { limit: 60, windowSec: 60, scope: 'user', countsOn: 'every_attempt' },
      player_action: { limit: 30, windowSec: 60, scope: 'user', countsOn: 'every_attempt' },
    });
  });

  it('freezes the record, every entry, and the rule id list', () => {
    expect(Object.isFrozen(RULES)).toBe(true);
    expect(ALL_RULE_IDS.every((id) => Object.isFrozen(RULES[id]))).toBe(true);
    expect(Object.isFrozen(ALL_RULE_IDS)).toBe(true);

    function assignEntry(entry: { limit: number }): void {
      'use strict';
      entry.limit = 0;
    }
    function assignRule(
      rules: Partial<Record<RuleId, (typeof RULES)[RuleId]>>,
    ): void {
      'use strict';
      rules.join_flood = RULES.join_flood;
    }

    expect(() => assignEntry(RULES.join_flood)).toThrow(TypeError);
    expect(() => assignRule(RULES)).toThrow(TypeError);
  });

  it('lists each rule id exactly once', () => {
    expect(ALL_RULE_IDS).toHaveLength(6);
    expect(new Set(ALL_RULE_IDS).size).toBe(6);
    expect([...ALL_RULE_IDS].sort()).toEqual(Object.keys(RULES).sort());
  });

  it('sanitizes and bounds each key part', () => {
    expect(ruleKey(['host', 'user:123'])).toBe('host|user:123');
    expect(ruleKey(['a b', 'x|y', 'line\nbreak'])).toBe('a_b|x_y|line_break');
    expect(ruleKey(['é😀'])).toBe('__');
    expect(ruleKey(['x'.repeat(140)])).toBe('x'.repeat(128));
    expect(ruleKey([])).toBe('unknown');
    expect(ruleKey(['', 'player'])).toBe('unknown|player');

    for (const key of [
      ruleKey(['host', 'user:123']),
      ruleKey(['a b', 'x|y', 'line\nbreak']),
      ruleKey(['é😀']),
      ruleKey(['x'.repeat(140)]),
      ruleKey([]),
      ruleKey(['', 'player']),
    ]) {
      expect(key).not.toBe('');
      expect(key).toMatch(/^[A-Za-z0-9._:|\-]+$/);
    }
  });

  it('normalizes only nonempty email strings no longer than 254 characters', () => {
    expect(normalizeEmailForKey('person@example.com')).toBe('person@example.com');
    expect(normalizeEmailForKey('  Person@Example.COM  ')).toBe('person@example.com');
    expect(normalizeEmailForKey('   ')).toBeNull();
    expect(normalizeEmailForKey(`a${'x'.repeat(252)}@`)).toHaveLength(254);
    expect(normalizeEmailForKey(`a${'x'.repeat(253)}@`)).toBeNull();
    expect(normalizeEmailForKey(null)).toBeNull();
    expect(normalizeEmailForKey(123)).toBeNull();
    expect(normalizeEmailForKey({})).toBeNull();
  });
});
