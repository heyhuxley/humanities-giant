type Props = Readonly<{ size?: 'sm' | 'md' | 'lg'; decorative?: boolean }>;
// Implements DESIGN.md sections 5, 10 and 12.
export function Emblem({ size = 'md', decorative = false }: Props) { return <img data-stage="emblem" src="/art/emblem.svg" width={size === 'sm' ? 64 : size === 'lg' ? 192 : 112} height={size === 'sm' ? 64 : size === 'lg' ? 192 : 112} alt={decorative ? '' : 'Humanities Giant emblem'} aria-hidden={decorative || undefined}/>; }
