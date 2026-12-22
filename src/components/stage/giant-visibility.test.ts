import { describe, expect, it } from 'vitest';
import { giantDataHidden, shouldShowGiantImage } from './giant-visibility';

describe('giant visibility helpers', () => {
  it.each([
    [false, false, true],
    [false, true, false],
    [true, false, false],
    [true, true, false],
  ])('shows the image only when neither condition applies', (saveData, imageFailed, expected) => {
    expect(shouldShowGiantImage({ saveData, imageFailed })).toBe(expected);
  });

  it.each([[true, 'true'], [false, 'false']] as const)(
    'serializes hidden state %s',
    (hidden, expected) => expect(giantDataHidden(hidden)).toBe(expected),
  );
});
