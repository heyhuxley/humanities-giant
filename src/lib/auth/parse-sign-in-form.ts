export type ParseSignInFormResult =
  | { ok: true; email: string; password: string }
  | { ok: false };

export function parseSignInForm(formData: FormData): ParseSignInFormResult {
  const emailValue = formData.get('email');
  const password = formData.get('password');
  if (typeof emailValue !== 'string' || typeof password !== 'string') {
    return { ok: false };
  }

  const email = emailValue.trim();
  if (email.length < 1 || email.length > 254 || password.length < 1 || password.length > 128) {
    return { ok: false };
  }

  return { ok: true, email, password };
}
