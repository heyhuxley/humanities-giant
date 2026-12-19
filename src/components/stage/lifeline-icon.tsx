// DESIGN.md section 5: original lifeline icons.
type Props = Readonly<{
  kind: 'fifty_fifty' | 'phone' | 'audience' | 'walk_away';
  className?: string;
}>;

export function LifelineIcon({ kind, className = '' }: Props) {
  if (kind === 'fifty_fifty') {
    return (
      <span aria-hidden="true" className={`font-display text-[15px] font-bold ${className}`}>
        50:50
      </span>
    );
  }

  const common = `h-5 w-5 ${className}`;
  if (kind === 'phone') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={common}>
        <path d="M7 4 4 6v3c0 6 5 11 11 11h3l2-3-5-3-2 2c-2-1-4-3-5-5l2-2-3-5Z" />
      </svg>
    );
  }
  if (kind === 'audience') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={common}>
        <circle cx="12" cy="7" r="3" />
        <path d="M5 20v-2a7 7 0 0 1 14 0v2M3 20h18" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={common}>
      <path d="M3 12h12M11 6l6 6-6 6M17 5h4v14h-4" />
    </svg>
  );
}
