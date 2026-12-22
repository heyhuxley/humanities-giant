type Props = Readonly<{ letter: 'A' | 'B' | 'C' | 'D'; text: string; state: 'neutral' | 'selected' | 'locked' | 'correct' | 'wrong' | 'removed'; icon?: string; label?: string; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit'; ariaPressed?: boolean; name?: string; value?: string | number }>;
const details: Record<Props['state'], { icon: string; label: string; edge: string; fill: string; text: string }> = {
  neutral: { icon: '○', label: 'Available', edge: 'bg-rule', fill: 'bg-forest', text: 'text-cream' },
  selected: { icon: '●', label: 'Selected', edge: 'bg-saffron', fill: 'bg-saffron', text: 'text-ink' },
  locked: { icon: '▣', label: 'Locked in', edge: 'bg-saffron', fill: 'bg-forest', text: 'text-cream' },
  correct: { icon: '✓', label: 'Correct', edge: 'bg-emerald', fill: 'bg-emerald', text: 'text-ink' },
  wrong: { icon: '✗', label: 'Wrong', edge: 'bg-terracotta', fill: 'bg-terracotta', text: 'text-ink' },
  removed: { icon: '×', label: 'Removed', edge: 'bg-rule', fill: 'bg-forest-raised', text: 'text-cream-muted' },
};
// Implements DESIGN.md sections 4, 5 and 10.
export function AnswerSlab({ letter, text, state, icon, label, disabled = false, onClick, type = 'button', ariaPressed, name, value }: Props) {
  const detail = details[state];
  return <button type={type} name={name} value={value} disabled={disabled} onClick={onClick} aria-pressed={ariaPressed} data-slab={letter} data-state={state} className={`press group relative flex min-h-[52px] w-full items-stretch text-left focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${state === 'selected' ? 'p-1' : 'p-[2px]'}`}>
    <span aria-hidden="true" className={`stage-step absolute inset-0 ${state === 'selected' ? 'bg-saffron' : detail.edge}`} />
    <span className={`stage-step relative flex min-h-[48px] w-full items-center gap-3 px-2 ${detail.fill} ${detail.text} group-focus-visible:ring-2 group-focus-visible:ring-saffron`}>
      <span className={`flex size-10 shrink-0 items-center justify-center font-display text-sm ${state === 'selected' ? 'bg-ink text-saffron' : 'bg-ink text-saffron'}`}>{letter}</span>
      <span className={`min-w-0 flex-1 text-[15px] font-medium ${state === 'removed' ? 'line-through' : ''}`}>{text}</span>
      <span className="flex shrink-0 items-center gap-1 pr-2 text-xs font-semibold"><span aria-hidden="true">{icon ?? detail.icon}</span><span>{label ?? detail.label}</span></span>
    </span>
  </button>;
}
