import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAudioAssets } from '../../test-utils/audio-assets';
import { ALL_CUES } from './cue-map';

const creditsFor = (names: readonly string[]) => [
  '| File | Cue | Source | Licence | Author |',
  '|------|-----|--------|---------|--------|',
  ...names.map((name) => `| ${name} | test | test | test | test |`),
].join('\n');

describe('audio asset checks', () => {
  it('identifies a misnamed audio file', () => {
    expect(checkAudioAssets(
      [{ name: 'renamed.mp3', size: 1 }, { name: 'CREDITS.md', size: 1 }],
      creditsFor(['renamed.mp3']),
      ALL_CUES,
    )).toContain('misnamed audio file: renamed.mp3');
  });

  it('identifies an audio file without a credits row', () => {
    expect(checkAudioAssets(
      [{ name: 'question.mp3', size: 1 }, { name: 'CREDITS.md', size: 1 }],
      creditsFor([]),
      ALL_CUES,
    )).toContain('missing credits row: question.mp3');
  });

  it('identifies a credits row with no file on disk', () => {
    expect(checkAudioAssets(
      [{ name: 'CREDITS.md', size: 1 }],
      creditsFor(['question.mp3']),
      ALL_CUES,
    )).toContain('credits file missing on disk: question.mp3');
  });

  it('identifies an oversized audio file', () => {
    expect(checkAudioAssets(
      [{ name: 'question.mp3', size: 400_001 }, { name: 'CREDITS.md', size: 1 }],
      creditsFor(['question.mp3']),
      ALL_CUES,
    )).toContain('oversized audio file: question.mp3 (400001 bytes)');
  });

  it('identifies a total audio budget overrun', () => {
    const names = ALL_CUES.slice(0, 7).map((cue) => `${cue}.mp3`);
    const files = [
      ...names.map((name) => ({ name, size: 400_000 })),
      { name: 'CREDITS.md', size: 1 },
    ];
    expect(checkAudioAssets(files, creditsFor(names), ALL_CUES)).toContain(
      'audio total exceeds budget: 2800000 bytes',
    );
  });

  it('identifies a stray non-audio file', () => {
    expect(checkAudioAssets(
      [{ name: 'notes.txt', size: 1 }, { name: 'CREDITS.md', size: 1 }],
      creditsFor([]),
      ALL_CUES,
    )).toContain('unexpected file: notes.txt');
  });

  it('accepts a clean audio file and matching credits row', () => {
    expect(checkAudioAssets(
      [{ name: 'question.mp3', size: 200_000 }, { name: 'CREDITS.md', size: 1 }],
      creditsFor(['question.mp3']),
      ALL_CUES,
    )).toEqual([]);
  });

  it('checks the real public audio directory and credits', () => {
    const directory = join(process.cwd(), 'public', 'audio');
    const files = readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => ({
        name: entry.name,
        size: statSync(join(directory, entry.name)).size,
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    const credits = readFileSync(join(directory, 'CREDITS.md'), 'utf8');
    const sizes = files
      .filter((file) => file.name.endsWith('.mp3'))
      .map((file) => `${file.name}: ${file.size} bytes`)
      .join(', ');

    expect(
      checkAudioAssets(files, credits, ALL_CUES),
      `Real audio sizes: ${sizes}`,
    ).toEqual([]);
  });
});
