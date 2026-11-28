export type CueName =
  | 'question'
  | 'lock'
  | 'correct'
  | 'wrong'
  | 'timeout'
  | 'milestone'
  | 'win'
  | 'lifeline'
  | 'tick';

export function cuesForBatch(
  events: string[],
  ctx: { position: number; milestone: boolean },
): CueName[] {
  const hasFinalResult = events.includes('final_result');
  const cues = events.flatMap((event): CueName[] => {
    if (event === 'question_enter') return ['question'];
    if (event === 'lock_in') return ['lock'];
    if (event === 'reveal_correct') {
      if (hasFinalResult && ctx.position === 15) return ['win'];
      if (ctx.milestone && ctx.position < 15) return ['milestone'];
      return ['correct'];
    }
    if (event === 'reveal_wrong') return ['wrong'];
    if (event === 'reveal_timeout') return ['timeout'];
    if (
      event === 'fifty_fifty' ||
      event === 'lifeline_phone' ||
      event === 'lifeline_audience'
    ) {
      return ['lifeline'];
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
