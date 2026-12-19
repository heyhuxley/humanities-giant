export const tokenSwatches = [
  { name: 'ink', hex: '#0C1512' },
  { name: 'forest', hex: '#0F3B2E' },
  { name: 'forest-raised', hex: '#165240' },
  { name: 'rule', hex: '#2D6E58' },
  { name: 'cream', hex: '#FBF3E4' },
  { name: 'cream-muted', hex: '#B7C4B9' },
  { name: 'saffron', hex: '#F4B41A' },
  { name: 'saffron-soft', hex: '#F7CE5B' },
  { name: 'emerald', hex: '#2FBF71' },
  { name: 'terracotta', hex: '#D9593A' },
] as const;

export const questionFixture = {
  text: 'Which of these words did Shakespeare coin?',
  subject: 'Literature',
  badge: 'Q6 of 15',
  options: ['Assassin', 'Lonely', 'Laptop', 'Robot'],
} as const;

export const slabStates = [
  { letter: 'A', text: 'Assassin', state: 'neutral' },
  { letter: 'B', text: 'Lonely', state: 'selected' },
  { letter: 'C', text: 'Laptop', state: 'locked' },
  { letter: 'D', text: 'Robot', state: 'correct' },
] as const;

export const sixSlabStates = [
  { letter: 'A', text: 'Neutral answer', state: 'neutral' },
  { letter: 'B', text: 'Selected answer', state: 'selected' },
  { letter: 'C', text: 'Locked answer', state: 'locked' },
  { letter: 'D', text: 'Correct answer', state: 'correct' },
  { letter: 'A', text: 'Wrong answer', state: 'wrong' },
  { letter: 'B', text: 'Removed answer', state: 'removed' },
] as const;

export const lifelineKinds = [
  { kind: 'fifty_fifty', label: '50:50' },
  { kind: 'phone', label: 'Phone a friend' },
  { kind: 'audience', label: 'Ask the audience' },
  { kind: 'walk_away', label: 'Walk away' },
] as const;

export const audienceNormal = [
  { letter: 'A', percent: 18 },
  { letter: 'B', percent: 42 },
  { letter: 'C', percent: 27 },
  { letter: 'D', percent: 13 },
] as const;

export const audienceZeros = [
  { letter: 'A', percent: 0 },
  { letter: 'B', percent: 0 },
  { letter: 'C', percent: 0 },
  { letter: 'D', percent: 0 },
] as const;

export const audienceHundred = [
  { letter: 'A', percent: 100 },
  { letter: 'B', percent: 0 },
  { letter: 'C', percent: 0 },
  { letter: 'D', percent: 0 },
] as const;
