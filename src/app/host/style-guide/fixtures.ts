export const sampleQuestion = {
  text: 'Which of these words did Shakespeare coin?',
  options: ['Eyeball', 'Telephone', 'Astronaut', 'Algorithm'],
};
export const lifelineKinds = [
  { kind: 'fifty_fifty', label: '50:50' },
  { kind: 'phone', label: 'Phone a friend' },
  { kind: 'audience', label: 'Ask the audience' },
  { kind: 'walk_away', label: 'Walk away' },
] as const;
export const normalPoll = [
  { letter: 'A', percent: 42 }, { letter: 'B', percent: 28 },
  { letter: 'C', percent: 20 }, { letter: 'D', percent: 10 },
] as const;
export const zeroPoll = [
  { letter: 'A', percent: 0 }, { letter: 'B', percent: 0 },
  { letter: 'C', percent: 0 }, { letter: 'D', percent: 0 },
] as const;
export const oneHundredPoll = [
  { letter: 'A', percent: 100 }, { letter: 'B', percent: 0 },
  { letter: 'C', percent: 0 }, { letter: 'D', percent: 0 },
] as const;
