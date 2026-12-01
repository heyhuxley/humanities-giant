import { describe, expect, it } from 'vitest';
import { parseStoredPreference, serializePreference } from './preference';

describe('parseStoredPreference', () => {
  it.each([
    ['on', 'on'],
    ['off', 'off'],
    [null, 'off'],
    [undefined, 'off'],
    ['ON', 'off'],
    ['true', 'off'],
    [true, 'off'],
    [1, 'off'],
    [{ enabled: true }, 'off'],
  ] as const)('parses %s as %s', (value, expected) => {
    expect(parseStoredPreference(value)).toBe(expected);
  });
});

describe('serializePreference', () => {
  it.each(['on', 'off'] as const)('serializes %s exactly', (preference) => {
    expect(serializePreference(preference)).toBe(preference);
  });
});
