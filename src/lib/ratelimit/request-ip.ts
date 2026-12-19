import 'server-only';

import { headers } from 'next/headers';
import { pickClientIp } from './client-ip';

export async function getRequestIp(): Promise<string> {
  try {
    return pickClientIp(await headers());
  } catch {
    return 'unknown';
  }
}
