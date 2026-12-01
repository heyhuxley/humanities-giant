import { describe, expect, it } from 'vitest';
import {
  ALL_CUES,
  BED_CUES,
  BED_DUCK_GAIN,
  BED_DUCK_RESTORE_MS,
  BED_FADE_IN_MS,
  BED_FADE_OUT_MS,
  BED_GAIN,
  BED_PHASE,
  BED_SAFETY_MAX_MS,
  CUE_FILE,
  bedStillValid,
  cueDelayMs,
  cueMaxMs,
  cuesForBatch,
  isBedCue,
  nextBed,
  PRELOAD_ORDER,
  shouldTick,
  type CueName,
} from './cue-map';
import { CUE_RECIPES } from './cue-recipes';
import { correctFlash } from '../motion/motion-timings';

const context = (
  position: number,
  milestone = false,
  finishReason: string | null = null,
) => ({ position, milestone, finishReason });

describe('cuesForBatch', () => {
  it.each([
    ['question enters', ['question_enter'], context(2), ['question']],
    ['answer locks', ['lock_in'], context(2), ['lock']],
    ['correct answer', ['reveal_correct'], context(2), ['correct']],
    ['milestone answer', ['reveal_correct'], context(5, true), ['milestone']],
    [
      'last question win',
      ['reveal_correct', 'final_result'],
      context(15),
      ['win'],
    ],
    [
      'wrong answer with final result',
      ['reveal_wrong', 'final_result'],
      context(15, false, 'wrong'),
      ['wrong'],
    ],
    ['timeout', ['reveal_timeout'], context(2), ['timeout']],
    ['fifty-fifty', ['fifty_fifty'], context(2), ['fiftyfifty']],
    ['phone lifeline', ['lifeline_phone'], context(2), ['phone']],
    ['audience lifeline', ['lifeline_audience'], context(2), ['audience']],
    ['ladder movement', ['ladder_step'], context(5, true), ['coins']],
    [
      'walk away final result',
      ['final_result'],
      context(5, false, 'walked_away'),
      ['walkaway'],
    ],
    ['unknown event', ['unrecognized'], context(2), []],
  ] as const)('maps %s', (_name, events, ctx, expected) => {
    expect(cuesForBatch([...events], ctx)).toEqual(expected);
  });

  it.each([
    ['milestone reveal and ladder step', 5, true, ['milestone', 'coins']],
    ['ordinary reveal and ladder step', 4, false, ['correct', 'coins']],
  ] as const)('maps a combined %s batch', (_name, position, milestone, expected) => {
    expect(cuesForBatch(
      ['reveal_correct', 'ladder_step'],
      context(position, milestone),
    )).toEqual(expected);
  });

  it('uses only the win cue for a correct final reveal', () => {
    expect(cuesForBatch(
      ['reveal_correct', 'final_result'],
      context(15, false, 'won'),
    )).toEqual(['win']);
  });

  it.each(['ended_by_host', 'wrong', 'won', null, 'other'])(
    'does not play a walkaway cue for finish reason %s',
    (finishReason) => {
      expect(cuesForBatch(
        ['final_result'],
        context(5, false, finishReason),
      )).toEqual([]);
    },
  );

  it('does not add walkaway after any reveal', () => {
    expect(cuesForBatch(
      ['reveal_correct', 'final_result'],
      context(5, true, 'walked_away'),
    )).toEqual(['milestone']);
  });

  it('keeps distinct lifeline sounds in event order', () => {
    expect(cuesForBatch(
      ['fifty_fifty', 'lifeline_phone', 'lifeline_audience'],
      context(3),
    )).toEqual(['fiftyfifty', 'phone', 'audience']);
  });

  it('preserves order and removes only consecutive duplicates', () => {
    expect(cuesForBatch(
      ['question_enter', 'lock_in', 'lock_in', 'question_enter'],
      context(1),
    )).toEqual(['question', 'lock', 'question']);
  });

  it('returns an empty result for empty and unknown batches', () => {
    expect(cuesForBatch([], context(1))).toEqual([]);
    expect(cuesForBatch(['unknown'], context(1))).toEqual([]);
  });

  it('does not mutate inputs and returns a fresh array on every call', () => {
    const events = ['reveal_correct', 'ladder_step'];
    const original = [...events];
    const ctx = context(5, true, 'won');
    const first = cuesForBatch(events, ctx);
    const second = cuesForBatch(events, ctx);

    expect(events).toEqual(original);
    expect(ctx).toEqual(context(5, true, 'won'));
    expect(first).toEqual<CueName[]>(['milestone', 'coins']);
    expect(first).not.toBe(second);
  });
});

describe('cue definitions', () => {
  it('exports exactly thirteen unique cues and a preload permutation', () => {
    expect(ALL_CUES).toHaveLength(13);
    expect(new Set(ALL_CUES).size).toBe(13);
    expect(PRELOAD_ORDER).toEqual([
      'tick',
      'question',
      'lock',
      'correct',
      'wrong',
      'timeout',
      'milestone',
      'win',
      'coins',
      'walkaway',
      'fiftyfifty',
      'phone',
      'audience',
    ]);
    expect([...PRELOAD_ORDER].sort()).toEqual([...ALL_CUES].sort());
  });

  it('provides a matching file path for every cue', () => {
    for (const cue of ALL_CUES) expect(CUE_FILE(cue)).toBe(`/audio/${cue}.mp3`);
  });

  it('sets a positive finite playback limit for every one-shot cue and bounds tick', () => {
    expect(cueMaxMs).toEqual({
      tick: 150,
      correct: 3000,
      milestone: 4500,
      win: 9000,
      wrong: 2500,
      timeout: 2000,
      walkaway: 4000,
      fiftyfifty: 1200,
      phone: 3000,
      audience: 3500,
      coins: 1500,
    });
    for (const cue of Object.keys(cueMaxMs) as Exclude<CueName, 'question' | 'lock'>[]) {
      expect(Number.isFinite(cueMaxMs[cue])).toBe(true);
      expect(cueMaxMs[cue]).toBeGreaterThan(0);
    }
    expect(cueMaxMs.tick).toBeLessThanOrEqual(150);
  });

  it('delays only the coins cue by the matching motion duration', () => {
    for (const cue of ALL_CUES) {
      expect(cueDelayMs(cue, [])).toBe(cue === 'coins' ? 300 : 0);
    }
    expect(cueDelayMs('coins', [])).toBe(correctFlash);
  });

  it('has a recipe for every cue', () => {
    expect(Object.keys(CUE_RECIPES).sort()).toEqual(
      ALL_CUES.filter((cue) => cue !== 'question' && cue !== 'lock').sort(),
    );
  });
});

describe('bed cues', () => {
  it('defines the question and lock beds', () => {
    expect(BED_CUES).toEqual(['question', 'lock']);
    expect(BED_PHASE).toEqual({
      question: 'question_active',
      lock: 'locked',
    });
    expect(BED_CUES.every(isBedCue)).toBe(true);
    for (const cue of ALL_CUES.filter((entry) => entry !== 'question' && entry !== 'lock')) {
      expect(isBedCue(cue)).toBe(false);
    }
  });

  it.each([
    ['question', 'waiting', false],
    ['question', 'question_active', true],
    ['question', 'locked', false],
    ['question', 'revealed', false],
    ['question', 'finished', false],
    ['question', 'unknown', false],
    ['question', null, false],
    ['lock', 'waiting', false],
    ['lock', 'question_active', false],
    ['lock', 'locked', true],
    ['lock', 'revealed', false],
    ['lock', 'finished', false],
    ['lock', 'unknown', false],
    ['lock', null, false],
  ] as const)('checks the %s bed in phase %s', (bed, phase, expected) => {
    expect(bedStillValid(bed, phase)).toBe(expected);
  });

  it.each([
    [['question'], 'question_active', 'question'],
    [['question'], 'locked', null],
    [['lock'], 'locked', 'lock'],
    [['question', 'lock'], 'locked', 'lock'],
    [['correct'], 'question_active', null],
    [[], 'question_active', null],
  ] as const)('selects the first phase matching bed', (cues, phase, expected) => {
    expect(nextBed([...cues], phase)).toBe(expected);
  });

  it('keeps bed levels and timing finite and ordered', () => {
    for (const value of [
      BED_FADE_IN_MS,
      BED_FADE_OUT_MS,
      BED_GAIN,
      BED_DUCK_GAIN,
      BED_DUCK_RESTORE_MS,
      BED_SAFETY_MAX_MS,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    expect(BED_DUCK_GAIN).toBeLessThan(BED_GAIN);
    expect(BED_SAFETY_MAX_MS).toBeGreaterThanOrEqual(60_000);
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
