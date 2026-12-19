// DESIGN.md section 5: AudiencePoll percentages.
type AudienceBar = Readonly<{
  letter: 'A' | 'B' | 'C' | 'D';
  percent: number;
}>;

type Props = Readonly<{
  bars: AudienceBar[] | null;
  notEnoughVotes: boolean;
}>;

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function AudiencePoll({ bars, notEnoughVotes }: Props) {
  if (bars === null) return null;
  if (notEnoughVotes) {
    return (
      <div
        role="img"
        aria-label="Not enough audience votes"
        data-lifeline="audience"
        className="border border-rule bg-forest px-4 py-6 text-center text-[15px] text-cream-muted"
      >
        Not enough audience votes
      </div>
    );
  }

  const letters: AudienceBar['letter'][] = ['A', 'B', 'C', 'D'];
  const values = letters.map((letter) => {
    const bar = bars.find((item) => item.letter === letter);
    return { letter, percent: clampPercent(bar?.percent ?? 0) };
  });

  return (
    <div
      role="img"
      aria-label={`Audience poll: ${values.map((item) => `${item.letter} ${item.percent} percent`).join(', ')}`}
      data-lifeline="audience"
      data-ui="audience-poll"
      className="grid h-48 grid-cols-4 items-end gap-3 border border-rule bg-forest px-3 pt-4"
    >
      {values.map((item) => (
        <div key={item.letter} className="flex h-full flex-col items-center justify-end">
          <span className="mb-1 font-display text-[14px] font-bold tabular-nums text-saffron-soft sm:text-[15px] xl:text-[22px]">
            {item.percent}%
          </span>
          <div className="relative h-28 w-full overflow-hidden bg-ink">
            <div
              data-bar={item.letter}
              className="absolute inset-0 origin-bottom bg-saffron"
              style={{ transform: `scaleY(${item.percent / 100})` }}
            />
          </div>
          <span className="mt-2 font-display text-[14px] font-bold text-cream sm:text-[15px] xl:text-[22px]">
            {item.letter}
          </span>
        </div>
      ))}
    </div>
  );
}
