import { describe, expect, it } from 'vitest';
import { stageMotionDispatch } from './stage-motion';
import type { MotionSnapshot } from './motion-plan';

function snapshot(position: number): MotionSnapshot {
  return {
    position,
    status: 'revealed',
    slabs: ['neutral', 'correct', 'neutral', 'neutral'],
    lifelineResults: {
      fiftyFifty: false,
      phone: false,
      audience: false,
    },
  };
}

describe('stage motion dispatch', () => {
  it('does not dispatch an empty batch', () => {
    expect(stageMotionDispatch([], snapshot(5), true)).toBeNull();
  });

  it('dispatches one detail with a copied event array', () => {
    const events = ['reveal_correct', 'ladder_step'];
    const detail = stageMotionDispatch(events, snapshot(5), true);

    expect(detail).toEqual({
      events: ['reveal_correct', 'ladder_step'],
      position: 5,
      milestone: true,
    });
    expect(detail?.events).not.toBe(events);
  });
});
