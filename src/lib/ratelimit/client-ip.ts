export function isValidIp(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;

  const octets = value.split('.');
  if (
    octets.length === 4 &&
    octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
  ) {
    return true;
  }

  if (
    value.length > 45 ||
    !value.includes(':') ||
    !/^[0-9A-Fa-f:.]+$/.test(value)
  ) {
    return false;
  }

  try {
    new URL(`http://[${value}]/`);
    return true;
  } catch {
    return false;
  }
}

function readHeader(
  headers: { get(name: string): string | null | undefined },
  name: string,
): unknown {
  try {
    return headers.get(name);
  } catch {
    return undefined;
  }
}

export function pickClientIp(
  headers: { get(name: string): string | null | undefined },
): string {
  const realIp = readHeader(headers, 'x-real-ip');
  if (typeof realIp === 'string') {
    const candidate = realIp.trim();
    if (isValidIp(candidate)) return candidate;
  }

  const forwardedFor = readHeader(headers, 'x-forwarded-for');
  if (typeof forwardedFor !== 'string') return 'unknown';

  const firstForwardedIp = forwardedFor.split(',')[0]?.trim();
  return firstForwardedIp && isValidIp(firstForwardedIp) ? firstForwardedIp : 'unknown';
}
