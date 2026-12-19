type Props = Readonly<{
  letter: 'A' | 'B' | 'C' | 'D';
  text: string;
  state: 'neutral' | 'selected' | 'locked' | 'correct' | 'wrong' | 'removed';
  icon?: string;
  label?: string;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  ariaPressed?: boolean;
  name?: string;
  value?: string | number;
}>;

function letterStyle(state: Props['state']): string {
  if (state === 'neutral') return 'bg-ink text-saffron';
  if (state === 'selected' || state === 'locked') return 'bg-saffron text-ink';
  if (state === 'correct') return 'bg-emerald text-ink';
  if (state === 'wrong') return 'bg-terracotta text-ink';
  return 'bg-forest-raised text-cream-muted';
}

function outerStyle(state: Props['state']): string {
  if (state === 'selected' || state === 'locked') return 'bg-saffron';
  if (state === 'correct') return 'bg-emerald';
  if (state === 'wrong') return 'bg-terracotta';
  return 'bg-rule';
}

function innerStyle(state: Props['state']): string {
  if (state === 'selected') return 'bg-saffron';
  if (state === 'correct') return 'bg-emerald';
  if (state === 'wrong') return 'bg-terracotta';
  if (state === 'removed') return 'bg-forest text-cream-muted';
  return 'bg-forest';
}

// DESIGN.md section 5: AnswerSlab state and shape treatment.
export function AnswerSlab({
  letter,
  text,
  state,
  icon,
  label,
  disabled = false,
  onClick,
  type = 'button',
  ariaPressed,
  name,
  value,
}: Props) {
  const stateDetails: Partial<Record<Props['state'], { icon: string; label: string }>> = {
    selected: { icon: '●', label: 'Selected' },
    locked: { icon: '◆', label: 'Locked in' },
    correct: { icon: '✓', label: 'Correct' },
    wrong: { icon: '✗', label: 'Wrong' },
    removed: { icon: '—', label: 'Removed' },
  };
  const details = stateDetails[state];
  const shownIcon = icon ?? details?.icon;
  const shownLabel = label ?? details?.label;
  const textClass = state === 'removed'
    ? 'line-through text-cream-muted'
    : state === 'selected' || state === 'locked' || state === 'correct' || state === 'wrong'
      ? 'text-ink'
      : 'text-cream';

  return (
    <button
      type={type}
      name={name}
      value={value}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={ariaPressed}
      data-slab={letter}
      data-state={state}
      className="group press relative isolate flex min-h-[52px] w-full items-stretch text-left font-body text-[15px] leading-snug focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-[56px] sm:text-[17px] xl:text-[26px]"
    >
      <span aria-hidden="true" className="stepped-slab absolute -inset-1 z-0 hidden bg-saffron group-focus-visible:block" />
      <span aria-hidden="true" className={`stepped-slab absolute inset-0 z-10 ${outerStyle(state)} transition-colors duration-[120ms]`} />
      <span aria-hidden="true" className={`stepped-slab absolute inset-[3px] z-20 ${innerStyle(state)} transition-colors duration-[120ms]`} />
      <span className={`relative z-30 flex min-h-[52px] w-[52px] shrink-0 items-center justify-center self-stretch font-display text-[14px] font-semibold sm:w-[56px] sm:text-[15px] xl:text-[22px] ${letterStyle(state)}`}>
        {letter}
      </span>
      <span className={`relative z-30 flex min-w-0 flex-1 items-center justify-between gap-3 px-3 py-3 sm:px-4 ${textClass}`}>
        <span className="wrap-break-word">
          {text}
        </span>
        {shownIcon || shownLabel ? (
          <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] sm:text-[12px] xl:text-[16px]">
            {shownIcon ? <span aria-hidden="true">{shownIcon}</span> : null}
            {shownLabel ? <span>{shownLabel}</span> : null}
          </span>
        ) : null}
      </span>
    </button>
  );
}
