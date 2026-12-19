// DESIGN.md section 5: Ladder rows and milestones.
type LadderRow = Readonly<{
  position: number;
  amountText: string;
  isMilestone: boolean;
  state: 'passed' | 'current' | 'upcoming';
}>;

type Props = Readonly<{ rows: LadderRow[] }>;

export function LadderRows({ rows }: Props) {
  return (
    <nav aria-label="Money ladder" className="w-full">
      <ol className="flex flex-col gap-1">
        {rows.map((row) => {
          const current = row.state === 'current';
          const passed = row.state === 'passed';
          return (
            <li
              key={row.position}
              data-ladder-row={row.position}
              aria-current={current ? 'true' : undefined}
              className={`grid min-h-8 grid-cols-[2rem_1fr] items-center gap-2 px-2 py-1 text-[14px] sm:text-[15px] xl:text-[22px] ${
                current
                  ? 'bg-saffron text-ink'
                  : passed
                    ? 'text-cream-muted opacity-60'
                    : 'text-saffron-soft'
              }`}
            >
              <span className="font-display tabular-nums">
                {passed ? <span aria-hidden="true">✓</span> : current ? <span aria-hidden="true">▸</span> : null}
                {passed ? <span className="sr-only">passed </span> : null}
                {row.position}
              </span>
              <span className={`text-right font-display font-semibold tabular-nums ${row.isMilestone ? 'font-bold' : ''}`}>
                {row.amountText}
                {row.isMilestone ? (
                  <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.08em] sm:text-[12px] xl:text-[16px]">
                    Guaranteed
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
