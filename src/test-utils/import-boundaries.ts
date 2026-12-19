import { posix } from 'node:path';

const STATIC_IMPORT_PATTERN =
  /\bimport\s+(?:type\s+)?(?:(?:(?!\bimport\s)[\s\S])*?\s+from\s+)?(['"])([^'"]+)\1/g;
const EXPORT_FROM_PATTERN =
  /\bexport\s+(?:type\s+)?(?:\{[\s\S]*?\}|\*|\*\s+as\s+[A-Za-z_$][\w$]*)\s+from\s+(['"])([^'"]+)\1/g;
const DYNAMIC_IMPORT_PATTERN = /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
const REQUIRE_PATTERN = /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g;

const MODULES = {
  admin: 'src/lib/supabase/admin',
  sessionEventDeps: 'src/lib/sessions/session-event-deps',
  answerDeps: 'src/lib/sessions/answer-deps',
  castVote: 'src/lib/sessions/cast-vote',
  playerForms: 'src/lib/sessions/player-forms',
  playerFlows: 'src/lib/sessions/player-flows',
  playerMessages: 'src/lib/sessions/player-messages',
  verifiedUser: 'src/lib/sessions/verified-user',
  playActions: 'src/app/play/[sessionId]/actions',
  knockActions: 'src/app/knock/actions',
  runSessionEvent: 'src/lib/sessions/run-session-event',
  createSession: 'src/lib/sessions/create-session',
  joinSession: 'src/lib/sessions/join-session',
  requireHost: 'src/lib/auth/require-host',
} as const;

function isTestFile(filePath: string): boolean {
  return /\.(?:test\.ts|test\.tsx)$/i.test(filePath.replaceAll('\\', '/'));
}

function normalizedPath(filePath: string): string {
  return posix.normalize(filePath.replaceAll('\\', '/')).replace(/^\.\//, '');
}

function matchesModule(specifier: string, resolved: string, target: string): boolean {
  const normalizedSpecifier = normalizedPath(specifier);
  return resolved === target ||
    resolved.startsWith(`${target}/`) ||
    normalizedSpecifier.replace(/\.(?:tsx?|jsx?)$/i, '') === target ||
    normalizedSpecifier.endsWith(`/${target.slice(target.lastIndexOf('/') + 1)}`);
}

function isUnder(path: string, directory: string): boolean {
  return path === directory || path.startsWith(`${directory}/`);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type ImportReference = {
  filePath: string;
  importedPath: string;
};

export function findIdentifierFiles(
  files: { path: string; source: string }[],
  identifier: string,
): string[] {
  const identifierPattern = new RegExp(`\\b${escapeRegExp(identifier)}\\b`);
  return files
    .filter((file) => !isTestFile(file.path) && /\.(?:ts|tsx)$/i.test(file.path))
    .filter((file) => identifierPattern.test(file.source))
    .map((file) => normalizedPath(file.path))
    .sort();
}

export function findUnexpectedIdentifierFiles(
  files: { path: string; source: string }[],
  identifier: string,
  allowedPaths: string[],
): string[] {
  const allowed = new Set(allowedPaths.map(normalizedPath));
  return findIdentifierFiles(files, identifier).filter((filePath) => !allowed.has(filePath));
}

export function findDirectQuestionIdReads(
  files: { path: string; source: string }[],
): string[] {
  const actionPath = 'src/app/host/questions/actions.ts';
  const directRead = /\bformData\s*\.\s*get\s*\(\s*(['"`])id\1\s*\)/g;
  return files
    .filter((file) => normalizedPath(file.path) === actionPath)
    .flatMap((file) => {
      directRead.lastIndex = 0;
      return [...file.source.matchAll(directRead)].map(() => `${actionPath}:direct-id-read`);
    })
    .sort();
}

export function findSignInParserOrderViolations(
  files: { path: string; source: string }[],
): string[] {
  const pagePath = 'src/app/host/sign-in/page.tsx';
  return files
    .filter((file) => normalizedPath(file.path) === pagePath)
    .filter((file) => {
      const actionStart = file.source.search(/\basync\s+function\s+signIn\s*\(/);
      if (actionStart < 0) return true;
      const actionSource = file.source.slice(actionStart);
      const parserCall = actionSource.search(/\bparseSignInForm\s*\(\s*formData\s*\)/);
      const authCall = actionSource.search(/\.\s*auth\s*\.\s*signInWithPassword\s*\(/);
      return parserCall < 0 || authCall < 0 || parserCall >= authCall;
    })
    .map(() => `${pagePath}:parser-order`)
    .sort();
}

export function findImpureFormParserFiles(
  files: { path: string; source: string }[],
): string[] {
  const parserPaths = new Set([
    'src/lib/questions/parse-question-id.ts',
    'src/lib/auth/parse-sign-in-form.ts',
  ]);
  const forbiddenImports = [
    /^(?:react|react-dom|next)(?:\/|$)/i,
    /supabase/i,
  ];
  const forbiddenText = [
    ['React', /\bReact\b/],
    ['next', /\bnext\b/i],
    ['supabase', /\bsupabase\b/i],
    ['window', /\bwindow\b/],
    ['document', /\bdocument\b/],
    ['Date.now', /\bDate\s*\.\s*now\b/],
    ['Math.random', /\bMath\s*\.\s*random\b/],
  ] as const;

  return files
    .filter((file) => parserPaths.has(normalizedPath(file.path)))
    .flatMap((file) => {
      const filePath = normalizedPath(file.path);
      const violations = extractImports(file.source)
        .filter((specifier) => forbiddenImports.some((pattern) => pattern.test(specifier)))
        .map((specifier) => `${filePath}:import:${specifier}`);
      for (const [label, pattern] of forbiddenText) {
        if (pattern.test(file.source)) violations.push(`${filePath}:text:${label}`);
      }
      return violations;
    })
    .sort();
}

export function findForbiddenPlayerLifelineFields(
  files: { path: string; source: string }[],
): string[] {
  const fieldNames = [
    'hintIsCorrect',
    'removed',
    'hint',
    'percentages',
    'notEnoughVotes',
    'voteCounts',
  ];
  const checkedPaths = [
    'src/lib/sessions/read-public-state.ts',
    'src/lib/sessions/lifeline-view.ts',
    'src/lib/sessions/player-flows.ts',
    'src/lib/sessions/player-forms.ts',
    'src/lib/sessions/player-messages.ts',
  ];
  const allowedFieldsByPath: Record<string, readonly string[]> = {
    'src/components/stage/answer-slab.tsx': ['removed'],
    'src/components/stage/audience-poll.tsx': ['notEnoughVotes'],
    'src/app/play/[sessionId]/page.tsx': [
      'removed',
      'hint',
      'percentages',
      'notEnoughVotes',
    ],
    'src/app/play/[sessionId]/contestant-panel.tsx': ['removed'],
    'src/app/play/[sessionId]/audience-panel.tsx': ['removed'],
    'src/components/lifeline-results.tsx': [
      'removed',
      'hint',
      'percentages',
      'notEnoughVotes',
    ],
    'src/lib/sessions/lifeline-view.ts': [
      'removed',
      'hint',
      'percentages',
      'notEnoughVotes',
    ],
    'src/lib/sessions/read-public-state.ts': [
      'removed',
      'hint',
      'percentages',
      'notEnoughVotes',
    ],
  };

  return files
    .filter((file) => !isTestFile(file.path) && /\.(?:ts|tsx)$/i.test(file.path))
    .filter((file) =>
      isUnder(normalizedPath(file.path), 'src/app/play') ||
      isUnder(normalizedPath(file.path), 'src/components') ||
      checkedPaths.includes(normalizedPath(file.path)),
    )
    .flatMap((file) => {
      const filePath = normalizedPath(file.path);
      return fieldNames
      .filter((fieldName) => {
        if (allowedFieldsByPath[filePath]?.includes(fieldName)) return false;
        const escaped = escapeRegExp(fieldName);
        const fieldPattern = new RegExp(
          `(?:\\.\\s*${escaped}\\b|\\b${escaped}\\s*\\??\\s*:|` +
            `['"]${escaped}['"]\\s*:|\\[\\s*['"]${escaped}['"]\\s*\\]|` +
            `[,{]\\s*${escaped}\\s*(?=[,}\\s]))`,
        );
        return fieldPattern.test(file.source);
      })
      .map((fieldName) => `${filePath}:${fieldName}`);
    })
    .sort();
}

export function findImportsFromDirectories(
  files: { path: string; source: string }[],
  importerDirectories: string[],
  blockedDirectories: string[],
): ImportReference[] {
  return files
    .filter((file) => importerDirectories.some((directory) =>
      isUnder(normalizedPath(file.path), directory),
    ))
    .flatMap((file) => extractImports(file.source)
      .map((specifier) => resolveSpecifier(specifier, file.path))
      .filter((importedPath) => blockedDirectories.some((directory) =>
        isUnder(importedPath, directory),
      ))
      .map((importedPath) => ({
        filePath: normalizedPath(file.path),
        importedPath,
      })));
}

export function findImportsOfFiles(
  files: { path: string; source: string }[],
  importerDirectories: string[],
  blockedFiles: string[],
): ImportReference[] {
  const blocked = new Set(blockedFiles.map((filePath) =>
    normalizedPath(filePath).replace(/\.(?:tsx?|jsx?)$/i, ''),
  ));
  return files
    .filter((file) => importerDirectories.some((directory) =>
      isUnder(normalizedPath(file.path), directory),
    ))
    .flatMap((file) => extractImports(file.source)
      .map((specifier) => resolveSpecifier(specifier, file.path))
      .filter((importedPath) => blocked.has(importedPath))
      .map((importedPath) => ({
        filePath: normalizedPath(file.path),
        importedPath,
      })));
}

export function isActionFile(path: string): boolean {
  return isUnder(path, 'src/app') && path.split('/').at(-1) === 'actions.ts';
}

export function isTypeOnlyImport(source: string, specifier: string): boolean {
  const escaped = specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    `\\bimport\\s+type\\s+(?:(?:(?!\\bimport\\s)[\\s\\S])*?\\s+from\\s+)?(['"])${escaped}\\1`,
  ).test(source);
}

export function extractImports(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    STATIC_IMPORT_PATTERN,
    EXPORT_FROM_PATTERN,
    DYNAMIC_IMPORT_PATTERN,
    REQUIRE_PATTERN,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const specifier = match[2];
      if (specifier !== undefined) specifiers.push(specifier);
    }
  }

  return specifiers;
}

export function resolveSpecifier(specifier: string, importerPath: string): string {
  const normalizedSpecifier = specifier.replaceAll('\\', '/');
  let resolved: string;
  if (normalizedSpecifier.startsWith('@/')) {
    resolved = `src/${normalizedSpecifier.slice(2)}`;
  } else if (normalizedSpecifier.startsWith('.')) {
    resolved = posix.normalize(posix.join(posix.dirname(normalizedPath(importerPath)), normalizedSpecifier));
  } else {
    resolved = posix.normalize(normalizedSpecifier);
  }

  return resolved
    .replace(/\.(?:d\.)?(?:tsx?|jsx?|mjs|cjs)$/i, '')
    .replace(/\/index$/i, '');
}

export function isClientFile(source: string): boolean {
  let remaining = source.replace(/^\uFEFF/, '').trimStart();
  while (remaining.startsWith('//') || remaining.startsWith('/*')) {
    if (remaining.startsWith('//')) {
      const newline = remaining.indexOf('\n');
      remaining = newline === -1 ? '' : remaining.slice(newline + 1).trimStart();
    } else {
      const commentEnd = remaining.indexOf('*/');
      if (commentEnd === -1) return false;
      remaining = remaining.slice(commentEnd + 2).trimStart();
    }
  }

  return /^(?:'use client'|"use client")(?:\s*;)?(?:\s|$)/.test(remaining);
}

export function findAnswerDataFiles(
  files: { path: string; source: string }[],
): string[] {
  const answerTable = 'question' + '_answers';
  const answerColumn = 'correct' + '_index';
  return files
    .filter((file) => !isTestFile(file.path) && /\.(?:ts|tsx)$/i.test(file.path))
    .filter((file) => file.source.includes(answerTable) || file.source.includes(answerColumn))
    .map((file) => normalizedPath(file.path))
    .sort();
}

export function findVotesTableReads(
  files: { path: string; source: string }[],
): string[] {
  const votesTablePattern = /\.from\s*\(\s*(['"`])votes\1\s*\)/g;
  return files
    .filter((file) => !isTestFile(file.path) && /\.(?:ts|tsx)$/i.test(file.path))
    .filter((file) => {
      votesTablePattern.lastIndex = 0;
      return votesTablePattern.test(file.source);
    })
    .map((file) => normalizedPath(file.path))
    .sort();
}

export function isExactVotesRead(source: string): boolean {
  const exactVotesChain = /\.from\s*\(\s*(['"`])votes\1\s*\)\s*\.select\s*\(\s*(['"`])option_index\2\s*\)\s*\.eq\s*\(\s*(['"`])session_id\3\s*,\s*[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*\)\s*\.eq\s*\(\s*(['"`])position\4\s*,\s*[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*\)\s*;/;
  return exactVotesChain.test(source);
}

export function findParticipantIdentifierMatches(source: string): string[] {
  const matches: string[] = [];
  if (/\bparticipant_id\b/.test(source)) matches.push('participant_id');
  if (/\bparticipantId\b/.test(source)) matches.push('participantId');
  return matches;
}

export function findStageBoundaryViolations(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenIdentifiers = [
    {
      name: ['correct', 'Index'].join(''),
      pattern: new RegExp(`\\b${['correct', 'Index'].join('')}\\b`),
    },
    {
      name: ['correct', '_index'].join(''),
      pattern: new RegExp(`\\b${['correct', '_index'].join('')}\\b`),
    },
    {
      name: ['hint', 'Is', 'Correct'].join(''),
      pattern: new RegExp(`\\b${['hint', 'Is', 'Correct'].join('')}\\b`),
    },
    {
      name: ['session', '_private'].join(''),
      pattern: new RegExp(`\\b${['session', '_private'].join('')}\\b`),
    },
    {
      name: ['question', '_answers'].join(''),
      pattern: new RegExp(`\\b${['question', '_answers'].join('')}\\b`),
    },
    {
      name: ['participant', '_id'].join(''),
      pattern: new RegExp(`\\b${['participant', '_id'].join('')}\\b`),
    },
    {
      name: ['vo', 'tes'].join(''),
      pattern: /(?:\b[A-Za-z_$][\w$]*\.votes\b|\b(?:const|let|var)\s+votes\b|\b(?:const|let|var)\s*\{[^}]*\bvotes\b|\bvotes\s*:)/,
    },
  ];
  const forbiddenDirectories = ['src/lib/supabase', 'src/lib/auth', 'src/game'];
  const forbiddenModules = [
    'src/lib/sessions/run-session-event',
    'src/lib/supabase/admin',
  ];

  return files
    .filter((file) =>
      isUnder(normalizedPath(file.path), 'src/components/stage') &&
      !isTestFile(file.path) &&
      (file.path.endsWith('.ts') || file.path.endsWith('.tsx')),
    )
    .flatMap((file) => {
      const filePath = normalizedPath(file.path);
      const textViolations = forbiddenIdentifiers
        .filter((identifier) => identifier.pattern.test(file.source))
        .map((identifier) => `${filePath}:text:${identifier.name}`);
      const importViolations = extractImports(file.source)
        .filter((specifier) => {
          const importedPath = resolveSpecifier(specifier, file.path);
          const forbiddenDirectory = forbiddenDirectories.some((directory) =>
            isUnder(importedPath, directory),
          );
          const forbiddenModule = forbiddenModules.some((module) =>
            importedPath === module || importedPath.startsWith(`${module}/`),
          );
          const importedName = specifier.split('/').at(-1)?.replace(/[.]tsx?$/i, '');
          return forbiddenDirectory || forbiddenModule || importedName === 'actions';
        })
        .map((specifier) => `${filePath}:import:${specifier}`);
      return [...textViolations, ...importViolations];
    })
    .sort();
}

export function findMotionIdentifierViolations(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenIdentifiers = [
    ['correct', 'Index'].join(''),
    ['correct', '_index'].join(''),
    ['hint', 'IsCorrect'].join(''),
    'votes',
    ['participant', '_id'].join(''),
    ['session', '_private'].join(''),
    ['question', '_answers'].join(''),
    'Date.now',
    'Math.random',
  ];

  return files
    .filter((file) =>
      isUnder(normalizedPath(file.path), 'src/components/motion') &&
      /\.(?:ts|tsx)$/i.test(file.path),
    )
    .flatMap((file) => {
      const filePath = normalizedPath(file.path);
      return forbiddenIdentifiers
        .filter((identifier) => {
          const pattern = new RegExp(`\\b${escapeRegExp(identifier)}\\b`);
          return pattern.test(file.source);
        })
        .map((identifier) => `${filePath}:text:${identifier}`);
    })
    .sort();
}

export function findMotionImportViolations(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenDirectories = [
    'src/lib/supabase',
    'src/lib/auth',
    'src/game',
  ];
  const forbiddenModules = [
    'src/lib/sessions/run-session-event',
  ];

  return files
    .filter((file) => isUnder(normalizedPath(file.path), 'src/components/motion'))
    .flatMap((file) => extractImports(file.source)
      .map((specifier) => resolveSpecifier(specifier, file.path))
      .filter((importedPath) =>
        forbiddenDirectories.some((directory) =>
          isUnder(importedPath, directory),
        ) ||
        forbiddenModules.some((module) =>
          importedPath === module || importedPath.startsWith(`${module}/`),
        ) ||
        isUnder(importedPath, 'src/app') ||
        specifierBaseName(importedPath) === 'actions',
      )
      .map((specifier) => `${normalizedPath(file.path)}:import:${specifier}`),
    )
    .sort();
}

export function findMotionLibImportViolations(
  files: { path: string; source: string }[],
): string[] {
  return files
    .filter((file) => isUnder(normalizedPath(file.path), 'src/components/motion'))
    .flatMap((file) => extractImports(file.source)
      .filter((specifier) => isUnder(resolveSpecifier(specifier, file.path), 'src/lib'))
      .filter((specifier) => {
        if (resolveSpecifier(specifier, file.path) !== 'src/lib/sessions/ladder-view') {
          return true;
        }
        const escaped = escapeRegExp(specifier);
        const allowedImport = new RegExp(
          `\\bimport\\s*\\{\\s*formatNaira\\s*\\}\\s*from\\s*(['"])${escaped}\\1`,
        );
        return !allowedImport.test(file.source);
      })
      .map((specifier) => `${normalizedPath(file.path)}:import:${specifier}`),
    )
    .sort();
}

export function findMotionMarkupMutationViolations(
  files: { path: string; source: string }[],
): string[] {
  return files
    .filter((file) => isUnder(normalizedPath(file.path), 'src/components/motion'))
    .flatMap((file) => {
      const filePath = normalizedPath(file.path);
      const violations: string[] = [];
      if (/\b(?:innerHTML|insertAdjacentHTML)\b/.test(file.source)) {
        violations.push(`${filePath}:html-mutation`);
      }
      if (
        filePath !== 'src/components/motion/run-motion.ts' &&
        /\.textContent\s*=/.test(file.source)
      ) {
        violations.push(`${filePath}:text-content-assignment`);
      }
      return violations;
    })
    .sort();
}

export function findMotionForbiddenObjectKeyViolations(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenKey = /\b(?:width|height|top|left|right|bottom|margin|padding|filter|color|backgroundColor)\s*:/;
  return files
    .filter((file) => normalizedPath(file.path) === 'src/components/motion/run-motion.ts')
    .filter((file) => forbiddenKey.test(file.source))
    .map((file) => `${normalizedPath(file.path)}:forbidden-object-key`)
    .sort();
}

export function findCountUpOverlayChildren(
  files: { path: string; source: string }[],
): string[] {
  const overlayElement = /<([A-Za-z][\w.]*)\b(?=[^>]*\bdata-countup-overlay\b)[^>]*>([\s\S]*?)<\/\1\s*>/g;
  return files.flatMap((file) => {
    const violations: string[] = [];
    for (const match of file.source.matchAll(overlayElement)) {
      if ((match[2] ?? '').trim() !== '') {
        violations.push(`${normalizedPath(file.path)}:countup-overlay-has-children`);
      }
    }
    return violations;
  }).sort();
}

function specifierBaseName(specifier: string): string {
  return specifier
    .split('/')
    .at(-1)
    ?.replace(/[.]tsx?$/i, '') ?? '';
}

export function findPureMotionBoundaryViolations(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenImports = ['react', 'next', 'gsap', '@gsap/react'];
  const forbiddenText = [
    'Date.now',
    'Math.random',
    'setTimeout',
    'setInterval',
    'window',
    'document',
  ];

  return files
    .filter((file) =>
      (
        normalizedPath(file.path) === 'src/components/motion/motion-plan.ts' ||
        normalizedPath(file.path) === 'src/components/motion/motion-timings.ts' ||
        normalizedPath(file.path) === 'src/components/motion/motion-steps.ts' ||
        normalizedPath(file.path) === 'src/components/motion/count-up.ts'
      ),
    )
    .flatMap((file) => {
      const violations: string[] = [];
      for (const specifier of extractImports(file.source)) {
        if (
          forbiddenImports.includes(specifier) ||
          specifier.startsWith('react/') ||
          specifier.startsWith('next/') ||
          specifier.startsWith('gsap/')
        ) {
          violations.push(`${normalizedPath(file.path)}:import:${specifier}`);
        }
      }
      for (const forbidden of forbiddenText) {
        if (file.source.includes(forbidden)) {
          violations.push(`${normalizedPath(file.path)}:text:${forbidden}`);
        }
      }
      return violations;
    })
    .sort();
}

export function findSoundBoundaryViolations(
  files: { path: string; source: string }[],
): string[] {
  const violations: string[] = [];
  const soundDirectory = 'src/components/sound';
  const enginePath = `${soundDirectory}/sound-engine.ts`;
  const mathPath = `${soundDirectory}/engine-math.ts`;
  const cueMapPath = `${soundDirectory}/cue-map.ts`;
  const controllerPath = `${soundDirectory}/sound-controller.tsx`;
  const pureMathTokens = [
    'React',
    'window',
    'document',
    'AudioContext',
    'Date.now',
    'Math.random',
    'setTimeout',
    'setInterval',
  ];
  const bedDefinitions = /^\s*export\s+const\s+(?:BED_CUES|BED_PHASE|BED_FADE_IN_MS|BED_FADE_OUT_MS|BED_GAIN|BED_DUCK_GAIN|BED_DUCK_RESTORE_MS|BED_SAFETY_MAX_MS|BED_FALLBACKS)\b/m;

  for (const file of files) {
    const filePath = normalizedPath(file.path);
    if (isUnder(filePath, soundDirectory)) {
      if (/\b(?:setTimeout|setInterval)\b/.test(file.source)) {
        violations.push(`${filePath}:timer`);
      }
      if (!isTestFile(filePath)) {
        for (const forbidden of [
          ['correct', 'Index'].join(''),
          ['correct', '_index'].join(''),
          'hintIsCorrect',
          'votes',
          'participant_id',
          ['session', '_private'].join(''),
          ['question', '_answers'].join(''),
        ]) {
          if (new RegExp(`\\b${escapeRegExp(forbidden)}\\b`).test(file.source)) {
            violations.push(`${filePath}:text:${forbidden}`);
          }
        }
        for (const specifier of extractImports(file.source)) {
          if (specifier === 'react' || specifier.startsWith('react/')) continue;
          if (specifier.startsWith('.')) {
            const resolved = resolveSpecifier(specifier, filePath);
            if (isUnder(resolved, soundDirectory)) continue;
          }
          violations.push(`${filePath}:import:${specifier}`);
        }
      }
      if (filePath === mathPath || filePath === cueMapPath) {
        for (const specifier of extractImports(file.source)) {
          if (specifier === 'react' || specifier.startsWith('react/')) {
            violations.push(`${filePath}:import:${specifier}`);
          }
        }
        for (const token of pureMathTokens) {
          if (file.source.includes(token)) violations.push(`${filePath}:text:${token}`);
        }
      }
    }

    if (
      !isTestFile(filePath) &&
      !filePath.startsWith('src/test-utils/') &&
      !isUnder(filePath, soundDirectory)
    ) {
      if (bedDefinitions.test(file.source)) {
        violations.push(`${filePath}:bed-definition`);
      }
      if (
        /\.\s*(?:startBed|stopBed)\s*\(/.test(file.source) ||
        /\b(?:startBed|stopBed)\s*\(/.test(file.source)
      ) {
        violations.push(`${filePath}:bed-engine-call`);
      }
    }

    if (filePath === controllerPath) {
      const allowedDataPhaseUses = file.source
        .replace("attributeFilter: ['data-phase']", '')
        .replaceAll("getAttribute('data-phase')", '');
      if (allowedDataPhaseUses.includes('data-phase')) {
        violations.push(`${filePath}:data-phase-use`);
      }
    }

    if (
      !isTestFile(filePath) &&
      !filePath.startsWith('src/test-utils/') &&
      filePath !== enginePath &&
      (
        /\bAudioContext\b/.test(file.source) ||
        /new\s+Audio\s*\(/.test(file.source) ||
        /\bfetch\s*\(\s*(?:CUE_FILE\s*\(|['"`]\/audio\/)/.test(file.source)
      )
    ) {
      violations.push(`${filePath}:audio-api`);
    }
  }

  return violations.sort();
}

export function extractDataAttributeSelectors(source: string): string[] {
  const selectors = new Set<string>();
  const stringPattern = /(['"`])([^'"`\n]*\[[^\]'`\n]+\][^'"`\n]*)\1/g;
  for (const match of source.matchAll(stringPattern)) {
    const value = match[2] ?? '';
    for (const selectorMatch of value.matchAll(/\[[^\]]*data-[^\]]*\]/g)) {
      selectors.add(selectorMatch[0]);
    }
  }
  return [...selectors].sort();
}

export type DataAttributeEmitter = {
  filePath: string;
  line: number;
  kind: 'exact' | 'name-only' | 'dynamic';
  literalLine?: number;
};

function stripCommentLikeText(source: string): string {
  let result = '';
  let index = 0;
  let quote: '"' | "'" | '`' | null = null;

  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];

    if (quote !== null) {
      result += char;
      if (char === '\\' && index + 1 < source.length) {
        result += source[index + 1];
        index += 2;
        continue;
      }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }

    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      result += char;
      index += 1;
      continue;
    }
    if (char === '/' && next === '/') {
      result += '  ';
      index += 2;
      while (index < source.length && source[index] !== '\n') {
        result += source[index] === '\r' ? '\r' : ' ';
        index += 1;
      }
      continue;
    }
    if (char === '/' && next === '*') {
      result += '  ';
      index += 2;
      while (index < source.length) {
        if (source[index] === '*' && source[index + 1] === '/') {
          result += '  ';
          index += 2;
          break;
        }
        result += source[index] === '\n' || source[index] === '\r'
          ? source[index]
          : ' ';
        index += 1;
      }
      continue;
    }
    result += char;
    index += 1;
  }
  return result;
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source[cursor] === '\n') line += 1;
  }
  return line;
}

function eligibleEmitterFile(filePath: string): boolean {
  const path = normalizedPath(filePath);
  if (!/\.(?:tsx?|jsx?)$/i.test(path)) return false;
  if (!/\.(?:ts|tsx)$/i.test(path)) return false;
  if (isTestFile(path)) return false;
  if (path.startsWith('src/test-utils/')) return false;
  if (
    isUnder(path, 'src/components/motion') &&
    path !== 'src/components/motion/stage-motion.tsx'
  ) return false;
  return isUnder(path, 'src/app') || isUnder(path, 'src/components');
}

function jsxOpeningTagRanges(source: string): { start: number; end: number; text: string }[] {
  const ranges: { start: number; end: number; text: string }[] = [];
  let index = 0;
  while (index < source.length) {
    if (source[index] !== '<') {
      index += 1;
      continue;
    }
    const tagName = source.slice(index + 1).match(/^[A-Za-z][\w.]*/);
    if (tagName === null) {
      index += 1;
      continue;
    }
    let cursor = index + 1;
    let braceDepth = 0;
    let quote: '"' | "'" | null = null;
    for (; cursor < source.length; cursor += 1) {
      const char = source[cursor];
      if (quote !== null) {
        if (char === quote) quote = null;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if (char === '{') braceDepth += 1;
      if (char === '}') braceDepth = Math.max(0, braceDepth - 1);
      if (char === '>' && braceDepth === 0) break;
    }
    if (cursor < source.length) {
      ranges.push({
        start: index,
        end: cursor + 1,
        text: source.slice(index + 1, cursor + 1),
      });
      index = cursor + 1;
    } else {
      break;
    }
  }
  return ranges;
}

type ParsedAttribute = {
  name: string;
  kind: 'bare' | 'string' | 'braced-string' | 'expression';
  value?: string;
  start: number;
};

function parseAttributes(tagText: string, tagStart: number): ParsedAttribute[] {
  const attributes: ParsedAttribute[] = [];
  const attributePattern = /(?:^|\s)([A-Za-z_:][\w:-]*)\s*=/g;
  for (const match of tagText.matchAll(attributePattern)) {
    const name = match[1];
    if (name === undefined) continue;
    const equalsIndex = (match.index ?? 0) + match[0].lastIndexOf('=');
    let cursor = equalsIndex + 1;
    while (/\s/.test(tagText[cursor] ?? '')) cursor += 1;
    const char = tagText[cursor];
    if (char === '"' || char === "'") {
      const quote = char;
      const valueStart = cursor + 1;
      const valueEnd = tagText.indexOf(quote, valueStart);
      if (valueEnd >= 0) {
        attributes.push({
          name,
          kind: 'string',
          value: tagText.slice(valueStart, valueEnd),
          start: tagStart + 1 + (match.index ?? 0),
        });
      }
      continue;
    }
    if (char === '{') {
      let braceDepth = 0;
      let end = cursor;
      let quote: '"' | "'" | null = null;
      for (; end < tagText.length; end += 1) {
        const inner = tagText[end];
        if (quote !== null) {
          if (inner === quote) quote = null;
          continue;
        }
        if (inner === '"' || inner === "'") {
          quote = inner;
          continue;
        }
        if (inner === '{') braceDepth += 1;
        if (inner === '}') {
          braceDepth -= 1;
          if (braceDepth === 0) break;
        }
      }
      const inner = tagText.slice(cursor + 1, end).trim();
      const stringMatch = inner.match(/^(['"])(.*?)\1$/);
      attributes.push({
        name,
        kind: stringMatch === null ? 'expression' : 'braced-string',
        value: stringMatch === null ? undefined : stringMatch[2],
        start: tagStart + 1 + (match.index ?? 0),
      });
    }
  }

  const barePattern = /(?:^|\s)(data-[\w-]+)(?=\s*(?:\/|>|\s|$))/g;
  for (const match of tagText.matchAll(barePattern)) {
    const name = match[1];
    if (name === undefined || attributes.some((attribute) => attribute.name === name)) continue;
    attributes.push({
      name,
      kind: 'bare',
      start: tagStart + 1 + (match.index ?? 0),
    });
  }
  return attributes;
}

export function findDataAttributeEmitters(
  selector: string,
  sources: { path: string; source: string }[],
): DataAttributeEmitter[] {
  const attributes = [...selector.matchAll(/\[([a-zA-Z][\w-]*)(?:=["']([^"']+)["'])?\]/g)]
    .map((match) => ({ name: match[1], value: match[2] }));
  if (attributes.length === 0) return [];

  const emitters: DataAttributeEmitter[] = [];
  for (const file of sources) {
    if (!eligibleEmitterFile(file.path)) continue;
    const cleaned = stripCommentLikeText(file.source);
    const tagRanges = jsxOpeningTagRanges(cleaned);
    for (const attribute of attributes) {
      let foundForAttribute = false;
      for (const range of tagRanges) {
        for (const parsed of parseAttributes(range.text, range.start)) {
          if (parsed.name !== attribute.name) continue;
          if (attribute.value === undefined) {
            emitters.push({
              filePath: normalizedPath(file.path),
              line: lineAt(cleaned, parsed.start),
              kind: 'name-only',
            });
            foundForAttribute = true;
            continue;
          }
          if (
            (parsed.kind === 'string' || parsed.kind === 'braced-string') &&
            parsed.value === attribute.value
          ) {
            emitters.push({
              filePath: normalizedPath(file.path),
              line: lineAt(cleaned, parsed.start),
              kind: 'exact',
            });
            foundForAttribute = true;
            continue;
          }
          if (parsed.kind === 'expression') {
            const literalPattern = new RegExp(
              `(['"])${escapeRegExp(attribute.value)}\\1`,
            );
            const literalMatch = cleaned.match(literalPattern);
            if (literalMatch !== null) {
              emitters.push({
                filePath: normalizedPath(file.path),
                line: lineAt(cleaned, parsed.start),
                kind: 'dynamic',
                literalLine: lineAt(cleaned, literalMatch.index ?? 0),
              });
              foundForAttribute = true;
            }
          }
        }
      }
      if (foundForAttribute) continue;
    }
  }

  return emitters
    .filter((emitter, index, list) =>
      list.findIndex((item) =>
        item.filePath === emitter.filePath &&
        item.line === emitter.line &&
        item.kind === emitter.kind,
      ) === index,
    )
    .sort((a, b) =>
      a.filePath.localeCompare(b.filePath) ||
      a.line - b.line ||
      a.kind.localeCompare(b.kind),
    );
}

export function dataAttributeSelectorMatchesSources(
  selector: string,
  sources: { path: string; source: string }[],
): boolean {
  const attributes = [...selector.matchAll(/\[([a-zA-Z][\w-]*)(?:=["']([^"']+)["'])?\]/g)];
  if (attributes.length === 0) return false;
  return attributes.every((attribute) =>
    findDataAttributeEmitters(
      `[${attribute[1]}${attribute[2] === undefined ? '' : `="${attribute[2]}"`}]`,
      sources,
    ).length > 0,
  );
}

export function findGsapImportViolations(
  files: { path: string; source: string }[],
): string[] {
  return files
    .flatMap((file) => extractImports(file.source)
      .filter((specifier) =>
        specifier === 'gsap' ||
        specifier === '@gsap/react' ||
        specifier.startsWith('gsap/') ||
        specifier.startsWith('@gsap/react/'),
      )
      .filter(() => !isUnder(normalizedPath(file.path), 'src/components/motion'))
      .map((specifier) => `${normalizedPath(file.path)}:import:${specifier}`),
    )
    .sort();
}

export function findForbiddenMotionLibraryFeatures(
  files: { path: string; source: string }[],
): string[] {
  const forbiddenIdentifier = ['Split', 'Text'].join('');
  const forbiddenImport = `gsap/${forbiddenIdentifier}`;
  const identifierPattern = new RegExp(`\\b${escapeRegExp(forbiddenIdentifier)}\\b`);

  return files.flatMap((file) => {
    const filePath = normalizedPath(file.path);
    const violations = extractImports(file.source)
      .filter((specifier) => specifier === forbiddenImport)
      .map((specifier) => `${filePath}:import:${specifier}`);
    if (identifierPattern.test(file.source)) {
      violations.push(`${filePath}:identifier:${forbiddenIdentifier}`);
    }
    return violations;
  }).sort();
}

function findClosingBrace(source: string, openBraceIndex: number): number {
  let depth = 0;
  for (let index = openBraceIndex; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return source.length;
}

export function findCssKeyframesOutsideMotionPreference(source: string): string[] {
  const mediaRanges = [...source.matchAll(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/g)]
    .map((match) => {
      const start = match.index ?? 0;
      const openBrace = start + match[0].lastIndexOf('{');
      return { start, end: findClosingBrace(source, openBrace) };
    });

  return [...source.matchAll(/@keyframes\s+([-\w]+)/g)]
    .filter((match) => {
      const index = match.index ?? 0;
      return !mediaRanges.some((range) => index > range.start && index < range.end);
    })
    .map((match) => `@keyframes ${match[1]} outside reduced motion preference`);
}

export function findMotionTransitionsOutsideMotionPreference(source: string): string[] {
  const mediaRanges = [...source.matchAll(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/g)]
    .map((match) => {
      const start = match.index ?? 0;
      const openBrace = start + match[0].lastIndexOf('{');
      return { start, end: findClosingBrace(source, openBrace) };
    });
  const violations: string[] = [];
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g;

  for (const match of source.matchAll(rulePattern)) {
    const selector = (match[1] ?? '').trim();
    const declarations = match[2] ?? '';
    if (!/\btransition(?:-[\w]+)?\s*:/.test(declarations)) continue;
    if (!/(?:\[data-slab\]|\[data-countup-overlay\]|\[data-bar\])/.test(selector)) continue;
    if (selector.includes('[data-motion-running')) continue;

    const index = match.index ?? 0;
    if (!mediaRanges.some((range) => index > range.start && index < range.end)) {
      violations.push(`motion transition outside reduced motion preference: ${selector}`);
    }
  }
  return violations;
}

export function findRawCssColorLiteralViolations(source: string): string[] {
  const themeStart = source.indexOf('@theme inline');
  let tokenSource = source;
  if (themeStart >= 0) {
    const openBrace = source.indexOf('{', themeStart);
    if (openBrace >= 0) {
      const end = findClosingBrace(source, openBrace);
      tokenSource = `${source.slice(0, themeStart)}${source.slice(end + 1)}`;
    }
  }

  return [...tokenSource.matchAll(/#[\da-f]{3,8}\b|\b(?:rgb|hsl)a?\s*\(/gi)]
    .map((match) => `raw CSS color literal: ${match[0]}`);
}

export function findRawColorLiteralFiles(
  files: { path: string; source: string }[],
): string[] {
  return files
    .filter((file) => !isTestFile(file.path) && file.path.endsWith('.tsx'))
    .filter((file) => {
      const path = normalizedPath(file.path);
      return isUnder(path, 'src/components') || isUnder(path, 'src/app');
    })
    .filter((file) => {
      const path = normalizedPath(file.path);
      const rawColors = [...file.source.matchAll(/#[0-9a-fA-F]{3,8}|(?:rgb|hsl)[ ]*[(]/gi)];
      const viewportColors = [
        ...file.source.matchAll(/\bthemeColor\s*:\s*(['"])#12100E\1/g),
      ];
      const onlyViewportThemeColor =
        path === 'src/app/layout.tsx' &&
        rawColors.length === 1 &&
        rawColors[0]?.[0] === '#12100E' &&
        viewportColors.length === 1;
      return rawColors.length > 0 && !onlyViewportThemeColor;
    })
    .map((file) => normalizedPath(file.path))
    .sort();
}

export function findInvalidClientStageFiles(
  files: { path: string; source: string }[],
): string[] {
  const onClickPropPattern = /onClick[ ]*[?]?[ ]*:|onClick[ ]*=/;
  const allowedClientStageFiles = new Set([
    'src/components/stage/giant-backdrop.tsx',
  ]);
  return files
    .filter((file) =>
      isUnder(normalizedPath(file.path), 'src/components/stage') &&
      !isTestFile(file.path) &&
      (file.path.endsWith('.ts') || file.path.endsWith('.tsx')),
    )
    .filter((file) =>
      isClientFile(file.source) &&
      !allowedClientStageFiles.has(normalizedPath(file.path)) &&
      !onClickPropPattern.test(file.source),
    )
    .map((file) => normalizedPath(file.path))
    .sort();
}

export type DynamicFromCall = {
  filePath: string;
  line: number;
  receiver: string;
  argument: string;
  excluded: boolean;
};

export type DynamicFromResult = {
  hits: DynamicFromCall[];
  violations: DynamicFromCall[];
  exclusions: DynamicFromCall[];
};

function readQuotedArgument(source: string, start: number): { quote: string; end: number } | null {
  const quote = source[start];
  if (quote !== "'" && quote !== '"' && quote !== '`') return null;

  for (let index = start + 1; index < source.length; index += 1) {
    if (quote === '`' && source[index] === '$' && source[index + 1] === '{') return null;
    if (source[index] === '\\') {
      index += 1;
      continue;
    }
    if (source[index] === quote) return { quote, end: index + 1 };
  }
  return null;
}

export function findDynamicFromCalls(
  files: { path: string; source: string }[],
): DynamicFromResult {
  const excludedReceivers = new Set(['Array', 'Buffer', 'Uint8Array', 'Object']);
  const hits: DynamicFromCall[] = [];
  const violations: DynamicFromCall[] = [];
  const exclusions: DynamicFromCall[] = [];

  for (const file of files) {
    if (isTestFile(file.path) || !/\.(?:ts|tsx)$/i.test(file.path)) continue;
    const pattern = /\.from\s*\(/g;
    for (const match of file.source.matchAll(pattern)) {
      const matchIndex = match.index ?? 0;
      const prefix = file.source.slice(0, matchIndex);
      const receiverMatch = prefix.match(/([A-Za-z_$][\w$]*)\s*$/);
      const receiver = receiverMatch?.[1] ?? '<unknown>';
      if (
        normalizedPath(file.path) === 'src/components/motion/run-motion.ts' &&
        receiver === 'timeline'
      ) continue;
      const argumentStart = matchIndex + match[0].length;
      let firstArgumentIndex = argumentStart;
      while (/[\s]/.test(file.source[firstArgumentIndex] ?? '')) firstArgumentIndex += 1;
      const remaining = file.source.slice(firstArgumentIndex);
      const quoted = readQuotedArgument(file.source, firstArgumentIndex);
      const excluded = excludedReceivers.has(receiver);
      const line = file.source.slice(0, matchIndex).split('\n').length;
      const hit: DynamicFromCall = {
        filePath: normalizedPath(file.path),
        line,
        receiver,
        argument: remaining.slice(0, 80),
        excluded,
      };
      hits.push(hit);
      if (excluded) {
        exclusions.push(hit);
      } else if (quoted === null) {
        violations.push(hit);
      }
    }
  }

  return { hits, violations, exclusions };
}

export function checkBoundaries(
  files: { path: string; source: string }[],
): { file: string; rule: string; specifier: string }[] {
  const violations: { file: string; rule: string; specifier: string }[] = [];
  const allowedAdminImporters = new Set([
    'src/lib/supabase/admin',
    'src/lib/sessions/create-session',
    'src/lib/sessions/join-session',
    MODULES.sessionEventDeps,
    MODULES.answerDeps,
    MODULES.castVote,
  ]);
  const sessionModules = [
    MODULES.runSessionEvent,
    MODULES.createSession,
    MODULES.joinSession,
  ];
  const playerPureModules = [
    MODULES.playerForms,
    MODULES.playerFlows,
    MODULES.playerMessages,
  ];
  const newPlayerModules = [
    ...playerPureModules,
    MODULES.verifiedUser,
    MODULES.playActions,
    MODULES.knockActions,
  ];
  const restrictedPlayerText = [
    'question' + '_answers',
    'correct' + '_index',
    'session' + '_private',
  ];

  for (const file of files) {
    const filePath = normalizedPath(file.path);
    if (isTestFile(filePath)) continue;
    const appFile = isUnder(filePath, 'src/app');
    const actionFile = isActionFile(filePath);
    const clientFile = isClientFile(file.source);
    const fileWithoutExtension = filePath.replace(/\.(?:tsx?|jsx?)$/i, '');

    if (playerPureModules.includes(fileWithoutExtension as typeof playerPureModules[number])) {
      for (const restrictedText of restrictedPlayerText) {
        if (file.source.toLowerCase().includes(restrictedText)) {
          violations.push({
            file: file.path,
            rule: 'player-sensitive-source',
            specifier: restrictedText,
          });
        }
      }
    }

    if (fileWithoutExtension === MODULES.verifiedUser) {
      for (const specifier of extractImports(file.source)) {
        const resolved = resolveSpecifier(specifier, filePath);
        if (specifier !== 'server-only' && resolved !== 'src/lib/supabase/server') {
          violations.push({ file: file.path, rule: 'verified-user-importer', specifier });
        }
      }
    }

    for (const specifier of extractImports(file.source)) {
      const resolved = resolveSpecifier(specifier, filePath);
      const importsAdmin = matchesModule(specifier, resolved, MODULES.admin);
      const importsDeps = matchesModule(specifier, resolved, MODULES.sessionEventDeps);
      const importsAnswerDeps = matchesModule(specifier, resolved, MODULES.answerDeps);
      const importsCastVote = matchesModule(specifier, resolved, MODULES.castVote);
      const importedPlayerModule = newPlayerModules.find((target) =>
        matchesModule(specifier, resolved, target),
      );
      const importsSessionModule = sessionModules.some((target) =>
        matchesModule(specifier, resolved, target),
      );
      const importsRequireHost = matchesModule(specifier, resolved, MODULES.requireHost);

      if (importsAdmin && !allowedAdminImporters.has(filePath.replace(/\.(?:tsx?|jsx?)$/i, ''))) {
        violations.push({ file: file.path, rule: 'admin-importer', specifier });
      }

      if (importsDeps && !isTypeOnlyImport(file.source, specifier) && !actionFile) {
        violations.push({ file: file.path, rule: 'deps-importer', specifier });
      }

      if (
        importsAnswerDeps &&
        filePath.replace(/\.(?:tsx?|jsx?)$/i, '') !== MODULES.sessionEventDeps
      ) {
        violations.push({ file: file.path, rule: 'answer-deps-importer', specifier });
      }

      if (importsCastVote && !actionFile && !isTypeOnlyImport(file.source, specifier)) {
        violations.push({ file: file.path, rule: 'cast-vote-importer', specifier });
      }

      if (
        clientFile &&
        importedPlayerModule !== undefined &&
        importedPlayerModule !== MODULES.playActions &&
        importedPlayerModule !== MODULES.knockActions
      ) {
        violations.push({ file: file.path, rule: 'client-player-module-import', specifier });
      }

      if (
        playerPureModules.includes(fileWithoutExtension as typeof playerPureModules[number]) &&
        (
          importsAdmin ||
          importsCastVote ||
          importsDeps ||
          importsAnswerDeps
        ) &&
        !isTypeOnlyImport(file.source, specifier)
      ) {
        violations.push({ file: file.path, rule: 'player-pure-runtime-import', specifier });
      }

      if (
        importsSessionModule &&
        !isUnder(filePath, 'src/lib/sessions') &&
        !actionFile
      ) {
        violations.push({ file: file.path, rule: 'session-module-importer', specifier });
      }

      if (clientFile && (
        importsAdmin || importsDeps || importsAnswerDeps || importsCastVote ||
        importsSessionModule || importsRequireHost
      )) {
        violations.push({ file: file.path, rule: 'client-import', specifier });
      }

      if (appFile && !actionFile && (importsDeps || importsAnswerDeps || importsSessionModule)) {
        violations.push({ file: file.path, rule: 'app-module-importer', specifier });
      }
    }
  }

  return violations;
}
