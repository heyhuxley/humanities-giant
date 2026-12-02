export function supabaseOriginsFor(
  url: string | undefined,
): { https: string; wss: string } | null {
  if (url === undefined) return null;

  try {
    const parsedUrl = new URL(url);
    const host = parsedUrl.host;
    if (
      parsedUrl.protocol !== 'https:' ||
      !parsedUrl.hostname ||
      parsedUrl.username !== '' ||
      parsedUrl.password !== '' ||
      /[;\s*]/.test(host)
    ) {
      return null;
    }

    return {
      https: `https://${host}`,
      wss: `wss://${host}`,
    };
  } catch {
    return null;
  }
}

export function buildEnforcedCsp(): string {
  return [
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join('; ');
}

export function buildReportOnlyCsp(input: {
  supabase: { https: string; wss: string } | null;
  isProduction: boolean;
}): string {
  const scriptSources = ["'self'", "'unsafe-inline'"];
  const connectSources = ["'self'"];

  if (!input.isProduction) scriptSources.push("'unsafe-eval'");
  if (input.supabase) {
    connectSources.push(input.supabase.https, input.supabase.wss);
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    'img-src \'self\' data: blob:',
    "font-src 'self' data:",
    "media-src 'self' blob:",
    `connect-src ${connectSources.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ];

  if (input.isProduction) directives.push('upgrade-insecure-requests');

  return directives.join('; ');
}

export function buildSecurityHeaders(input: {
  supabaseUrl: string | undefined;
  isProduction: boolean;
}): { source: string; headers: { key: string; value: string }[] }[] {
  const supabase = supabaseOriginsFor(input.supabaseUrl);
  const headers = [
    { key: 'Content-Security-Policy', value: buildEnforcedCsp() },
    {
      key: 'Content-Security-Policy-Report-Only',
      value: buildReportOnlyCsp({ supabase, isProduction: input.isProduction }),
    },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    },
  ];

  if (input.isProduction) {
    headers.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' });
  }

  return [{ source: '/(.*)', headers }];
}
