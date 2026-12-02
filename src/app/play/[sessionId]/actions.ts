'use server';

import { revalidatePath } from 'next/cache';
import { castVote } from '../../../lib/sessions/cast-vote';
import { createRunSessionEventDeps } from '../../../lib/sessions/session-event-deps';
import {
  describeWalkAwayResult,
  describeLifelineResult,
  describeSubmitResult,
} from '../../../lib/sessions/player-messages';
import {
  parseLifelineForm,
  parseSubmitAnswerForm,
  parseVoteForm,
  parseWalkAwayForm,
} from '../../../lib/sessions/player-forms';
import {
  lifelineFlow,
  submitAnswerFlow,
  voteFlow,
  walkAwayFlow,
} from '../../../lib/sessions/player-flows';
import { runSessionEvent } from '../../../lib/sessions/run-session-event';
import { voteFailureMessage } from '../../../lib/sessions/vote-messages';
import { getVerifiedUserId } from '../../../lib/sessions/verified-user';
import { createClient } from '../../../lib/supabase/server';
import { guardUser } from '../../../lib/ratelimit/guards';
import { getLimiter } from '../../../lib/ratelimit/limiter';

type PlayerActionState = { error: string | null };

function unknownSubmitMessage(): string {
  return describeSubmitResult({ ok: false, reason: 'unknown' }) ?? 'Something went wrong.';
}

function unknownLifelineMessage(): string {
  return describeLifelineResult({ ok: false, reason: 'unknown' })
    ?? 'Could not use the lifeline. Try again.';
}

function unknownWalkAwayMessage(): string {
  return describeWalkAwayResult({ ok: false, reason: 'unknown' })
    ?? 'Could not walk away. Try again.';
}

export async function walkAwayAction(
  _previous: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  const userId = await getVerifiedUserId();
  if (userId === null) return { error: 'Please rejoin the session.' };
  const guard = await guardUser({ limiter: getLimiter(), now: Date.now }, 'player_action', userId);
  if (!guard.allowed) return { error: guard.message };

  const parsed = parseWalkAwayForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  try {
    const supabase = await createClient();
    const result = await walkAwayFlow({
      async findParticipantId(sessionId, callerId) {
        const { data, error } = await supabase
          .from('participants')
          .select('id')
          .eq('session_id', sessionId)
          .eq('user_id', callerId)
          .maybeSingle();
        if (error) throw error;
        return typeof data?.id === 'string' ? data.id : null;
      },
      run: (event) => runSessionEvent(createRunSessionEventDeps(), {
        sessionId: parsed.sessionId,
        event,
      }),
    }, {
      userId,
      sessionId: parsed.sessionId,
    });

    const error = describeWalkAwayResult(result);
    if (error !== null) return { error };

    revalidatePath(`/play/${parsed.sessionId}`);
    revalidatePath(`/host/sessions/${parsed.sessionId}`);
    return { error: null };
  } catch {
    return { error: unknownWalkAwayMessage() };
  }
}

export async function useLifelineAction(
  _previous: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  const userId = await getVerifiedUserId();
  if (userId === null) return { error: 'Please rejoin the session.' };
  const guard = await guardUser({ limiter: getLimiter(), now: Date.now }, 'player_action', userId);
  if (!guard.allowed) return { error: guard.message };

  const parsed = parseLifelineForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  try {
    const supabase = await createClient();
    const result = await lifelineFlow({
      async findParticipantId(sessionId, callerId) {
        const { data, error } = await supabase
          .from('participants')
          .select('id')
          .eq('session_id', sessionId)
          .eq('user_id', callerId)
          .maybeSingle();
        if (error) throw error;
        return typeof data?.id === 'string' ? data.id : null;
      },
      run: (event) => runSessionEvent(createRunSessionEventDeps(), {
        sessionId: parsed.sessionId,
        event,
      }),
    }, {
      userId,
      sessionId: parsed.sessionId,
      lifeline: parsed.lifeline,
    });

    const error = describeLifelineResult(result);
    if (error !== null) return { error };

    revalidatePath(`/play/${parsed.sessionId}`);
    revalidatePath(`/host/sessions/${parsed.sessionId}`);
    return { error: null };
  } catch {
    return { error: unknownLifelineMessage() };
  }
}

export async function submitAnswerAction(
  _previous: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  const userId = await getVerifiedUserId();
  if (userId === null) return { error: 'Please rejoin the session.' };
  const guard = await guardUser({ limiter: getLimiter(), now: Date.now }, 'player_action', userId);
  if (!guard.allowed) return { error: guard.message };

  const parsed = parseSubmitAnswerForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  try {
    const supabase = await createClient();
    const result = await submitAnswerFlow({
      async findParticipantId(sessionId, callerId) {
        const { data, error } = await supabase
          .from('participants')
          .select('id')
          .eq('session_id', sessionId)
          .eq('user_id', callerId)
          .maybeSingle();
        if (error) throw error;
        return typeof data?.id === 'string' ? data.id : null;
      },
      run: (event) => runSessionEvent(createRunSessionEventDeps(), {
        sessionId: parsed.sessionId,
        event,
      }),
    }, { userId, sessionId: parsed.sessionId, option: parsed.option });

    const error = describeSubmitResult(result);
    if (error !== null) return { error };

    revalidatePath(`/play/${parsed.sessionId}`);
    return { error: null };
  } catch {
    return { error: unknownSubmitMessage() };
  }
}

export async function castVoteAction(
  _previous: PlayerActionState,
  formData: FormData,
): Promise<PlayerActionState> {
  const userId = await getVerifiedUserId();
  if (userId === null) return { error: 'Please rejoin the session.' };
  const guard = await guardUser({ limiter: getLimiter(), now: Date.now }, 'vote', userId);
  if (!guard.allowed) return { error: guard.message };

  const parsed = parseVoteForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  try {
    const result = await voteFlow({ castVote }, {
      userId,
      sessionId: parsed.sessionId,
      option: parsed.option,
    });
    if (!result.ok) return { error: voteFailureMessage(result.reason) };

    revalidatePath(`/play/${parsed.sessionId}`);
    return { error: null };
  } catch {
    return { error: voteFailureMessage('unknown') };
  }
}
