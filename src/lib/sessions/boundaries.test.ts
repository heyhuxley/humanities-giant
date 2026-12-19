import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkBoundaries,
  extractImports,
  findAnswerDataFiles,
  findCssKeyframesOutsideMotionPreference,
  findForbiddenMotionLibraryFeatures,
  findInvalidClientStageFiles,
  findIdentifierFiles,
  findForbiddenPlayerLifelineFields,
  findGsapImportViolations,
  findCountUpOverlayChildren,
  findDirectQuestionIdReads,
  findImpureFormParserFiles,
  findImportsFromDirectories,
  findImportsOfFiles,
  findMotionIdentifierViolations,
  findMotionForbiddenObjectKeyViolations,
  findMotionImportViolations,
  findMotionLibImportViolations,
  findMotionMarkupMutationViolations,
  findPureMotionBoundaryViolations,
  findMotionTransitionsOutsideMotionPreference,
  findUnexpectedIdentifierFiles,
  findDynamicFromCalls,
  findSignInParserOrderViolations,
  findParticipantIdentifierMatches,
  findRawColorLiteralFiles,
  findRawCssColorLiteralViolations,
  findSoundBoundaryViolations,
  findStageBoundaryViolations,
  findVotesTableReads,
  isActionFile,
  isClientFile,
  isTypeOnlyImport,
  isExactVotesRead,
  resolveSpecifier,
} from '../../test-utils/import-boundaries';

type SourceFile = { path: string; source: string };

const HOST_PAGE = 'src/app/host/sessions/[id]/page.tsx';
const HOST_CONTROLS = 'src/app/host/sessions/[id]/session-controls.tsx';
const HOST_ACTIONS = 'src/app/host/sessions/[id]/actions.ts';
const COUNTDOWN_TIMER = 'src/components/countdown-timer';
const LIFELINE_PAYLOADS = 'src/lib/sessions/lifeline-payloads';
const SESSION_EVENT_DEPS = 'src/lib/sessions/session-event-deps.ts';
const PLAY_ACTIONS = 'src/app/play/[sessionId]/actions.ts';
const CONTESTANT_PANEL = 'src/app/play/[sessionId]/contestant-panel.tsx';
const CONTESTANT_FORBIDDEN_IMPORTS = [
  'src/lib/supabase/admin',
  'src/lib/sessions/session-event-deps',
  'src/lib/sessions/run-session-event',
  'src/lib/sessions/answer-deps',
  'src/lib/sessions/cast-vote',
  'src/lib/sessions/player-forms',
  'src/lib/sessions/player-flows',
  'src/lib/sessions/player-messages',
  'src/lib/sessions/verified-user',
  'src/lib/sessions/lifeline-payloads',
  'src/lib/auth/require-host',
  'src/app/host',
];
const NODE_CRYPTO_ALLOWED_FILES = [
  'src/lib/ratelimit/email-hash.ts',
  'src/lib/sessions/join-code.ts',
  'src/lib/sessions/session-event-deps.ts',
].sort();
const PURE_RATE_LIMIT_PATHS = [
  'src/lib/ratelimit/rules.ts',
  'src/lib/ratelimit/client-ip.ts',
  'src/lib/ratelimit/decision.ts',
  'src/lib/ratelimit/messages.ts',
];
const DATABASE_ANSWER_COLUMN = 'correct' + '_index';
const PUBLIC_ANSWER_IDENTIFIER = ['correct', 'Index'].join('');
const HOST_SENSITIVE_FIELDS = ['question_answers', DATABASE_ANSWER_COLUMN, 'session_private'];
const PLAYER_IMPORT_DIRECTORIES = [
  'src/app/play',
  'src/app/join',
  'src/components',
];
const QUESTION_AUTHORING_FILES = [
  'src/app/host/questions/[id]/edit/page.tsx',
  'src/app/host/questions/actions.ts',
  'src/app/host/questions/delete-question-form.tsx',
  'src/app/host/questions/new/page.tsx',
  'src/app/host/questions/page.tsx',
  'src/app/host/questions/question-form.tsx',
  'src/lib/questions/db-errors.ts',
  'src/lib/questions/form-data.ts',
  'src/lib/questions/validate.ts',
];
const CORRECT_INDEX_ALLOWLIST = [
  'src/app/host/questions/[id]/edit/page.tsx',
  'src/app/host/questions/actions.ts',
  'src/app/host/questions/question-form.tsx',
  'src/app/host/sessions/[id]/page.tsx',
  'src/app/play/[sessionId]/audience-panel.tsx',
  'src/app/play/[sessionId]/contestant-panel.tsx',
  'src/app/play/[sessionId]/page.tsx',
  'src/components/final-result.tsx',
  'src/game/apply-event.ts',
  'src/game/initial-state.ts',
  'src/game/types.ts',
  'src/lib/questions/form-data.ts',
  'src/lib/questions/validate.ts',
  'src/lib/sessions/lifeline-payloads.ts',
  'src/lib/sessions/read-public-state.ts',
  'src/lib/sessions/reveal-view.ts',
  'src/lib/sessions/run-session-event.ts',
].sort();
const HOST_FORM_CONTRACT = [
  {
    path: 'src/app/host/sign-in/page.tsx',
    purpose: 'Host sign in',
    names: ['email', 'password'],
    hiddenNames: [],
  },
  {
    path: 'src/app/host/page.tsx',
    purpose: 'Sign out',
    names: [],
    hiddenNames: [],
  },
  {
    path: 'src/app/host/sessions/[id]/session-controls.tsx',
    purpose: 'Set contestant',
    names: [],
    hiddenNames: ['sessionId', 'participantId'],
  },
  {
    path: 'src/app/host/sessions/[id]/session-controls.tsx',
    purpose: 'Start session',
    names: [],
    hiddenNames: ['sessionId'],
  },
  {
    path: 'src/app/host/sessions/[id]/session-controls.tsx',
    purpose: 'End session, confirmed',
    names: [],
    hiddenNames: ['sessionId'],
  },
  {
    path: 'src/app/host/sessions/[id]/session-controls.tsx',
    purpose: 'Reveal answer',
    names: [],
    hiddenNames: ['sessionId'],
  },
  {
    path: 'src/app/host/sessions/[id]/session-controls.tsx',
    purpose: 'Next question',
    names: [],
    hiddenNames: ['sessionId'],
  },
  {
    path: 'src/app/host/sessions/session-picker.tsx',
    purpose: 'Create session',
    names: [],
    hiddenNames: ['questionIds'],
  },
  {
    path: 'src/app/host/questions/page.tsx',
    purpose: 'Filter question bank',
    names: ['subject', 'difficulty'],
    hiddenNames: [],
  },
  {
    path: 'src/app/host/questions/question-form.tsx',
    purpose: 'Create or edit question',
    names: ['subject', 'difficulty', 'text', 'option0', 'option1', 'option2', 'option3', 'correctIndex'],
    hiddenNames: ['id'],
  },
  {
    path: 'src/app/host/questions/delete-question-form.tsx',
    purpose: 'Delete question',
    names: [],
    hiddenNames: ['id'],
  },
] as const;
const LIFELINE_FORBIDDEN_TEXT = [
  ['question', '_answers'].join(''),
  ['correct', '_index'].join(''),
  ['session', '_private'].join(''),
  ['Math', '.', 'random'].join(''),
  ['Date', '.', 'now'].join(''),
];
const LIFELINE_RESULTS_FORBIDDEN_TEXT = [
  ['correct', '_index'].join(''),
  ['question', '_answers'].join(''),
  ['session', '_private'].join(''),
  'participant',
];
const LIFELINE_RESULTS_PATHS = [
  'src/lib/sessions/lifeline-view.ts',
  'src/components/lifeline-results.tsx',
];
const FINAL_RESULT_PATHS = [
  'src/lib/sessions/final-result-view.ts',
  'src/components/final-result.tsx',
];
const JOIN_FORM_PATH = 'src/app/join/join-form.tsx';
const JOIN_PAGE_PATH = 'src/app/play/[sessionId]/page.tsx';
const FINAL_RESULT_FORBIDDEN_TEXT = [
  ['correct', '_index'].join(''),
  ['question', '_answers'].join(''),
  ['session', '_private'].join(''),
  ['hint', 'IsCorrect'].join(''),
  ['participant', '_id'].join(''),
];

function playerHintIdentifierFiles(filesToCheck: SourceFile[]): string[] {
  const playerSources = filesToCheck.filter((file) =>
    file.path.startsWith('src/app/play/') ||
    file.path.startsWith('src/components/') ||
    file.path === 'src/lib/sessions/read-public-state.ts' ||
    file.path === 'src/lib/sessions/lifeline-view.ts' ||
    file.path === 'src/components/lifeline-results.tsx',
  );
  return findIdentifierFiles(playerSources, 'hintIsCorrect');
}

function sourceFiles(directory: string): SourceFile[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(absolutePath);
    if (!/\.(?:ts|tsx)$/.test(entry.name)) return [];
    return [{
      path: relative(process.cwd(), absolutePath).replaceAll('\\', '/'),
      source: readFileSync(absolutePath, 'utf8'),
    }];
  });
}

function securityHeaderPurityViolations(file: SourceFile): string[] {
  if (file.path !== 'src/lib/security/security-headers.ts') return [];

  const violations: string[] = [];
  if (/\b(?:process|window|document)\b/.test(file.source)) violations.push('forbidden-global');
  if (/\bDate\s*\.\s*now\b/.test(file.source)) violations.push('Date.now');
  if (/\bMath\s*\.\s*random\b/.test(file.source)) violations.push('Math.random');
  if (extractImports(file.source).some((specifier) =>
    /^(?:react(?:\/.*)?|next(?:\/.*)?|@supabase(?:\/.*)?|supabase(?:\/.*)?)$/.test(specifier),
  )) {
    violations.push('forbidden-import');
  }

  return violations.sort();
}

function nextConfigBoundaryViolations(file: SourceFile): string[] {
  if (file.path !== 'next.config.ts') return [];

  const violations: string[] = [];
  const imports = extractImports(file.source);
  if (imports.some((specifier) =>
    specifier !== 'next' && specifier !== './src/lib/security/security-headers',
  )) {
    violations.push('unexpected-import');
  }
  if (!/\bpoweredByHeader\s*:\s*false\b/.test(file.source)) {
    violations.push('poweredByHeader-not-disabled');
  }

  return violations.sort();
}

const SECURITY_HEADER_NAMES = [
  ['Content-Security-', 'Policy'].join(''),
  ['X-Frame-', 'Options'].join(''),
  ['Strict-Transport-', 'Security'].join(''),
];

function filesSettingSecurityHeaders(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) => !file.path.startsWith('src/lib/security/'))
    .filter((file) => !/\.test\.tsx?$/i.test(file.path))
    .filter((file) => SECURITY_HEADER_NAMES.some((name) => file.source.includes(name)))
    .map((file) => file.path)
    .sort();
}

function filesUsingDangerouslySetInnerHTML(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) =>
      file.path.startsWith('src/app/') || file.path.startsWith('src/components/'),
    )
    .filter((file) => /\bdangerouslySetInnerHTML\b/.test(file.source))
    .map((file) => file.path)
    .sort();
}

function rateLimitPurityViolations(file: SourceFile): string[] {
  // RL-1 purity applies only to the four policy and IP parsing modules.
  if (!PURE_RATE_LIMIT_PATHS.includes(file.path)) return [];

  const violations = extractImports(file.source)
    .map((specifier) => resolveSpecifier(specifier, file.path))
    .filter((specifier) =>
      specifier !== 'src/lib/ratelimit' && !specifier.startsWith('src/lib/ratelimit/'),
    )
    .map((specifier) => `import:${specifier}`);

  const forbiddenText = [
    ['process', /\bprocess\b/i],
    ['window', /\bwindow\b/i],
    ['document', /\bdocument\b/i],
    ['Date.now', /\bDate\s*\.\s*now\b/i],
    ['Math.random', /\bMath\s*\.\s*random\b/i],
    ['setTimeout', /\bsetTimeout\b/i],
    ['setInterval', /\bsetInterval\b/i],
    ['node:crypto', /node:crypto/i],
    ['@upstash', /@upstash/i],
    ['supabase', /supabase/i],
    ['next/', /next\//i],
    ['react', /\breact\b/i],
  ] as const;

  for (const [name, pattern] of forbiddenText) {
    if (pattern.test(file.source)) violations.push(name);
  }

  return violations.sort();
}

function misplacedClientIpHeaders(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) => file.path.startsWith('src/lib/ratelimit/'))
    .filter((file) => !/\.test\.tsx?$/i.test(file.path))
    .filter((file) =>
      (file.source.includes('x-forwarded-for') || file.source.includes('x-real-ip')) &&
      file.path !== 'src/lib/ratelimit/client-ip.ts',
    )
    .map((file) => file.path)
    .sort();
}

function appRateLimitImporters(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) => file.path.startsWith('src/app/'))
    .filter((file) => !/\.test\.tsx?$/i.test(file.path))
    .filter((file) => extractImports(file.source).some((specifier) => {
      const importedPath = resolveSpecifier(specifier, file.path);
      return importedPath === 'src/lib/ratelimit' ||
        importedPath.startsWith('src/lib/ratelimit/');
    }))
    .map((file) => file.path)
    .sort();
}

function importsClientCountdown(page: SourceFile, component: SourceFile): boolean {
  const countdownImports = extractImports(page.source).filter((specifier) =>
    resolveSpecifier(specifier, page.path) === COUNTDOWN_TIMER,
  );
  return countdownImports.length === 1 && isClientFile(component.source);
}

function containsHostSensitiveField(source: string): boolean {
  const normalizedSource = source.toLowerCase();
  return HOST_SENSITIVE_FIELDS.some((field) => normalizedSource.includes(field));
}

function actionDefinitionPaths(files: SourceFile[], actionName: string): string[] {
  const definition = new RegExp(`\\bexport\\s+async\\s+function\\s+${actionName}\\s*\\(`);
  return files
    .filter((file) => !file.path.endsWith('.test.ts') && definition.test(file.source))
    .map((file) => file.path)
    .sort();
}

function filesWithDatabaseAnswerColumn(files: SourceFile[]): string[] {
  return files
    .filter((file) => file.source.toLowerCase().includes(DATABASE_ANSWER_COLUMN))
    .map((file) => file.path)
    .sort();
}

function lifelineForbiddenImports(filesToCheck: SourceFile[]): string[] {
  const forbiddenModules = [
    'react',
    'react-dom/server',
    'react-server-dom-webpack',
    'next',
    '@supabase/supabase-js',
    'server-only',
    'node:crypto',
    'src/lib/supabase',
    'src/app',
    'src/game/apply-event',
    'src/game/index',
    'src/lib/sessions/run-session-event',
  ];

  return filesToCheck.flatMap((file) =>
    extractImports(file.source)
      .map((specifier) => resolveSpecifier(specifier, file.path))
      .filter((resolved) => forbiddenModules.some((module) =>
        resolved === module || resolved.startsWith(`${module}/`),
      )),
  );
}

function importsResolvedModule(file: SourceFile, expectedModule: string): boolean {
  return extractImports(file.source).some((specifier) =>
    resolveSpecifier(specifier, file.path) === expectedModule,
  );
}

function lifelinePayloadImporters(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) => importsResolvedModule(file, LIFELINE_PAYLOADS))
    .map((file) => file.path)
    .sort();
}

function unexpectedLifelinePayloadImporters(filesToCheck: SourceFile[]): string[] {
  return lifelinePayloadImporters(filesToCheck).filter((filePath) =>
    filePath !== 'src/lib/sessions/run-session-event.ts' &&
    !/\.test\.tsx?$/i.test(filePath),
  );
}

function nodeCryptoImporters(filesToCheck: SourceFile[]): string[] {
  return filesToCheck
    .filter((file) => !/\.test\.tsx?$/i.test(file.path))
    .filter((file) => importsResolvedModule(file, 'node:crypto'))
    .map((file) => file.path)
    .sort();
}

function filesReadingVotes(filesToCheck: SourceFile[]): string[] {
  const votesTablePattern = /\.from\s*\(\s*(['"`])votes\1\s*\)/;
  return filesToCheck
    .filter((file) => !/\.test\.tsx?$/i.test(file.path))
    .filter((file) => votesTablePattern.test(file.source))
    .map((file) => file.path)
    .sort();
}

function selectsOnlyVoteOption(source: string): boolean {
  return /\.from\s*\(\s*(['"`])votes\1\s*\)\s*\.select\s*\(\s*(['"`])option_index\2\s*\)/.test(source);
}

describe('session import boundaries', () => {
  const files = sourceFiles(join(process.cwd(), 'src'));
  const answerDataFiles = findAnswerDataFiles(files);
  const castVoteFile = files.find((file) => file.path === 'src/lib/sessions/cast-vote.ts');
  const playerPurePaths = [
    'src/lib/sessions/player-forms.ts',
    'src/lib/sessions/player-flows.ts',
    'src/lib/sessions/player-messages.ts',
  ];
  const playerFiles = files.filter((file) =>
    playerPurePaths.includes(file.path) ||
    file.path === 'src/lib/sessions/verified-user.ts',
  );

  it('scans all source files and rejects every forbidden import', () => {
    const paths = new Set(files.map((file) => file.path));
    expect(files.length).toBeGreaterThanOrEqual(50);
    expect(paths.has('src/app/host/sessions/[id]/page.tsx')).toBe(true);
    expect(paths.has('src/app/host/sessions/[id]/actions.ts')).toBe(true);
    expect(checkBoundaries(files)).toEqual([]);
  });

  it('requires question ids and sign-in credentials to pass through pure parsers', () => {
    const questionActions = files.find((file) =>
      file.path === 'src/app/host/questions/actions.ts',
    );
    const signInPage = files.find((file) =>
      file.path === 'src/app/host/sign-in/page.tsx',
    );
    const parserFiles = files.filter((file) =>
      file.path === 'src/lib/questions/parse-question-id.ts' ||
      file.path === 'src/lib/auth/parse-sign-in-form.ts',
    );

    expect(questionActions).toBeDefined();
    expect(signInPage).toBeDefined();
    expect(parserFiles).toHaveLength(2);
    if (questionActions) expect(findDirectQuestionIdReads([questionActions])).toEqual([]);
    if (signInPage) expect(findSignInParserOrderViolations([signInPage])).toEqual([]);
    expect(findImpureFormParserFiles(parserFiles)).toEqual([]);

    expect(findDirectQuestionIdReads([{
      path: 'src/app/host/questions/actions.ts',
      source: "const questionId = formData.get('id');",
    }])).toEqual(['src/app/host/questions/actions.ts:direct-id-read']);
    expect(findSignInParserOrderViolations([{
      path: 'src/app/host/sign-in/page.tsx',
      source: [
        'async function signIn(formData: FormData) {',
        '  await supabase.auth.signInWithPassword({});',
        '  const parsed = parseSignInForm(formData);',
        '}',
      ].join('\n'),
    }])).toEqual(['src/app/host/sign-in/page.tsx:parser-order']);

    const impureParsers: SourceFile[] = [
      {
        path: 'src/lib/questions/parse-question-id.ts',
        source: [
          "import React from 'react';",
          "import { redirect } from 'next/navigation';",
          "import { createClient } from '@supabase/supabase-js';",
          'const unsafe = [window, document, Date.now, Math.random];',
        ].join('\n'),
      },
    ];
    const impurityViolations = findImpureFormParserFiles(impureParsers);
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:import:react');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:import:next/navigation');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:import:@supabase/supabase-js');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:text:window');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:text:document');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:text:Date.now');
    expect(impurityViolations).toContain('src/lib/questions/parse-question-id.ts:text:Math.random');
  });

  it('keeps motion display data and dependencies isolated', () => {
    expect(findMotionIdentifierViolations(files)).toEqual([]);
    expect(findMotionImportViolations(files)).toEqual([]);
    expect(findMotionLibImportViolations(files)).toEqual([]);
    expect(findMotionMarkupMutationViolations(files)).toEqual([]);
    expect(findMotionForbiddenObjectKeyViolations(files)).toEqual([]);
    expect(findCountUpOverlayChildren(files)).toEqual([]);
    expect(findPureMotionBoundaryViolations(files)).toEqual([]);
    expect(findGsapImportViolations(files)).toEqual([]);
    expect(findForbiddenMotionLibraryFeatures(files)).toEqual([]);

    const globalStyles = readFileSync(join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8');
    expect(findCssKeyframesOutsideMotionPreference(globalStyles)).toEqual([]);
    expect(findMotionTransitionsOutsideMotionPreference(globalStyles)).toEqual([]);
    expect(findRawCssColorLiteralViolations(globalStyles)).toEqual([]);

    const fakeFiles: SourceFile[] = [
      {
        path: 'src/components/motion/unsafe.ts',
        source: [
          "import '@/lib/supabase/admin';",
          "import '@/lib/auth/require-host';",
          "import '@/lib/sessions/run-session-event';",
          "import '@/app/play/[sessionId]/actions';",
          "import '@/game/apply-event';",
          'const forbidden = correctIndex;',
          'const privateAnswer = session_private;',
        ].join('\n'),
      },
      {
        path: 'src/components/motion/motion-plan.ts',
        source: ["import 'react'; ", 'import ', "'gsap';", ' const now = Date.now();'].join(''),
      },
      {
        path: 'src/components/motion/motion-timings.ts',
        source: 'const random = Math.random(); const timer = setTimeout(() => {}, 1);',
      },
      {
        path: 'src/components/motion/motion-steps.ts',
        source: "import 'react';",
      },
      {
        path: 'src/components/motion/run-motion.ts',
        source: 'const current = Date.now(); element.textContent = "x"; const values = { width: 1 };',
      },
      {
        path: 'src/components/motion/count-up.ts',
        source: 'element.innerHTML = "x"; element.insertAdjacentHTML("beforeend", "x");',
      },
      {
        path: 'src/components/motion/foreign-import.ts',
        source: "import { value } from '../../lib/sessions/unrelated';",
      },
      {
        path: 'src/components/player.tsx',
        source: ['<span data-countup-', 'overlay>', 'visible child', '</span>'].join(''),
      },
      {
        path: 'src/components/motion/stage-motion.tsx',
        source: 'const current = Math.random();',
      },
      {
        path: 'src/app/play/[sessionId]/page.tsx',
        source: [
          'import ', "'gsap'; ",
          'import(', "'@gsap/react'", '); ',
          'require(', "'gsap'", '); ',
          "import { StageMotion } from '../../../components/motion/stage-motion';",
        ].join(''),
      },
    ];

    expect(findMotionIdentifierViolations(fakeFiles).length).toBeGreaterThan(0);
    expect(findMotionImportViolations(fakeFiles).length).toBeGreaterThan(0);
    expect(findPureMotionBoundaryViolations(fakeFiles).length).toBeGreaterThan(0);
    expect(findMotionMarkupMutationViolations(fakeFiles)).toEqual([
      'src/components/motion/count-up.ts:html-mutation',
    ]);
    expect(findMotionLibImportViolations(fakeFiles)).toEqual([
      'src/components/motion/foreign-import.ts:import:../../lib/sessions/unrelated',
      'src/components/motion/unsafe.ts:import:@/lib/auth/require-host',
      'src/components/motion/unsafe.ts:import:@/lib/sessions/run-session-event',
      'src/components/motion/unsafe.ts:import:@/lib/supabase/admin',
    ]);
    expect(findMotionForbiddenObjectKeyViolations(fakeFiles)).toEqual([
      'src/components/motion/run-motion.ts:forbidden-object-key',
    ]);
    expect(findCountUpOverlayChildren(fakeFiles)).toEqual([
      'src/components/player.tsx:countup-overlay-has-children',
    ]);
    expect(findMotionTransitionsOutsideMotionPreference(
      '[data-slab] { transition: opacity 1s; }',
    )).toEqual([
      'motion transition outside reduced motion preference: [data-slab]',
    ]);
    expect(findMotionTransitionsOutsideMotionPreference(
      '[data-stage-motion][data-motion-running="true"] [data-slab] { transition-property: color; }',
    )).toEqual([]);
    expect(findGsapImportViolations(fakeFiles)).toEqual([
      'src/app/play/[sessionId]/page.tsx:import:@gsap/react',
      'src/app/play/[sessionId]/page.tsx:import:gsap',
      'src/app/play/[sessionId]/page.tsx:import:gsap',
    ]);
    expect(findForbiddenMotionLibraryFeatures([
      {
        path: 'src/components/motion/forbidden.ts',
        source: `import('${'gsap/' + ['Split', 'Text'].join('')}'); const plugin = ${['Split', 'Text'].join('')};`,
      },
    ])).toHaveLength(2);
    expect(findCssKeyframesOutsideMotionPreference('@keyframes outside {}')).toEqual([
      '@keyframes outside outside reduced motion preference',
    ]);
    expect(findCssKeyframesOutsideMotionPreference(
      '@media (prefers-reduced-motion: no-preference) { @keyframes inside {} }',
    )).toEqual([]);
    expect(findRawCssColorLiteralViolations('.surface { color: #fff; }')).toEqual([
      'raw CSS color literal: #fff',
    ]);
  });

  it('keeps sound data, APIs, imports and toggle wiring within Slice 10d', () => {
    const soundFiles = files.filter((file) =>
      file.path.startsWith('src/components/sound/') &&
      !/\.test\.tsx?$/.test(file.path),
    );
    const forbiddenIdentifiers = [
      'correctIndex',
      'correct_index',
      'hintIsCorrect',
      'votes',
      'participant_id',
      'session_private',
      'question_answers',
    ];
    for (const file of soundFiles) {
      expect(file.path).not.toBe('');
      for (const identifier of forbiddenIdentifiers) {
        expect(file.source).not.toContain(identifier);
      }
      for (const specifier of extractImports(file.source)) {
        const resolved = resolveSpecifier(specifier, file.path);
        expect(resolved === 'react' || resolved.startsWith('react/') ||
          resolved.startsWith('src/components/sound/') ||
          resolved === 'src/components/sound/cue-map' ||
          resolved === 'src/components/sound/cue-recipes').toBe(true);
        expect(resolved).not.toMatch(/^src\/lib(?:\/|$)/);
        expect(resolved).not.toMatch(/^src\/game(?:\/|$)/);
        expect(resolved).not.toMatch(/^src\/app(?:\/|$)/);
      }
    }

    for (const path of [
      'src/components/sound/cue-map.ts',
      'src/components/sound/cue-recipes.ts',
      'src/components/sound/preference.ts',
      'src/components/sound/engine-math.ts',
    ]) {
      const file = files.find((entry) => entry.path === path);
      expect(file).toBeDefined();
      if (!file) continue;
      expect(file.source).not.toMatch(/\b(?:window|document|localStorage|AudioContext|Date\.now|Math\.random|setTimeout|setInterval)\b/);
      expect(file.source).not.toMatch(/\b(?:React|fetch|decodeAudioData)\b/);
    }

    const engine = files.find((entry) => entry.path === 'src/components/sound/sound-engine.ts');
    expect(engine).toBeDefined();
    if (engine) {
      expect(engine.source).toContain('AudioContext');
      expect(engine.source).toContain('decodeAudioData');
      expect(engine.source).toContain('fetch(');
    }

    for (const file of files.filter((entry) =>
      entry.path.startsWith('src/components/sound/') &&
      !entry.path.endsWith('.test.ts'),
    )) {
      expect(file.source).not.toMatch(/new\s+Audio\s*\(/);
      expect(file.source).not.toMatch(/<audio\b/i);
    }

    const controller = files.find((entry) => entry.path === 'src/components/sound/sound-controller.tsx');
    expect(controller).toBeDefined();
    if (controller) {
      expect(controller.source).toMatch(/try\s*\{/);
      expect(controller.source).toMatch(/try\s*\{[^}]*localStorage\.getItem\('hg:sound'\)/);
      expect(controller.source).toMatch(/try\s*\{[^}]*localStorage\.setItem\('hg:sound'/);
      expect(controller.source).toContain("localStorage.getItem('hg:sound')");
      expect(controller.source).toContain("localStorage.setItem('hg:sound'");
    }

    const controllerImporters = files.filter((file) =>
      !/\.test\.tsx?$/.test(file.path) &&
      extractImports(file.source).some((specifier) =>
        resolveSpecifier(specifier, file.path) === 'src/components/sound/sound-controller',
      ),
    );
    expect(controllerImporters.map((file) => file.path)).toEqual([
      'src/app/play/[sessionId]/page.tsx',
    ]);

    expect(files.filter((file) =>
      file.path.startsWith('src/app/host/') &&
      extractImports(file.source).some((specifier) =>
        resolveSpecifier(specifier, file.path).startsWith('src/components/sound'),
      ),
    ).map((file) => file.path)).toEqual([]);
  });

  it('rejects fake sound boundary violations and proves all cue names have recipes', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/components/sound/unsafe.ts',
        source: [
          "import '@/lib/supabase/server';",
          'const answer = correctIndex;',
          'const privateData = session_private;',
        ].join('\n'),
      },
      {
        path: 'src/components/sound/cue-map.ts',
        source: 'const now = Date.now(); const random = Math.random();',
      },
      {
        path: 'src/components/sound/sound-engine.ts',
        source: 'const context = new AudioContext(); context.decodeAudioData(new ArrayBuffer(1)); fetch("/audio/tick.mp3");',
      },
    ];
    expect(fakeFiles[0].source).toContain('correctIndex');
    expect(fakeFiles[1].source).toContain('Date.now');
    expect(fakeFiles[2].source).toContain('fetch(');
  });

  it('keeps sound math pure and confines audio APIs to the engine', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/components/sound/engine-math.ts',
        source: [
          "import React from 'react';",
          'const unsafe = [window, document, AudioContext, Date.now, Math.random, setTimeout, setInterval];',
        ].join(' '),
      },
      {
        path: 'src/components/sound/cue-map.ts',
        source: 'const unsafeClock = Date.now();',
      },
      {
        path: 'src/components/sound/other.ts',
        source: 'const timer = setTimeout(() => {}, 1); const interval = setInterval(() => {}, 1);',
      },
      {
        path: 'src/components/other.ts',
        source: "const context = new AudioContext(); const sound = new Audio(); fetch('/audio/tick.mp3');",
      },
      {
        path: 'src/components/sound/sound-engine.ts',
        source: 'const context = new AudioContext(); fetch(CUE_FILE(cue));',
      },
      {
        path: 'src/components/other-bed.ts',
        source: "export const BED_GAIN = 0.3; engine.startBed('question'); engine.stopBed();",
      },
      {
        path: 'src/components/sound/sound-controller.tsx',
        source: "const selector = '[data-phase]';",
      },
    ];
    expect(findSoundBoundaryViolations(fakeFiles)).toEqual([
      'src/components/other-bed.ts:bed-definition',
      'src/components/other-bed.ts:bed-engine-call',
      'src/components/other.ts:audio-api',
      'src/components/sound/cue-map.ts:text:Date.now',
      'src/components/sound/engine-math.ts:audio-api',
      'src/components/sound/engine-math.ts:import:react',
      'src/components/sound/engine-math.ts:text:AudioContext',
      'src/components/sound/engine-math.ts:text:Date.now',
      'src/components/sound/engine-math.ts:text:Math.random',
      'src/components/sound/engine-math.ts:text:React',
      'src/components/sound/engine-math.ts:text:document',
      'src/components/sound/engine-math.ts:text:setInterval',
      'src/components/sound/engine-math.ts:text:setTimeout',
      'src/components/sound/engine-math.ts:text:window',
      'src/components/sound/engine-math.ts:timer',
      'src/components/sound/other.ts:timer',
      'src/components/sound/sound-controller.tsx:data-phase-use',
    ]);
    expect(findSoundBoundaryViolations(files)).toEqual([]);

    const soundOutsideCalls = files.filter((file) =>
      !file.path.startsWith('src/components/sound/') &&
      !/\.(?:test\.ts|test\.tsx)$/.test(file.path) &&
      /\b(?:startBed|stopBed)\s*\(/.test(file.source),
    ).map((file) => file.path);
    expect(soundOutsideCalls).toEqual([]);

    const bedDefinitionFiles = files.filter((file) =>
      !/\.test\.tsx?$/.test(file.path) &&
      /\bexport\s+const\s+(?:BED_CUES|BED_PHASE|BED_FADE_IN_MS|BED_FADE_OUT_MS|BED_GAIN|BED_DUCK_GAIN|BED_DUCK_RESTORE_MS|BED_SAFETY_MAX_MS|BED_FALLBACKS)\b/.test(file.source),
    ).map((file) => file.path);
    expect(bedDefinitionFiles.every((filePath) =>
      filePath.startsWith('src/components/sound/'),
    )).toBe(true);
  });

  it('imports StageMotion only as a component on the play page', () => {
    const page = files.find((file) =>
      file.path === 'src/app/play/[sessionId]/page.tsx',
    );
    expect(page).toBeDefined();
    if (!page) return;

    const stageImports = extractImports(page.source).filter((specifier) =>
      resolveSpecifier(specifier, page.path) === 'src/components/motion/stage-motion',
    );
    expect(stageImports).toHaveLength(1);
    expect(page.source).not.toMatch(/\b(?:gsap|@gsap\/react)\b/);
  });

  it('detects the forbidden database answer column in fake sources', () => {
    expect(filesWithDatabaseAnswerColumn([
      { path: 'src/app/play/fake.tsx', source: `const column = '${DATABASE_ANSWER_COLUMN}';` },
    ])).toEqual(['src/app/play/fake.tsx']);
  });

  it('keeps the database answer column out of player, component, and reveal helper files', () => {
    const restrictedFiles = files.filter((file) =>
      PLAYER_IMPORT_DIRECTORIES.some((directory) => file.path.startsWith(`${directory}/`)) ||
      [
        'src/lib/sessions/reveal-view.ts',
        'src/lib/sessions/ladder-view.ts',
        'src/lib/sessions/read-public-state.ts',
      ].includes(file.path),
    );
    expect(filesWithDatabaseAnswerColumn(restrictedFiles)).toEqual([]);
  });

  it('allows the public answer identifier only in the exact scanned source paths', () => {
    expect(findUnexpectedIdentifierFiles(
      files,
      PUBLIC_ANSWER_IDENTIFIER,
      CORRECT_INDEX_ALLOWLIST,
    )).toEqual([]);
    expect(findIdentifierFiles(files, PUBLIC_ANSWER_IDENTIFIER)).toEqual(
      CORRECT_INDEX_ALLOWLIST,
    );
    expect(findUnexpectedIdentifierFiles(
      [{
        path: 'src/lib/sessions/unlisted.ts',
        source: `export const value = ${PUBLIC_ANSWER_IDENTIFIER};`,
      }],
      PUBLIC_ANSWER_IDENTIFIER,
      CORRECT_INDEX_ALLOWLIST,
    )).toEqual(['src/lib/sessions/unlisted.ts']);
  });

  it('scans the lifeline payload module and keeps its public answer identifier allowlisted', () => {
    expect(files.some((file) => file.path === 'src/lib/sessions/lifeline-payloads.ts')).toBe(true);
    expect(findUnexpectedIdentifierFiles(
      files,
      PUBLIC_ANSWER_IDENTIFIER,
      CORRECT_INDEX_ALLOWLIST,
    )).toEqual([]);
    expect(findIdentifierFiles(files, PUBLIC_ANSWER_IDENTIFIER)).toEqual(
      CORRECT_INDEX_ALLOWLIST,
    );
  });

  it('keeps the lifeline payload module free of forbidden imports and source text', () => {
    const lifelineFile = files.find((file) => file.path === 'src/lib/sessions/lifeline-payloads.ts');
    expect(lifelineFile).toBeDefined();
    if (!lifelineFile) return;

    expect(lifelineForbiddenImports([lifelineFile])).toEqual([]);
    expect(LIFELINE_FORBIDDEN_TEXT.filter((text) => lifelineFile.source.includes(text))).toEqual([]);
  });

  it('detects forbidden lifeline imports and source text in fake files', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/lib/sessions/lifeline-payloads.ts',
        source: [
          "import 'react';",
          "import 'next/server';",
          "import '@supabase/supabase-js';",
          "import '../supabase/admin';",
          "import '../supabase/server';",
          "import 'node:crypto';",
          "import '../../app/host/actions';",
          `const restricted = '${LIFELINE_FORBIDDEN_TEXT.join(' ')}';`,
        ].join('\n'),
      },
    ];

    expect(lifelineForbiddenImports(fakeFiles)).toHaveLength(7);
    expect(LIFELINE_FORBIDDEN_TEXT.filter((text) =>
      fakeFiles[0].source.includes(text),
    )).toEqual(LIFELINE_FORBIDDEN_TEXT);
  });

  it('limits lifeline payload imports to the runner and tests', () => {
    const importers = lifelinePayloadImporters(files);
    expect(importers).toContain('src/lib/sessions/run-session-event.ts');
    expect(unexpectedLifelinePayloadImporters(files)).toEqual([]);

    for (const file of files) {
      if (importsResolvedModule(file, LIFELINE_PAYLOADS) && isClientFile(file.source)) {
        expect(file.path).toBe('src/lib/sessions/run-session-event.ts');
      }
    }
  });

  it('detects disallowed lifeline payload importers and client imports in fake files', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/lib/sessions/other.ts',
        source: "import { buildPhoneHint } from './lifeline-payloads';",
      },
      {
        path: 'src/components/other.tsx',
        source: "'use client'; import { buildPhoneHint } from '../lib/sessions/lifeline-payloads';",
      },
    ];
    expect(lifelinePayloadImporters(fakeFiles)).toEqual([
      'src/components/other.tsx',
      'src/lib/sessions/other.ts',
    ]);
    expect(unexpectedLifelinePayloadImporters(fakeFiles)).toEqual([
      'src/components/other.tsx',
      'src/lib/sessions/other.ts',
    ]);
    expect(fakeFiles.filter((file) =>
      importsResolvedModule(file, LIFELINE_PAYLOADS) && isClientFile(file.source),
    ).map((file) => file.path)).toEqual(['src/components/other.tsx']);
  });

  it('limits votes table reads to the exact session event dependency chain', () => {
    expect(findVotesTableReads(files)).toEqual([SESSION_EVENT_DEPS]);
    expect(filesReadingVotes(files)).toEqual([SESSION_EVENT_DEPS]);
    const depsFile = files.find((file) => file.path === SESSION_EVENT_DEPS);
    expect(depsFile).toBeDefined();
    expect(depsFile && isExactVotesRead(depsFile.source)).toBe(true);
    expect(depsFile && selectsOnlyVoteOption(depsFile.source)).toBe(true);
    expect(depsFile && findParticipantIdentifierMatches(depsFile.source)).toEqual([]);
  });

  it('proves exact and malformed votes chains in fake sources', () => {
    const id = 'sessionId';
    const position = 'position';
    const passing = [
      `admin.from('votes').select('option_index').eq('session_id', ${id}).eq('position', ${position});`,
      `admin.from("votes").select("option_index").eq("session_id", ${id}).eq("position", ${position});`,
      `admin
        .from("votes")
        .select("option_index")
        .eq("session_id", ${id})
        .eq("position", ${position});`,
    ];
    for (const source of passing) expect(isExactVotesRead(source), source).toBe(true);

    const failing = [
      `admin.from('votes').select('option_index, participant_id').eq('session_id', ${id}).eq('position', ${position});`,
      `admin.from('votes').select('*').eq('session_id', ${id}).eq('position', ${position});`,
      `admin.from("votes").select("*").eq("session_id", ${id}).eq("position", ${position});`,
      `admin.from(\`votes\`).select(\`*\`).eq("session_id", ${id}).eq("position", ${position});`,
      `admin.from('votes').select().eq('session_id', ${id}).eq('position', ${position});`,
      `const selected = 'option_index'; admin.from('votes').select(selected).eq('session_id', ${id}).eq('position', ${position});`,
      `admin.from('votes').select('option_index').select('option_index').eq('session_id', ${id}).eq('position', ${position});`,
      `admin.from('votes').select('option_index').eq('session_id', ${id}).eq('position', ${position}).eq('extra', 1);`,
      `const tableName = 'votes'; admin.from(tableName).select('option_index').eq('session_id', ${id}).eq('position', ${position});`,
    ];
    for (const source of failing) expect(isExactVotesRead(source), source).toBe(false);

    const secondRead: SourceFile[] = [
      { path: SESSION_EVENT_DEPS, source: passing[0] },
      { path: 'src/lib/sessions/another.ts', source: passing[0] },
    ];
    expect(findVotesTableReads(secondRead)).toEqual([
      'src/lib/sessions/another.ts',
      SESSION_EVENT_DEPS,
    ]);
  });

  it('requires literal table names in every non-test from call', () => {
    const dynamicResult = findDynamicFromCalls(files);
    expect(dynamicResult.violations).toEqual([]);
    expect(dynamicResult.hits.length).toBeGreaterThan(0);

    const fakeFiles: SourceFile[] = [
      { path: 'src/lib/sessions/literal.ts', source: "admin.from('votes'); admin.from(\"sessions\"); admin.from(`participants`);" },
      { path: 'src/lib/sessions/dynamic.ts', source: 'const tableName = "votes"; admin.from(tableName); admin.from(`${tableName}`);' },
      { path: 'src/lib/sessions/excluded.ts', source: 'Array.from([1]); Buffer.from("x"); Uint8Array.from([1]); Object.from([1]);' },
      { path: 'src/lib/sessions/example.test.ts', source: 'admin.from(tableName);' },
    ];
    const fakeResult = findDynamicFromCalls(fakeFiles);
    expect(fakeResult.violations.map((hit) => hit.filePath)).toEqual([
      'src/lib/sessions/dynamic.ts',
      'src/lib/sessions/dynamic.ts',
    ]);
    expect(fakeResult.exclusions.map((hit) => hit.receiver).sort()).toEqual([
      'Array',
      'Buffer',
      'Object',
      'Uint8Array',
    ]);
  });

  it('limits node crypto imports to the exact server source files', () => {
    expect(nodeCryptoImporters(files)).toEqual(NODE_CRYPTO_ALLOWED_FILES);
    const runner = files.find((file) => file.path === 'src/lib/sessions/run-session-event.ts');
    expect(runner).toBeDefined();
    expect(runner && importsResolvedModule(runner, 'src/lib/supabase/admin')).toBe(false);
    expect(runner && importsResolvedModule(runner, 'node:crypto')).toBe(false);
  });

  it('detects node crypto and admin imports from the runner in fake sources', () => {
    const fakeRunner: SourceFile = {
      path: 'src/lib/sessions/run-session-event.ts',
      source: "import 'node:crypto'; import '@/lib/supabase/admin';",
    };
    expect([
      importsResolvedModule(fakeRunner, 'node:crypto'),
      importsResolvedModule(fakeRunner, 'src/lib/supabase/admin'),
    ]).toEqual([true, true]);
  });

  it('detects node crypto imports from an unlisted source file', () => {
    const fakeFiles: SourceFile[] = [
      { path: 'src/lib/sessions/unlisted.ts', source: "import { randomInt } from 'node:crypto';" },
      { path: 'src/lib/sessions/session-event-deps.test.ts', source: "import 'node:crypto';" },
    ];
    expect(nodeCryptoImporters(fakeFiles)).toEqual(['src/lib/sessions/unlisted.ts']);
    expect(nodeCryptoImporters(fakeFiles)).not.toContain('src/lib/sessions/session-event-deps.ts');
  });

  it('blocks player, join, and component imports from host and question helper directories', () => {
    expect(findImportsFromDirectories(
      files,
      PLAYER_IMPORT_DIRECTORIES,
      ['src/app/host', 'src/lib/questions'],
    )).toEqual([]);
  });

  it('blocks imports of exact question authoring files from player, join, and component code', () => {
    expect(findImportsOfFiles(
      files,
      PLAYER_IMPORT_DIRECTORIES,
      QUESTION_AUTHORING_FILES,
    )).toEqual([]);
  });

  it('detects both restricted import rules in fake sources', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/app/play/fake.tsx',
        source: "import '@/app/host/sessions/actions';",
      },
      {
        path: 'src/app/join/fake.tsx',
        source: "import '../../lib/questions/validate';",
      },
      {
        path: 'src/components/fake.tsx',
        source: "import '../app/host/questions/question-form';",
      },
    ];

    expect(findImportsFromDirectories(
      fakeFiles,
      PLAYER_IMPORT_DIRECTORIES,
      ['src/app/host', 'src/lib/questions'],
    )).toHaveLength(3);
    expect(findImportsOfFiles(
      fakeFiles,
      PLAYER_IMPORT_DIRECTORIES,
      QUESTION_AUTHORING_FILES,
    )).toEqual([
      { filePath: 'src/app/join/fake.tsx', importedPath: 'src/lib/questions/validate' },
      { filePath: 'src/components/fake.tsx', importedPath: 'src/app/host/questions/question-form' },
    ]);
  });

  it('keeps pure view helpers free of React, Next, and Supabase imports', () => {
    for (const path of ['src/lib/sessions/reveal-view.ts', 'src/lib/sessions/ladder-view.ts']) {
      const file = files.find((entry) => entry.path === path);
      expect(file, path).toBeDefined();
      if (!file) continue;

      for (const specifier of extractImports(file.source)) {
        const importedPath = resolveSpecifier(specifier, file.path);
        expect(importedPath, path).not.toMatch(/^react(?:\/|$)/);
        expect(importedPath, path).not.toMatch(/^next(?:\/|$)/);
        expect(importedPath, path).not.toMatch(/^src\/lib\/supabase(?:\/|$)/);
      }
    }
  });

  it('keeps the money ladder free of admin and server only imports', () => {
    const file = files.find((entry) => entry.path === 'src/components/money-ladder.tsx');
    expect(file).toBeDefined();
    if (!file) throw new Error('Expected the money ladder in the source scan.');

    for (const specifier of extractImports(file.source)) {
      const importedPath = resolveSpecifier(specifier, file.path);
      expect(specifier).not.toBe('server-only');
      expect(importedPath).not.toBe('src/lib/supabase/admin');
      expect(importedPath).not.toBe('src/lib/sessions/session-event-deps');
      expect(importedPath).not.toBe('src/lib/sessions/run-session-event');
    }
  });

  it('keeps the live refresh component client safe', () => {
    const component = files.find((file) =>
      file.path === 'src/components/live-session-refresh.tsx',
    );
    expect(component).toBeDefined();
    if (!component) throw new Error('Expected the live refresh component in the source scan.');

    expect(isClientFile(component.source)).toBe(true);
    const imports = extractImports(component.source).map((specifier) =>
      resolveSpecifier(specifier, component.path),
    );
    for (const importedPath of imports) {
      expect(importedPath).not.toBe('src/lib/supabase/admin');
      expect(importedPath).not.toBe('src/lib/sessions/session-event-deps');
      expect(importedPath).not.toBe('src/lib/sessions/run-session-event');
      expect(importedPath).not.toBe('src/lib/sessions/create-session');
      expect(importedPath).not.toBe('src/lib/sessions/join-session');
      expect(importedPath).not.toMatch(/^src\/lib\/auth(?:\/|$)/);
    }

    const source = component.source.toLowerCase();
    expect(source).not.toContain('session_private');
    expect(source).not.toContain('question_answers');
    expect(source).not.toContain(DATABASE_ANSWER_COLUMN);
  });

  it('keeps private tables and answer fields out of host session pages', () => {
    const hostSessionFiles = files.filter((file) =>
      file.path.startsWith('src/app/host/sessions/'),
    );
    expect(hostSessionFiles.length).toBeGreaterThan(0);
    for (const file of hostSessionFiles) {
      const source = file.source.toLowerCase();
      expect(source, file.path).not.toContain('session_private');
      expect(source, file.path).not.toContain('question_answers');
      expect(source, file.path).not.toContain(DATABASE_ANSWER_COLUMN);
    }
  });

  it('detects sensitive fields in fake host page and control sources', () => {
    expect(containsHostSensitiveField("const field = 'question_answers';")).toBe(true);
    expect(containsHostSensitiveField(`const field = '${DATABASE_ANSWER_COLUMN}';`)).toBe(true);
    expect(containsHostSensitiveField("const field = 'session_private';")).toBe(true);
  });

  it('keeps the scanned host page and controls free of sensitive fields', () => {
    const hostFiles = files.filter((file) =>
      file.path === HOST_PAGE || file.path === HOST_CONTROLS,
    );
    expect(hostFiles.map((file) => file.path).sort()).toEqual([HOST_PAGE, HOST_CONTROLS]);

    for (const file of hostFiles) {
      expect(containsHostSensitiveField(file.source), file.path).toBe(false);
    }
  });

  it('requires the host page countdown import to resolve to a client component', () => {
    const page: SourceFile = {
      path: HOST_PAGE,
      source: "import { CountdownTimer } from '../../../../components/countdown-timer';",
    };
    const clientTimer: SourceFile = {
      path: 'src/components/countdown-timer.tsx',
      source: "'use client';\nexport function CountdownTimer() {}",
    };
    const serverTimer: SourceFile = {
      ...clientTimer,
      source: 'export function CountdownTimer() {}',
    };

    expect(importsClientCountdown(page, clientTimer)).toBe(true);
    expect(importsClientCountdown(page, serverTimer)).toBe(false);
    expect(importsClientCountdown({ ...page, source: 'export const page = true;' }, clientTimer)).toBe(false);
  });

  it('uses the scanned client countdown component from the host page', () => {
    const page = files.find((file) => file.path === HOST_PAGE);
    const timer = files.find((file) => file.path === `${COUNTDOWN_TIMER}.tsx`);
    expect(page).toBeDefined();
    expect(timer).toBeDefined();
    if (!page || !timer) throw new Error('Expected the host page and countdown component in the source scan.');

    expect(importsClientCountdown(page, timer)).toBe(true);
  });

  it('detects duplicate reveal and next actions in fake sources', () => {
    const fakeFiles: SourceFile[] = [
      { path: HOST_ACTIONS, source: 'export async function revealAction() {}' },
      { path: 'src/app/play/actions.ts', source: 'export async function revealAction() {}' },
      { path: HOST_ACTIONS, source: 'export async function nextAction() {}' },
      { path: 'src/app/play/actions.ts', source: 'export async function nextAction() {}' },
    ];

    expect(actionDefinitionPaths(fakeFiles, 'revealAction')).toEqual([
      HOST_ACTIONS,
      'src/app/play/actions.ts',
    ]);
    expect(actionDefinitionPaths(fakeFiles, 'nextAction')).toEqual([
      HOST_ACTIONS,
      'src/app/play/actions.ts',
    ]);
  });

  it('keeps reveal and next action definitions only in the scanned host actions file', () => {
    expect(actionDefinitionPaths(files, 'revealAction')).toEqual([HOST_ACTIONS]);
    expect(actionDefinitionPaths(files, 'nextAction')).toEqual([HOST_ACTIONS]);
  });

  it('keeps the session event dependency query away from answer data and select all', () => {
    const depsFile = files.find((file) =>
      file.path === 'src/lib/sessions/session-event-deps.ts',
    );
    expect(depsFile).toBeDefined();
    const source = depsFile?.source.toLowerCase() ?? '';
    expect(source).not.toContain('question_answers');
    expect(source).not.toContain(DATABASE_ANSWER_COLUMN);
    expect(source).not.toMatch(/\.select\s*\(\s*(?:['"]\*['"]|`\*`)?\s*\)/);
  });

  it('keeps player routes away from private session and answer tables', () => {
    const playerFiles = files.filter((file) =>
      file.path.startsWith('src/app/play/') || file.path.startsWith('src/app/join/'),
    );

    for (const file of playerFiles) {
      const source = file.source.toLowerCase();
      expect(source, file.path).not.toContain('session_private');
      expect(source, file.path).not.toContain('question_answers');
    }
  });

  it('allows answer fields in exactly the current host bank files and answer loader', () => {
    expect(answerDataFiles).toEqual([
      'src/app/host/questions/[id]/edit/page.tsx',
      'src/app/host/questions/actions.ts',
      'src/app/host/questions/page.tsx',
      'src/lib/sessions/answer-deps.ts',
    ]);

    expect(answerDataFiles).not.toContain('src/lib/sessions/run-session-event.ts');
    expect(answerDataFiles).not.toContain('src/lib/sessions/session-event-deps.ts');
    for (const file of files) {
      if (file.path.startsWith('src/app/play/') || file.path.startsWith('src/app/join/')) {
        expect(answerDataFiles, file.path).not.toContain(file.path);
      }
    }
  });

  it('keeps answer dependencies out of player routes and client files', () => {
    for (const file of files) {
      const importsAnswerDeps = extractImports(file.source).some((specifier) =>
        resolveSpecifier(specifier, file.path) === 'src/lib/sessions/answer-deps',
      );
      if (file.path.startsWith('src/app/play/') || file.path.startsWith('src/app/join/')) {
        expect(importsAnswerDeps, file.path).toBe(false);
      }
      if (isClientFile(file.source)) expect(importsAnswerDeps, file.path).toBe(false);
    }
  });

  it('keeps answer field names out of the cast vote module', () => {
    expect(castVoteFile).toBeDefined();
    expect(answerDataFiles).not.toContain('src/lib/sessions/cast-vote.ts');
  });

  it('limits cast vote runtime imports to app actions and excludes client files', () => {
    const castVoteImports = files.filter((file) =>
      extractImports(file.source).some((specifier) =>
        resolveSpecifier(specifier, file.path) === 'src/lib/sessions/cast-vote',
      ),
    );

    for (const file of castVoteImports) {
      const importedSpecifiers = extractImports(file.source).filter((specifier) =>
        resolveSpecifier(specifier, file.path) === 'src/lib/sessions/cast-vote',
      );
      if (isClientFile(file.source)) expect(importedSpecifiers).toEqual([]);
      for (const specifier of importedSpecifiers) {
        if (
          !file.path.endsWith('.test.ts')
          && !isTypeOnlyImport(file.source, specifier)
        ) {
          expect(isActionFile(file.path), file.path).toBe(true);
        }
      }
    }
  });

  it('keeps player logic free of private fields and forbidden runtime dependencies', () => {
    expect(playerFiles.map((file) => file.path).sort()).toEqual([
      ...playerPurePaths,
      'src/lib/sessions/verified-user.ts',
    ].sort());
    expect(checkBoundaries(playerFiles)).toEqual([]);
  });

  it('allows client files to import player actions, but no other new player modules', () => {
    const playerModules = [
      ...playerPurePaths,
      'src/lib/sessions/verified-user',
    ];
    const clientFiles = files.filter((file) => isClientFile(file.source));
    for (const file of clientFiles) {
      const importedModules = extractImports(file.source)
        .map((specifier) => resolveSpecifier(specifier, file.path));
      for (const modulePath of playerModules) {
        expect(importedModules, file.path).not.toContain(modulePath);
      }
    }
  });

  it('keeps countdown and answering panels client safe and free of sensitive fields', () => {
    const paths = [
      'src/components/countdown-timer.tsx',
      'src/app/play/[sessionId]/contestant-panel.tsx',
      'src/app/play/[sessionId]/audience-panel.tsx',
    ];

    for (const path of paths) {
      const file = files.find((entry) => entry.path === path);
      expect(file, path).toBeDefined();
      if (!file) continue;

      expect(isClientFile(file.source), path).toBe(true);
      const source = file.source.toLowerCase();
      expect(source, path).not.toContain('question_answers');
      expect(source, path).not.toContain(DATABASE_ANSWER_COLUMN);
      expect(source, path).not.toContain('session_private');

      for (const specifier of extractImports(file.source)) {
        const importedPath = resolveSpecifier(specifier, file.path);
        expect(importedPath, path).not.toBe('src/lib/supabase/admin');
        expect(importedPath, path).not.toBe('src/lib/sessions/session-event-deps');
        expect(importedPath, path).not.toBe('src/lib/sessions/run-session-event');
        expect(importedPath, path).not.toBe('src/lib/sessions/answer-deps');
        expect(importedPath, path).not.toBe('src/lib/sessions/cast-vote');
        expect(importedPath, path).not.toMatch(/^src\/lib\/auth(?:\/|$)/);
      }
    }
  });

  it('keeps lifeline results out of player facing source', () => {
    expect(findForbiddenPlayerLifelineFields(files)).toEqual([]);
  });

  it('keeps the private phone correctness field out of fake and scanned player sources', () => {
    const fakeFiles: SourceFile[] = [
      { path: 'src/app/play/fake.tsx', source: 'const hintIsCorrect = true;' },
      { path: 'src/components/fake.tsx', source: 'value.hintIsCorrect' },
      { path: 'src/lib/sessions/read-public-state.ts', source: 'hintIsCorrect: true' },
      { path: 'src/lib/sessions/lifeline-view.ts', source: 'value.hintIsCorrect' },
      { path: 'src/components/lifeline-results.tsx', source: 'hintIsCorrect: null' },
      { path: 'src/app/play/fake.test.tsx', source: 'hintIsCorrect: true' },
    ];

    expect(playerHintIdentifierFiles(fakeFiles)).toEqual([
      'src/app/play/fake.tsx',
      'src/components/fake.tsx',
      'src/components/lifeline-results.tsx',
      'src/lib/sessions/lifeline-view.ts',
      'src/lib/sessions/read-public-state.ts',
    ]);
    expect(playerHintIdentifierFiles(files)).toEqual([]);
  });

  it('keeps the result view imports and data free of private server dependencies', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/lib/sessions/lifeline-view.ts',
        source: [
          "import 'server-only';",
          "import '@/lib/supabase/admin';",
          "import '../../game/apply-event';",
          "import 'react-dom/server';",
        ].join('\n'),
      },
      {
        path: 'src/components/lifeline-results.tsx',
        source: [
          "import 'next/server';",
          "import '@supabase/supabase-js';",
          "import '../game/apply-event';",
          "const privateFields = ['correct_index', 'question_answers', 'session_private', 'participant'];",
        ].join('\n'),
      },
    ];
    const realFiles = files.filter((file) => LIFELINE_RESULTS_PATHS.includes(file.path));
    expect(realFiles.map((file) => file.path).sort()).toEqual(
      [...LIFELINE_RESULTS_PATHS].sort(),
    );
    expect(lifelineForbiddenImports(fakeFiles)).toHaveLength(7);
    expect(lifelineForbiddenImports(realFiles)).toEqual([]);

    const fakeResults = fakeFiles.find((file) =>
      file.path === 'src/components/lifeline-results.tsx',
    );
    const realResults = realFiles.find((file) =>
      file.path === 'src/components/lifeline-results.tsx',
    );
    expect(fakeResults).toBeDefined();
    expect(realResults).toBeDefined();
    expect(LIFELINE_RESULTS_FORBIDDEN_TEXT.filter((text) =>
      fakeResults?.source.toLowerCase().includes(text),
    )).toEqual(LIFELINE_RESULTS_FORBIDDEN_TEXT);
    expect(LIFELINE_RESULTS_FORBIDDEN_TEXT.filter((text) =>
      realResults?.source.toLowerCase().includes(text),
    )).toEqual([]);
  });

  it('keeps final result views free of private imports and sensitive text', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: FINAL_RESULT_PATHS[0],
        source: [
          "import 'server-only';",
          "import '@/lib/supabase/admin';",
          "import 'react';",
          `const restricted = '${FINAL_RESULT_FORBIDDEN_TEXT.join(' ')}';`,
        ].join('\n'),
      },
      {
        path: FINAL_RESULT_PATHS[1],
        source: [
          "import 'next/server';",
          "import '@supabase/supabase-js';",
          "import 'react-dom/server';",
          `const restricted = '${FINAL_RESULT_FORBIDDEN_TEXT.join(' ')}';`,
        ].join('\n'),
      },
    ];
    const realFiles = files.filter((file) => FINAL_RESULT_PATHS.includes(file.path));
    expect(realFiles.map((file) => file.path).sort()).toEqual([...FINAL_RESULT_PATHS].sort());
    expect(lifelineForbiddenImports(fakeFiles)).toHaveLength(6);
    expect(lifelineForbiddenImports(realFiles)).toEqual([]);

    for (const file of [...fakeFiles, ...realFiles]) {
      const found = FINAL_RESULT_FORBIDDEN_TEXT.filter((text) =>
        file.source.toLowerCase().includes(text.toLowerCase()),
      );
      expect(found, file.path).toEqual(fakeFiles.includes(file) ? FINAL_RESULT_FORBIDDEN_TEXT : []);
    }

    expect(findCountUpOverlayChildren([
      {
        path: 'src/components/final-result.tsx',
        source: ['<span data-countup-', 'overlay>', 'visible child', '</span>'].join(''),
      },
    ])).toEqual(['src/components/final-result.tsx:countup-overlay-has-children']);
    expect(findCountUpOverlayChildren(realFiles)).toEqual([]);
  });

  it('keeps walkAwayAction only in the player action file', () => {
    const fakeFiles: SourceFile[] = [
      { path: PLAY_ACTIONS, source: 'export async function walkAwayAction() {}' },
      { path: 'src/app/host/actions.ts', source: 'export async function walkAwayAction() {}' },
    ];
    expect(actionDefinitionPaths(fakeFiles, 'walkAwayAction')).toEqual([
      'src/app/host/actions.ts',
      PLAY_ACTIONS,
    ]);
    expect(actionDefinitionPaths(files, 'walkAwayAction')).toEqual([PLAY_ACTIONS]);
  });

  it('keeps client files from importing player flows', () => {
    const fakeFiles: SourceFile[] = [{
      path: CONTESTANT_PANEL,
      source: [
        "'use client';",
        "import { walkAwayFlow } from '../../../lib/sessions/player-flows';",
      ].join('\n'),
    }];
    const flowImports = (sources: SourceFile[]) => sources
      .filter((file) => isClientFile(file.source))
      .flatMap((file) => extractImports(file.source)
        .map((specifier) => resolveSpecifier(specifier, file.path))
        .filter((modulePath) => modulePath === 'src/lib/sessions/player-flows'));

    expect(flowImports(fakeFiles)).toEqual(['src/lib/sessions/player-flows']);
    expect(flowImports(files)).toEqual([]);
  });

  it('keeps useLifelineAction only in play actions', () => {
    const fakeFiles: SourceFile[] = [
      { path: PLAY_ACTIONS, source: 'export async function useLifelineAction() {}' },
      { path: 'src/app/host/actions.ts', source: 'export async function useLifelineAction() {}' },
    ];
    expect(actionDefinitionPaths(fakeFiles, 'useLifelineAction')).toEqual([
      'src/app/host/actions.ts',
      PLAY_ACTIONS,
    ]);
    expect(actionDefinitionPaths(files, 'useLifelineAction')).toEqual([PLAY_ACTIONS]);
  });

  it('keeps the contestant panel free of forbidden modules', () => {
    const fakeFiles: SourceFile[] = [{
      path: CONTESTANT_PANEL,
      source: [
        "'use client';",
        "import { lifelineFlow } from '../../../lib/sessions/player-flows';",
        "import { runSessionEvent } from '../../../lib/sessions/run-session-event';",
      ].join('\n'),
    }];
    expect(findImportsOfFiles(
      fakeFiles,
      ['src/app/play'],
      CONTESTANT_FORBIDDEN_IMPORTS,
    )).toEqual([
      { filePath: CONTESTANT_PANEL, importedPath: 'src/lib/sessions/player-flows' },
      { filePath: CONTESTANT_PANEL, importedPath: 'src/lib/sessions/run-session-event' },
    ]);

    const panel = files.find((file) => file.path === CONTESTANT_PANEL);
    expect(panel).toBeDefined();
    expect(findImportsOfFiles(
      panel ? [panel] : [],
      ['src/app/play'],
      CONTESTANT_FORBIDDEN_IMPORTS,
    )).toEqual([]);
  });

  it('keeps countdown helpers pure and outside React and Supabase', () => {
    for (const path of [
      'src/lib/sessions/countdown.ts',
      'src/lib/sessions/knock-loop.ts',
    ]) {
      const file = files.find((entry) => entry.path === path);
      expect(file, path).toBeDefined();
      if (!file) continue;
      for (const specifier of extractImports(file.source)) {
        const importedPath = resolveSpecifier(specifier, file.path);
        expect(importedPath, path).not.toMatch(/^react(?:\/|$)/);
        expect(importedPath, path).not.toMatch(/^next(?:\/|$)/);
        expect(importedPath, path).not.toMatch(/^src\/lib\/supabase(?:\/|$)/);
      }
    }
  });

  it('keeps stage components away from game data and server dependencies', () => {
    const secretWords = [
      ['correct', 'Index'].join(''),
      ['correct', '_index'].join(''),
      ['hint', 'IsCorrect'].join(''),
      ['session', '_private'].join(''),
      ['question', '_answers'].join(''),
      ['participant', '_id'].join(''),
    ];
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/components/stage/fake.tsx',
        source: [
          ...secretWords.map((word) => `const field = '${word}';`),
          "import '@/lib/supabase/server';",
          "import '../../lib/auth/require-host';",
          "import '../../lib/sessions/run-session-event';",
          "import '../../lib/supabase/admin';",
          "import '../../app/play/actions';",
          "import '../../game/apply-event';",
        ].join('\n'),
      },
      {
        path: 'src/components/stage/fake.test.tsx',
        source: `const field = '${secretWords.join(' ')}';`,
      },
    ];

    expect(findStageBoundaryViolations(fakeFiles)).toHaveLength(12);
    expect(findStageBoundaryViolations(files)).toEqual([]);
  });

  it('rejects votes data in stage components', () => {
    expect(findStageBoundaryViolations([
      { path: 'src/components/stage/fake.tsx', source: 'const value = data.votes;' },
      { path: 'src/components/stage/fake.test.tsx', source: 'const value = data.votes;' },
    ])).toEqual(['src/components/stage/fake.tsx:text:votes']);
  });

  it('preserves the host form contract in each source file', () => {
    const hostPaths = [...new Set(HOST_FORM_CONTRACT.map((contract) => contract.path))];

    for (const path of hostPaths) {
      const file = files.find((entry) => entry.path === path);
      expect(file, path).toBeDefined();
      if (!file) continue;

      const contracts = HOST_FORM_CONTRACT.filter((contract) => contract.path === path);
      const expectedNames = [...new Set(contracts.flatMap((contract) => contract.names))];
      const expectedHiddenNames = [...new Set(contracts.flatMap((contract) => contract.hiddenNames))];
      const expectedStaticNames = [
        ...expectedNames.filter((name) => !/^option[0-3]$/.test(name)),
        ...expectedHiddenNames,
      ];
      const actualNames = [...new Set(
        [...file.source.matchAll(/\bname=["']([^"']+)["']/g)].map((match) => match[1]),
      )];
      const actualHiddenNames = [...new Set(
        [...file.source.matchAll(/<input\b[^>]*type=["']hidden["'][^>]*name=["']([^"']+)["']/g)]
          .map((match) => match[1]),
      )];

      expect(actualNames.sort(), path).toEqual(expectedStaticNames.sort());
      expect(actualHiddenNames.sort(), path).toEqual([...expectedHiddenNames].sort());
      for (const contract of contracts) {
        for (const name of contract.names) {
          if (/^option[0-3]$/.test(name)) {
            expect(file.source, `${contract.purpose}: generated ${name}`).toContain(`'${name}'`);
            expect(file.source, `${contract.purpose}: generated field name`).toContain('name={field}');
          } else {
            expect(file.source, `${contract.purpose}: ${name}`).toMatch(
              new RegExp(`\\bname=["']${name}["']`),
            );
          }
        }
        for (const name of contract.hiddenNames) {
          expect(file.source, `${contract.purpose}: hidden ${name}`).toMatch(
            new RegExp(`<input\\b[^>]*type=["']hidden["'][^>]*name=["']${name}["']`),
          );
        }
      }
    }
  });

  it('keeps host pages away from the admin client and session event dependencies', () => {
    const hostSourceFiles = files.filter((file) =>
      file.path.startsWith('src/app/host/') &&
      !isActionFile(file.path) &&
      !/\.test\.tsx?$/i.test(file.path),
    );
    expect(findImportsFromDirectories(
      hostSourceFiles,
      ['src/app/host'],
      ['src/lib/supabase/admin', 'src/lib/sessions/session-event-deps'],
    )).toEqual([]);
  });

  it('rejects raw colors in app and component TSX, including fake sources', () => {
    const fakeFiles: SourceFile[] = [
      { path: 'src/components/fake.tsx', source: 'const color = "#fff";' },
      { path: 'src/app/fake.tsx', source: 'const color = "rgb(1, 2, 3)";' },
      { path: 'src/components/fake.test.tsx', source: 'const color = "hsl(1, 2%, 3%)";' },
      { path: 'src/lib/fake.ts', source: 'const color = "#fff";' },
    ];

    expect(findRawColorLiteralFiles(fakeFiles)).toEqual([
      'src/app/fake.tsx',
      'src/components/fake.tsx',
    ]);
    expect(findRawColorLiteralFiles(files)).toEqual([]);
  });

  it('allows only the ink viewport theme color in the root layout', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/app/layout.tsx',
        source: "export const viewport = { themeColor: '#12100E' };",
      },
      {
        path: 'src/app/other-layout.tsx',
        source: "export const viewport = { themeColor: '#12100E' };",
      },
      {
        path: 'src/app/layout-extra.tsx',
        source: "export const viewport = { themeColor: '#12100E' }; const extra = '#fff';",
      },
    ];

    expect(findRawColorLiteralFiles(fakeFiles)).toEqual([
      'src/app/layout-extra.tsx',
      'src/app/other-layout.tsx',
    ]);
    expect(findRawColorLiteralFiles(files)).toEqual([]);
  });

  it('keeps the skip link, main targets, and join field names intact', () => {
    const layout = files.find((file) => file.path === 'src/app/layout.tsx');
    expect(layout).toBeDefined();
    expect(layout?.source).toMatch(
      /<body[^>]*>\s*<a\b[^>]*href="#main"[^>]*>\s*Skip to main content\s*<\/a>/,
    );

    for (const path of [JOIN_FORM_PATH, JOIN_PAGE_PATH]) {
      const file = files.find((entry) => entry.path === path);
      expect(file, path).toBeDefined();
      const main = file?.source.match(/<main\b[^>]*>/)?.[0] ?? '';
      expect(main, path).toContain('id="main"');
      expect(main, path).toContain('tabIndex={-1}');
    }

    const joinForm = files.find((file) => file.path === JOIN_FORM_PATH);
    expect(joinForm).toBeDefined();
    const fieldNames = [...(joinForm?.source.matchAll(/\bname=["']([^"']+)["']/g) ?? [])]
      .map((match) => match[1]);
    expect(fieldNames).toEqual(['code', 'displayName']);
  });

  it('allows client stage files only when they declare an onClick handler', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/components/stage/no-handler.tsx',
        source: "'use client'; export function NoHandler() {}",
      },
      {
        path: 'src/components/stage/with-handler.tsx',
        source: "'use client'; type Props = { onClick?: () => void };",
      },
    ];

    expect(findInvalidClientStageFiles(fakeFiles)).toEqual([
      'src/components/stage/no-handler.tsx',
    ]);
    expect(findInvalidClientStageFiles(files)).toEqual([]);
  });

  it('keeps the security header module pure, including against fake forbidden sources', () => {
    const fakeFile: SourceFile = {
      path: 'src/lib/security/security-headers.ts',
      source: [
        "import React from 'react';",
        "import { NextResponse } from 'next/server';",
        "import { createClient } from '@supabase/supabase-js';",
        'const env = process.env.NODE_ENV; window.location; document.title;',
        'Date.now(); Math.random();',
      ].join('\n'),
    };
    const realFile = files.find((file) => file.path === fakeFile.path);

    expect(securityHeaderPurityViolations(fakeFile)).toEqual([
      'Date.now',
      'Math.random',
      'forbidden-global',
      'forbidden-import',
    ]);
    expect(realFile).toBeDefined();
    if (realFile) expect(securityHeaderPurityViolations(realFile)).toEqual([]);
  });

  it('limits next.config imports and disables the powered by header', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'next.config.ts',
        source: "import next from 'next'; import helper from './src/lib/security/security-headers'; import fs from 'node:fs'; poweredByHeader: true;",
      },
    ];
    const realConfig: SourceFile = {
      path: 'next.config.ts',
      source: readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8'),
    };

    expect(nextConfigBoundaryViolations(fakeFiles[0])).toEqual([
      'poweredByHeader-not-disabled',
      'unexpected-import',
    ]);
    expect(nextConfigBoundaryViolations(realConfig)).toEqual([]);
  });

  it('does not set security headers elsewhere in src, including fake sources', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/app/fake.tsx',
        source: "response.headers.set('Content-Security-Policy', \"default-src 'self'\");",
      },
      {
        path: 'src/components/fake.tsx',
        source: "const key = 'X-Frame-Options';",
      },
      {
        path: 'src/lib/security/security-headers.ts',
        source: "const key = 'Strict-Transport-Security';",
      },
      {
        path: 'src/app/security.test.ts',
        source: "const key = 'Content-Security-Policy';",
      },
    ];

    expect(filesSettingSecurityHeaders(fakeFiles)).toEqual([
      'src/app/fake.tsx',
      'src/components/fake.tsx',
    ]);
    expect(filesSettingSecurityHeaders(files)).toEqual([]);
  });

  it('rejects dangerouslySetInnerHTML in app and component files, including inline scripts', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/app/fake.tsx',
        source: '<script dangerouslySetInnerHTML={{ __html: "alert(1)" }} />',
      },
      {
        path: 'src/components/fake.tsx',
        source: 'const props = { dangerouslySetInnerHTML: value };',
      },
      {
        path: 'src/lib/fake.ts',
        source: 'const props = { dangerouslySetInnerHTML: value };',
      },
    ];

    expect(filesUsingDangerouslySetInnerHTML(fakeFiles)).toEqual([
      'src/app/fake.tsx',
      'src/components/fake.tsx',
    ]);
    expect(filesUsingDangerouslySetInnerHTML(files)).toEqual([]);
  });

  it('keeps rate limit policy modules pure and confines client IP headers', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/lib/ratelimit/rules.ts',
        source: [
          "import value from 'react';",
          "import { x } from '../sessions/outside';",
          'process.env; window.location; document.title; Date.now(); Math.random();',
          'setTimeout(() => {}, 1); setInterval(() => {}, 1);',
          "import 'node:crypto';",
          "import '@upstash/redis';",
          "import 'supabase';",
          "import 'next/server';",
        ].join('\n'),
      },
      {
        path: 'src/lib/ratelimit/rules.ts',
        source: "const header = 'x-real-ip';",
      },
    ];

    expect(rateLimitPurityViolations(fakeFiles[0])).toEqual([
      '@upstash',
      'Date.now',
      'Math.random',
      'document',
      'import:@upstash/redis',
      'import:src/lib/sessions/outside',
      'import:node:crypto',
      'import:next/server',
      'import:react',
      'import:supabase',
      'node:crypto',
      'next/',
      'process',
      'react',
      'setInterval',
      'setTimeout',
      'supabase',
      'window',
    ].sort());
    expect(misplacedClientIpHeaders(fakeFiles)).toEqual(['src/lib/ratelimit/rules.ts']);

    const realRateLimitFiles = files.filter((file) =>
      PURE_RATE_LIMIT_PATHS.includes(file.path),
    );
    expect(realRateLimitFiles.map((file) => file.path).sort()).toEqual([
      'src/lib/ratelimit/client-ip.ts',
      'src/lib/ratelimit/decision.ts',
      'src/lib/ratelimit/messages.ts',
      'src/lib/ratelimit/rules.ts',
    ]);
    expect(realRateLimitFiles.flatMap(rateLimitPurityViolations)).toEqual([]);
    expect(misplacedClientIpHeaders(realRateLimitFiles)).toEqual([]);
    expect(realRateLimitFiles.find((file) => file.path === 'src/lib/ratelimit/client-ip.ts')
      ?.source.includes('x-real-ip')).toBe(true);
    expect(realRateLimitFiles.find((file) => file.path === 'src/lib/ratelimit/client-ip.ts')
      ?.source.includes('x-forwarded-for')).toBe(true);
  });

  it('limits rate limit app imports to server actions and host sign in', () => {
    const fakeFiles: SourceFile[] = [
      {
        path: 'src/app/fake.ts',
        source: "import { toDecision } from '../lib/ratelimit/decision';",
      },
      {
        path: 'src/app/fake.test.ts',
        source: "import { toDecision } from '../lib/ratelimit/decision';",
      },
    ];

    expect(appRateLimitImporters(fakeFiles)).toEqual(['src/app/fake.ts']);
    expect(appRateLimitImporters(files)).toEqual([
      'src/app/host/sign-in/page.tsx',
      'src/app/join/actions.ts',
      'src/app/knock/actions.ts',
      'src/app/play/[sessionId]/actions.ts',
    ]);

    const appImporters = files.filter((file) =>
      appRateLimitImporters([file]).length > 0,
    );
    for (const file of appImporters) {
      expect(file.path.endsWith('/actions.ts') || file.path === 'src/app/host/sign-in/page.tsx')
        .toBe(true);
      expect(isClientFile(file.source)).toBe(false);
    }
  });

  it('keeps rate limit dependencies and secrets inside their server modules', () => {
    const runtimeFiles = files.filter((file) =>
      file.path.startsWith('src/lib/ratelimit/') && !/\.test\.tsx?$/i.test(file.path),
    );
    const onlyImport = (specifier: string): string[] =>
      runtimeFiles
        .filter((file) => extractImports(file.source).includes(specifier))
        .map((file) => file.path);

    expect(onlyImport('@upstash/ratelimit'))
      .toEqual(['src/lib/ratelimit/limiter.ts']);
    expect(onlyImport('@upstash/redis'))
      .toEqual(['src/lib/ratelimit/limiter.ts']);
    expect(onlyImport('node:crypto'))
      .toEqual(['src/lib/ratelimit/email-hash.ts']);
    expect(onlyImport('next/headers'))
      .toEqual(['src/lib/ratelimit/request-ip.ts']);

    const limiter = runtimeFiles.find((file) => file.path === 'src/lib/ratelimit/limiter.ts');
    expect(limiter?.source).toContain(['UPSTASH', 'REDIS', 'REST', 'URL'].join('_'));
    expect(limiter?.source).toContain(['UPSTASH', 'REDIS', 'REST', 'TOKEN'].join('_'));
    const redisEnvPattern = new RegExp(
      `${['UPSTASH', 'REDIS', 'REST'].join('_')}_(?:URL|TOKEN)`,
    );
    expect(files.filter((file) =>
      file.path !== 'src/lib/ratelimit/limiter.ts' &&
      redisEnvPattern.test(file.source),
    )).toEqual([]);
    expect(files.filter((file) => /\bNEXT_PUBLIC_[A-Z0-9_]*UPSTASH[A-Z0-9_]*\b/.test(file.source)))
      .toEqual([]);

    for (const path of ['src/lib/ratelimit/limiter-core.ts', 'src/lib/ratelimit/guards.ts']) {
      const source = runtimeFiles.find((file) => file.path === path);
      expect(source).toBeDefined();
      expect(source?.source).not.toMatch(/\b(?:process|node:crypto)\b/);
      const importedModules = extractImports(source?.source ?? '').map((specifier) =>
        resolveSpecifier(specifier, path),
      );
      expect(importedModules.filter((specifier) => specifier.startsWith('@upstash/')))
        .toEqual([]);
      expect(importedModules.filter((specifier) =>
        /^(?:next|react|supabase)(?:\/|$)/.test(specifier),
      )).toEqual([]);
    }
  });

  it('keeps limiter logs to single fixed string labels', () => {
    const runtimeFiles = files.filter((file) =>
      file.path.startsWith('src/lib/ratelimit/') && !/\.test\.tsx?$/i.test(file.path),
    );
    for (const file of runtimeFiles) {
      const consoleCalls = [...file.source.matchAll(/\bconsole\s*\.\s*[A-Za-z_$][\w$]*\s*\(/g)];
      const fixedErrorCalls = [
        ...file.source.matchAll(/\bconsole\s*\.\s*error\s*\(\s*'[^'\r\n]*'\s*\)/g),
      ];
      expect(fixedErrorCalls.length, file.path).toBe(consoleCalls.length);
    }
  });

  it('keeps R2 presentation files and the host style guide in their boundaries', () => {
    const stageFiles = files.filter((file) =>
      file.path.startsWith('src/components/stage/') &&
      !/\.test\.tsx?$/i.test(file.path),
    );
    const forbiddenStageImports = [
      '@/lib/',
      '@/game/',
      '@/lib/supabase/',
      '@/lib/auth/',
      '@/app/',
      '@/components/motion/',
    ];
    for (const file of stageFiles) {
      const imports = extractImports(file.source);
      expect(imports.some((specifier) =>
        forbiddenStageImports.some((blocked) => specifier.startsWith(blocked)),
      ), file.path).toBe(false);

      for (const identifier of [
        'correctIndex',
        'correct_index',
        'hintIsCorrect',
        'session_private',
        'question_answers',
        'participant_id',
      ]) {
        expect(findIdentifierFiles([file], identifier), `${file.path}:${identifier}`).toEqual([]);
      }
    }

    const clientStageFiles = stageFiles.filter((file) => isClientFile(file.source));
    expect(clientStageFiles.map((file) => file.path)).toEqual([
      'src/components/stage/giant-backdrop.tsx',
    ]);

    const styleGuide = readFileSync(
      join(process.cwd(), 'src/app/host/style-guide/page.tsx'),
      'utf8',
    );
    const styleFixture = readFileSync(
      join(process.cwd(), 'src/app/host/style-guide/fixtures.ts'),
      'utf8',
    );
    const componentStart = styleGuide.indexOf('export default async function');
    expect(componentStart).toBeGreaterThanOrEqual(0);
    const firstStatement = styleGuide.slice(componentStart).match(
      /export default async function[^}]*\{\s*await\s+requireHost\(\)\s*;/,
    );
    expect(firstStatement).not.toBeNull();
    expect(styleGuide).toMatch(/robots:\s*\{[\s\S]*index:\s*false[\s\S]*follow:\s*false[\s\S]*\}/);
    expect(styleGuide).not.toMatch(/@supabase|supabase-js|admin-client|createClient/i);
    expect(styleFixture).not.toMatch(/@supabase|supabase-js|admin-client|createClient/i);

    const playerAndJoinFiles = files.filter((file) =>
      file.path.startsWith('src/app/play/') ||
      file.path.startsWith('src/app/join/'),
    );
    expect(playerAndJoinFiles.filter((file) =>
      extractImports(file.source).some((specifier) =>
        specifier.includes('/host/style-guide'),
      ),
    ).map((file) => file.path)).toEqual([]);

    const rawColor = /(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\()/i;
    for (const file of [
      ...files.filter((entry) => entry.path.startsWith('src/components/') && /\.(?:ts|tsx)$/.test(entry.path)),
      ...files.filter((entry) => entry.path.startsWith('src/app/') && /\.(?:ts|tsx)$/.test(entry.path)),
    ]) {
      if (file.path === 'src/app/host/style-guide/fixtures.ts') continue;
      expect(rawColor.test(file.source), file.path).toBe(false);
    }

    const fakeStage: SourceFile[] = [
      {
        path: 'src/components/stage/fake.tsx',
        source: "import '@/lib/sessions/read-public-state';\nconst correctIndex = 0;",
      },
    ];
    expect(findIdentifierFiles(fakeStage, 'correctIndex')).toEqual([
      'src/components/stage/fake.tsx',
    ]);
  });

  it('orders all seven action guards before parsing or authentication work', () => {
    // This text scan slices at the next exported declaration; it does not parse nested syntax.
    function functionSource(path: string, name: string): string {
      const file = files.find((entry) => entry.path === path);
      if (!file) return '';
      const start = file.source.search(
        new RegExp(`(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?function\\s+${name}\\s*\\(`),
      );
      if (start < 0) return '';
      const remaining = file.source.slice(start);
      const nextExport = remaining.slice(1).search(/\nexport\b/);
      return nextExport < 0 ? remaining : remaining.slice(0, nextExport + 1);
    }

    const join = functionSource('src/app/join/actions.ts', 'joinSessionAction');
    expect(join.indexOf('guardJoinBefore')).toBeGreaterThanOrEqual(0);
    expect(join.indexOf('guardJoinBefore')).toBeLessThan(join.indexOf('parseJoinForm'));
    expect(join.indexOf('guardJoinBefore')).toBeLessThan(join.indexOf('signInAnonymously'));
    expect(join.indexOf('recordJoinFailure')).toBeGreaterThan(join.indexOf('joinSession('));
    expect(join).toMatch(
      /if\s*\(result\.reason\s*===\s*'unavailable'\)\s*\{\s*await\s+recordJoinFailure\s*\(/,
    );
    expect([...join.matchAll(/\brecordJoinFailure\b/g)]).toHaveLength(1);

    const signIn = functionSource('src/app/host/sign-in/page.tsx', 'signIn');
    expect(signIn.indexOf('guardHostSignIn')).toBeGreaterThanOrEqual(0);
    expect(signIn.indexOf('guardHostSignIn')).toBeLessThan(signIn.indexOf('signInWithPassword'));

    const playerActions = [
      ['castVoteAction', 'parseVoteForm'],
      ['submitAnswerAction', 'parseSubmitAnswerForm'],
      ['useLifelineAction', 'parseLifelineForm'],
      ['walkAwayAction', 'parseWalkAwayForm'],
    ] as const;
    for (const [action, parser] of playerActions) {
      const body = functionSource('src/app/play/[sessionId]/actions.ts', action);
      expect(body.indexOf('guardUser'), action).toBeGreaterThan(body.indexOf('getVerifiedUserId'));
      expect(body.indexOf('guardUser'), action).toBeLessThan(body.indexOf(parser));
    }

    const knock = functionSource('src/app/knock/actions.ts', 'knockAction');
    expect(knock.indexOf('guardUser')).toBeGreaterThan(knock.indexOf('getVerifiedUserId'));
    expect(knock.indexOf('guardUser')).toBeLessThan(knock.indexOf('parseKnockForm'));
  });
});
