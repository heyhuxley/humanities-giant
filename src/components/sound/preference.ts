export type SoundPreference = 'on' | 'off';

export function parseStoredPreference(value: unknown): SoundPreference {
  return value === 'on' ? 'on' : 'off';
}

export function serializePreference(preference: SoundPreference): string {
  return preference;
}
