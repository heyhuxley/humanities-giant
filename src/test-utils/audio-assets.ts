export type AudioAssetInput = {
  name: string;
  size: number;
};

export function checkAudioAssets(
  files: readonly AudioAssetInput[],
  creditsText: string,
  cueNames: readonly string[],
): string[] {
  const issues: string[] = [];
  const diskNames = new Set(files.map((file) => file.name));
  const audioFiles = files.filter((file) => file.name.endsWith('.mp3'));
  const cueFileNames = new Set(cueNames.map((cue) => `${cue}.mp3`));
  const creditFileNames = new Set<string>();

  for (const file of files) {
    if (file.name !== 'CREDITS.md' && !file.name.endsWith('.mp3')) {
      issues.push(`unexpected file: ${file.name}`);
    }
  }

  let fileColumn = -1;
  for (const line of creditsText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed
      .split('|')
      .slice(1, trimmed.endsWith('|') ? -1 : undefined)
      .map((cell) => cell.trim());
    if (fileColumn === -1) {
      fileColumn = cells.indexOf('File');
      continue;
    }
    const cell = cells[fileColumn];
    if (cell === undefined) continue;
    const name = cell.replace(/^`(.*)`$/, '$1');
    if (name.endsWith('.mp3')) creditFileNames.add(name);
  }

  for (const file of audioFiles) {
    if (!cueFileNames.has(file.name)) {
      issues.push(`misnamed audio file: ${file.name}`);
    }
    if (!creditFileNames.has(file.name)) {
      issues.push(`missing credits row: ${file.name}`);
    }
    if (file.size > 400_000) {
      issues.push(`oversized audio file: ${file.name} (${file.size} bytes)`);
    }
  }

  for (const name of creditFileNames) {
    if (!diskNames.has(name)) issues.push(`credits file missing on disk: ${name}`);
  }

  const totalSize = audioFiles.reduce((total, file) => total + file.size, 0);
  if (totalSize > 2_500_000) {
    issues.push(`audio total exceeds budget: ${totalSize} bytes`);
  }

  return issues;
}
