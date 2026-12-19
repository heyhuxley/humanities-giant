// DESIGN.md section 5: CountdownRing drain and urgent state.
type Props = Readonly<{
  secondsLeft: number;
  totalSeconds: number;
  urgent: boolean;
}>;

export function CountdownRing({ secondsLeft, totalSeconds, urgent }: Props) {
  const safeTotal = Number.isFinite(totalSeconds) ? Math.max(0, totalSeconds) : 0;
  const safeSeconds = Number.isFinite(secondsLeft)
    ? Math.min(safeTotal, Math.max(0, secondsLeft))
    : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const progress = safeTotal === 0 ? 0 : safeSeconds / safeTotal;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      role="img"
      aria-label={`${safeSeconds} seconds left`}
      data-stage="countdown-bar"
      data-seconds-left={safeSeconds}
      data-urgent={urgent ? 'true' : 'false'}
      className="relative grid h-[96px] w-[96px] place-items-center sm:h-[112px] sm:w-[112px] xl:h-[176px] xl:w-[176px]"
    >
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="-rotate-90"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          className="text-rule"
        />
        <circle
          data-ring-progress
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={urgent ? 'text-terracotta' : 'text-saffron'}
        />
      </svg>
      <span
        className={`absolute font-display font-bold tabular-nums text-[26px] sm:text-[32px] xl:text-[56px] ${urgent ? 'text-terracotta' : 'text-cream'}`}
      >
        {safeSeconds}
      </span>
    </div>
  );
}
