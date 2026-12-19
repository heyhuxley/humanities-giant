import { describe, expect, it, vi } from 'vitest';
import { hashEmailForKey } from './email-hash';

vi.mock('server-only', () => ({}));

describe('hashEmailForKey', () => {
  it('returns a stable 32 character lowercase hexadecimal hash', () => {
    const hash = hashEmailForKey('person@example.com');

    expect(hash).toBe(hashEmailForKey('person@example.com'));
    expect(hash).toMatch(/^[a-f0-9]{32}$/);
    expect(hash).toHaveLength(32);
  });

  it('normalizes case and surrounding whitespace before hashing', () => {
    expect(hashEmailForKey('  Person@Example.COM  '))
      .toBe(hashEmailForKey('person@example.com'));
  });

  it('produces different hashes for different emails', () => {
    expect(hashEmailForKey('first@example.com'))
      .not.toBe(hashEmailForKey('second@example.com'));
  });

  it.each([
    null,
    undefined,
    42,
    {},
    '',
    '   ',
    `a${'x'.repeat(253)}@`,
  ])('returns null for invalid email input', (email) => {
    expect(hashEmailForKey(email)).toBeNull();
  });
});
