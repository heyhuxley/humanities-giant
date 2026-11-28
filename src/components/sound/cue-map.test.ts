import { describe, expect, it } from 'vitest';
import { cuesForBatch, shouldTick, type CueName } from './cue-map';
import { CUE_RECIPES } from './cue-recipes';

describe('cuesForBatch', () => {
  it('has a recipe for every cue it can return', () => {
    for (const batch of [
      ['question_enter'],
      ['lock_in'],
      ['reveal_correct'],
      ['reveal_wrong'],
      ['reveal_timeout'],
      ['fifty_fifty'],
    ]) {
      for (const cue of cuesForBatch(batch, { position: 5, milestone: true })) {
        expect(CUE_RECIPES[cue]).toBeDefined();
      }
    }
  });
  it.each([
    ['question enters', ['question_enter'], 2, false, ['question']],
    ['answer locks', ['lock_in'], 2, false, ['lock']],
    ['correct answer', ['reveal_correct'], 2, false, ['correct']],
    ['milestone answer', ['reveal_correct'], 5, true, ['milestone']],
    ['last question win', ['reveal_correct', 'final_result'], 15, false, ['win']],
    ['wrong answer', ['reveal_wrong'], 2, false, ['wrong']],
    ['timeout', ['reveal_timeout'], 2, false, ['timeout']],
    ['50:50', ['fifty_fifty'], 2, false, ['lifeline']],
    ['phone lifeline', ['lifeline_phone'], 2, false, ['lifeline']],
    ['audience lifeline', ['lifeline_audience'], 2, false, ['lifeline']],
    ['ladder movement', ['ladder_step'], 5, true, []],
    ['final result by itself', ['final_result'], 15, false, []],
    ['unknown event', ['unrecognized'], 2, false, []],
  ] as const)(
    'maps %s',
    (_name, events, position, milestone, expected) => {
      expect(cuesForBatch([...events], { position, milestone })).toEqual(expected);
    },
  );

  it.each([
    ['milestone reveal and ladder step', 5, true, ['milestone']],
    ['ordinary reveal and ladder step', 4, false, ['correct']],
  ] as const)('maps a combined %s batch', (_name, position, milestone, expected) => {
    expect(cuesForBatch(
      ['reveal_correct', 'ladder_step'],
      { position, milestone },
    )).toEqual(expected);
  });

  it('keeps wrong reveal sound when the game also finishes', () => {
    expect(cuesForBatch(
      ['reveal_wrong', 'final_result'],
      { position: 15, milestone: false },
    )).toEqual(['wrong']);
  });

  it('deduplicates three consecutive lifeline cues', () => {
    expect(cuesForBatch(
      ['fifty_fifty', 'lifeline_phone', 'lifeline_audience'],
      { position: 3, milestone: false },
    )).toEqual(['lifeline']);
  });

  it('preserves order and removes only consecutive duplicates', () => {
    expect(cuesForBatch(
      ['question_enter', 'lock_in', 'lock_in', 'question_enter'],
      { position: 1, milestone: false },
    )).toEqual(['question', 'lock', 'question']);
  });

  it('returns an empty result for empty and unknown batches', () => {
    expect(cuesForBatch([], { position: 1, milestone: false })).toEqual([]);
    expect(cuesForBatch(['unknown'], { position: 1, milestone: false })).toEqual([]);
  });

  it('does not mutate inputs and returns a fresh array on every call', () => {
    const events = ['reveal_correct', 'ladder_step'];
    const original = [...events];
    const context = { position: 5, milestone: true };
    const first = cuesForBatch(events, context);
    const second = cuesForBatch(events, context);

    expect(events).toEqual(original);
    expect(context).toEqual({ position: 5, milestone: true });
    expect(first).toEqual<CueName[]>(['milestone']);
    expect(first).not.toBe(second);
  });
});

describe('shouldTick', () => {
  it.each([
    [null, 5, true],
    [6, 5, true],
    [5, 5, false],
    [4, 5, true],
    [null, null, false],
    [5, null, false],
    [null, 0, false],
    [null, 6, false],
    [null, -1, false],
    [null, 1.5, false],
    [null, Number.NaN, false],
  ] as const)('returns %s, %s → %s', (prev, next, expected) => {
    expect(shouldTick(prev, next)).toBe(expected);
  });
});
