// DESIGN.md section 4: Woven pattern bands.
type Props = Readonly<{
  variant: 'chevron' | 'stripes' | 'dots';
  className?: string;
}>;

export function PatternBand({ variant, className = '' }: Props) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 32"
      preserveAspectRatio="xMidYMid slice"
      className={`block h-8 w-full ${className}`}
    >
      {variant === 'chevron' ? (
        <g fill="none" stroke="currentColor" className="text-rule">
          <path d="M0 24 12 12 24 24 36 12 48 24 60 12 72 24 84 12 96 24 108 12 120 24 132 12 144 24 156 12 168 24 180 12 192 24 204 12 216 24 228 12 240 24" strokeWidth="4" />
          <path d="M0 8h240" strokeWidth="2" className="text-saffron-soft" />
        </g>
      ) : variant === 'stripes' ? (
        <g>
          <path d="M0 0h40v32H0zM80 0h40v32H80zM160 0h40v32h-40z" className="fill-rule fill-forest-raised" />
          <path d="M40 0h40v32H40zM120 0h40v32h-40zM200 0h40v32h-40z" className="fill-saffron" />
        </g>
      ) : (
        <g className="fill-saffron-soft">
          {Array.from({ length: 12 }, (_, index) => (
            <circle key={index} cx={10 + index * 20} cy="16" r="4" />
          ))}
        </g>
      )}
    </svg>
  );
}
