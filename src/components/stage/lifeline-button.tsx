import { LifelineIcon } from './lifeline-icon';

// DESIGN.md section 5: Lifeline controls.
type Props = Readonly<{
  kind: 'fifty_fifty' | 'phone' | 'audience' | 'walk_away';
  label: string;
  used: boolean;
  disabled?: boolean;
  pending?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  ariaPressed?: boolean;
}>;

export function LifelineButton({
  kind,
  label,
  used,
  disabled = false,
  pending = false,
  onClick,
  type = 'button',
  ariaPressed,
}: Props) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || pending}
      aria-disabled={used || disabled || undefined}
      aria-pressed={ariaPressed}
      aria-busy={pending || undefined}
      data-ui="lifeline-button"
      data-kind={kind}
      className={`press stepped-small inline-flex min-h-11 items-center justify-center gap-2 border px-3 py-2 text-[12px] font-bold sm:text-[12px] xl:text-[16px] ${
        used
          ? 'border-rule bg-ink text-cream-muted'
          : pending
            ? 'border-saffron bg-saffron/15 text-saffron'
            : 'border-rule bg-forest text-cream hover:bg-forest-raised'
      } disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron`}
    >
      <LifelineIcon kind={kind} />
      <span className={used ? 'line-through' : ''}>{label}</span>
      {used ? <span aria-hidden="true">✗</span> : null}
      {used ? <span>Used</span> : null}
      {pending ? <span>Pending</span> : null}
    </button>
  );
}
