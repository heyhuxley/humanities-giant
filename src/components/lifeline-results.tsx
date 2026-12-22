import {
  audienceBarRows,
  optionAvailability,
  phoneHintMessage,
} from '../lib/sessions/lifeline-view';
import type { PublicLifelines } from '../lib/sessions/read-public-state';
import { AudiencePoll } from './stage/audience-poll';

type Props = Readonly<{
  lifelines: PublicLifelines;
}>;

export function LifelineResults({ lifelines }: Props) {
  const phoneMessage = phoneHintMessage(lifelines.phone.hint);
  const audienceResult = audienceBarRows(
    lifelines.audience.percentages,
    lifelines.audience.notEnoughVotes,
  );
  const hasRemovedOptions = optionAvailability(lifelines.fiftyFifty.removed)
    .some((available) => !available);

  if (phoneMessage === null && audienceResult === null && !hasRemovedOptions) return null;

  return (
    <div data-stage="lifeline-result" className="space-y-3 rounded-sm border border-rule bg-forest p-3 text-sm text-cream">
      {phoneMessage !== null ? <p data-lifeline="phone">{phoneMessage}</p> : null}
      {audienceResult !== null ? <AudiencePoll bars={audienceResult.kind === 'bars' ? audienceResult.rows.map((row, index) => ({ letter: (['A', 'B', 'C', 'D'] as const)[index]!, percent: row.percent })) : []} notEnoughVotes={audienceResult.kind === 'not_enough'} /> : null}
      {hasRemovedOptions ? <p data-lifeline="fifty_fifty">50:50: two answers removed</p> : null}
    </div>
  );
}
