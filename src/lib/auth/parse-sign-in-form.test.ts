import { describe, expect, it } from 'vitest';
import { parseSignInForm } from './parse-sign-in-form';

function formWith(email: string, password: string): FormData {
  const formData = new FormData();
  formData.set('email', email);
  formData.set('password', password);
  return formData;
}

describe('parseSignInForm', () => {
  it('trims email and preserves the password', () => {
    expect(parseSignInForm(formWith('  host@example.com  ', 'password'))).toEqual({
      ok: true,
      email: 'host@example.com',
      password: 'password',
    });
  });

  it('accepts an email of 254 characters', () => {
    const email = 'e'.repeat(254);
    expect(parseSignInForm(formWith(email, 'password'))).toEqual({
      ok: true,
      email,
      password: 'password',
    });
  });

  it('rejects an email of 255 characters', () => {
    expect(parseSignInForm(formWith('e'.repeat(255), 'password'))).toEqual({ ok: false });
  });

  it('accepts a password of 128 characters', () => {
    const password = 'p'.repeat(128);
    expect(parseSignInForm(formWith('host@example.com', password))).toEqual({
      ok: true,
      email: 'host@example.com',
      password,
    });
  });

  it('rejects a password of 129 characters', () => {
    expect(parseSignInForm(formWith('host@example.com', 'p'.repeat(129)))).toEqual({ ok: false });
  });

  it('rejects empty values and whitespace-only email', () => {
    expect(parseSignInForm(formWith('', 'password'))).toEqual({ ok: false });
    expect(parseSignInForm(formWith('host@example.com', ''))).toEqual({ ok: false });
    expect(parseSignInForm(formWith('   ', 'password'))).toEqual({ ok: false });
  });

  it('preserves leading and trailing password spaces', () => {
    expect(parseSignInForm(formWith('host@example.com', '  secret  '))).toEqual({
      ok: true,
      email: 'host@example.com',
      password: '  secret  ',
    });
  });

  it('rejects non-string field values', () => {
    const formData = formWith('host@example.com', 'password');
    Object.defineProperty(formData, 'get', {
      value: (field: string) => field === 'email' ? 42 : 'password',
    });
    expect(parseSignInForm(formData)).toEqual({ ok: false });
  });

  it.each([
    ['both fields missing', new FormData()],
    ['email missing', formWithOnly('password', 'secret')],
    ['password missing', formWithOnly('email', 'host@example.com')],
  ])('rejects when %s', (_label, formData) => {
    expect(parseSignInForm(formData)).toEqual({ ok: false });
  });

  it.each(['email', 'password'] as const)('rejects a File in the %s field', (field) => {
    const formData = formWith('host@example.com', 'password');
    formData.set(field, new Blob(['file value']), 'credentials.txt');
    expect(parseSignInForm(formData)).toEqual({ ok: false });
  });
});

function formWithOnly(field: 'email' | 'password', value: string): FormData {
  const formData = new FormData();
  formData.set(field, value);
  return formData;
}
