// DESIGN.md section 5: Emblem seal.
type Props = Readonly<{
  size?: 'sm' | 'md' | 'lg';
  decorative?: boolean;
}>;

export function Emblem({ size = 'md', decorative = false }: Props) {
  const sizeClass = size === 'sm'
    ? 'h-16 w-16'
    : size === 'lg'
      ? 'h-48 w-48 sm:h-64 sm:w-64'
      : 'h-28 w-28 sm:h-36 sm:w-36';

  return (
    <img
      src="/art/emblem.svg"
      data-stage="emblem"
      alt={decorative ? '' : 'Humanities Giant emblem'}
      aria-hidden={decorative ? true : undefined}
      className={`${sizeClass} object-contain`}
    />
  );
}
