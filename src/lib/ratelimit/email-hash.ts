import 'server-only';

import { createHash } from 'node:crypto';
import { normalizeEmailForKey } from './rules';

export function hashEmailForKey(email: unknown): string | null {
  const normalized = normalizeEmailForKey(email);
  if (normalized === null) return null;

  return createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}
