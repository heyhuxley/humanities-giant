import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const contestantPath = 'src/app/play/[sessionId]/contestant-panel.tsx';
const audiencePath = 'src/app/play/[sessionId]/audience-panel.tsx';
const contestant = readFileSync(contestantPath, 'utf8');
const audience = readFileSync(audiencePath, 'utf8');

describe('player form contracts', () => {
  it('preserves contestant form fields and action states', () => {
    expect(contestant).toMatch(/<input\s+type="hidden"\s+name="sessionId"\s+value=\{sessionId\}/);
    expect(contestant).toMatch(/<input\s+type="hidden"\s+name="option"\s+value=\{tentative\}/);
    expect(contestant).toMatch(/<input\s+type="hidden"\s+name="lifeline"\s+value=\{selectedLifeline\.name\}/);
    expect(contestant).toMatch(/useActionState\(submitAnswer,/);
    expect(contestant).toMatch(/useActionState\(\s*submitLifeline,/);
    expect(contestant).toMatch(/useActionState\(\s*walkAwayAction,/);
  });

  it('preserves audience vote fields and action state', () => {
    expect(audience).toMatch(/<input\s+type="hidden"\s+name="sessionId"\s+value=\{sessionId\}/);
    expect(audience).toMatch(/name="option"\s+value=\{optionIndex\}/);
    expect(audience).toMatch(/useActionState\(voteAction,/);
  });
});
