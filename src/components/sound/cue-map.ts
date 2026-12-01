export type CueName =
  | 'question'
  | 'lock'
  | 'tick'
  | 'correct'
  | 'milestone'
  | 'win'
  | 'wrong'
  | 'timeout'
  | 'walkaway'
  | 'fiftyfifty'
  | 'phone'
  | 'audience'
  | 'coins';

export const BED_CUES = Object.freeze(['question', 'lock'] as const);
export type BedCue = typeof BED_CUES[number];

export function isBedCue(cue: CueName): cue is BedCue {
  return cue === 'question' || cue === 'lock';
}

export const BED_PHASE: Readonly<Record<BedCue, string>> = Object.freeze({
  question: 'question_active',
  lock: 'locked',
});

export function bedStillValid(bed: BedCue, phase: string | null): boolean {
  return phase !== null && phase === BED_PHASE[bed];
}

export function nextBed(cues: CueName[], phase: string | null): BedCue | null {
  for (const cue of cues) {
    if (isBedCue(cue) && bedStillValid(cue, phase)) return cue;
  }
  return null;
}

export const BED_FADE_IN_MS = 300;
export const BED_FADE_OUT_MS = 300;
export const BED_GAIN = 0.35;
export const BED_DUCK_GAIN = 0.15;
export const BED_DUCK_RESTORE_MS = 400;
export const BED_SAFETY_MAX_MS = 180_000;

export const ALL_CUES: readonly CueName[] = Object.freeze([
  'question',
  'lock',
  'tick',
  'correct',
  'milestone',
  'win',
  'wrong',
  'timeout',
  'walkaway',
  'fiftyfifty',
  'phone',
  'audience',
  'coins',
]);

export function CUE_FILE(cue: CueName): string {
  return `/audio/${cue}.mp3`;
}

export const PRELOAD_ORDER: readonly CueName[] = Object.freeze([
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

export const cueMaxMs: Readonly<Record<Exclude<CueName, BedCue>, number>> = Object.freeze({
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

export function cueDelayMs(cue: CueName, _events: string[]): number {
  // This matches the motion constant correctFlash without importing motion code.
  void _events;
  return cue === 'coins' ? 300 : 0;
}

export function cuesForBatch(
  events: string[],
  ctx: { position: number; milestone: boolean; finishReason: string | null },
): CueName[] {
  const hasReveal = events.some((event) =>
    event === 'reveal_correct' || event === 'reveal_wrong' || event === 'reveal_timeout'
  );
  const hasFinalResult = events.includes('final_result');
  const cues = events.flatMap((event): CueName[] => {
    if (event === 'question_enter') return ['question'];
    if (event === 'lock_in') return ['lock'];
    if (event === 'reveal_correct') {
      if (hasFinalResult && ctx.position === 15) return ['win'];
      if (ctx.milestone && ctx.position < 15) return ['milestone'];
      return ['correct'];
    }
    if (event === 'ladder_step') return ['coins'];
    if (event === 'reveal_wrong') return ['wrong'];
    if (event === 'reveal_timeout') return ['timeout'];
    if (event === 'fifty_fifty') return ['fiftyfifty'];
    if (event === 'lifeline_phone') return ['phone'];
    if (event === 'lifeline_audience') return ['audience'];
    if (
      event === 'final_result' &&
      !hasReveal &&
      ctx.finishReason === 'walked_away'
    ) {
      return ['walkaway'];
    }
    return [];
  });

  return cues.filter((cue, index) => index === 0 || cue !== cues[index - 1]);
}

export function shouldTick(
  prevSeconds: number | null,
  nextSeconds: number | null,
): boolean {
  return Number.isInteger(nextSeconds) &&
    nextSeconds !== null &&
    nextSeconds >= 1 &&
    nextSeconds <= 5 &&
    nextSeconds !== prevSeconds;
}
