const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type ParseQuestionIdResult =
  | { ok: true; id: string }
  | { ok: false };

export function parseQuestionId(formData: FormData): ParseQuestionIdResult {
  const value = formData.get('id');
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    return { ok: false };
  }

  return { ok: true, id: value.toLowerCase() };
}
