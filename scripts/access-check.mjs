// ACCESS CHECK: verifies who can and cannot read or change what, against the LIVE Supabase project.
//
// What it does: creates temporary accounts (two hosts, one signed-up user with no host role, two anonymous
// players) and one test session with 15 temporary questions, then tries to read and write every table and
// call every function as each kind of user, using ONLY the public anon key and that user's own login.
// "Denied" results only count as a pass when a matching positive control proves the same login CAN read
// data it is allowed to. Everything it creates is tagged with a run id and deleted at the end.
//
// It uses the service role key only to create fixtures, to flip the fixture session's status, and to clean up.
// Run it only against the project you mean to test, and not while a real game is running.
//
// Run (PowerShell, from the project root):
//   $env:ACCESS_CHECK_CONFIRM = '<project ref: the first part of your Supabase URL>'
//   npm run access:check
//   npm run access:check -- --anon-burst=40     (also tests the anonymous sign-in rate limit setting)
//
// Statuses: PASS = the expected result. FAIL = a real problem: do not deploy. INCONCLUSIVE = the check
// could not prove anything (a control failed or a call was malformed): read the detail and re-run.
// Exit codes: 0 all pass, 1 any fail, 2 setup or cleanup problem, 3 only inconclusive results remain.
//
// To add a check: write one rec('ID', 'group', 'title', async () => ({ status, detail })) call in
// runChecks() using the helpers in scripts/lib/access-checks.mjs, then add a test for any new helper.

import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  buildBaseState,
  classifyAllowed,
  classifyErrorCode,
  classifyNoError,
  deniedWithControl,
  formatReport,
  generateCode,
  lockOutcome,
  makeRow,
  parseBurst,
  projectRefFromUrl,
  rpcDeniedWithControl,
  scrub,
  summarize,
} from './lib/access-checks.mjs';

const REQUIRED = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

function stop(message, code = 2) {
  console.error(scrub(message));
  process.exit(code);
}

// ---- Safety gate: nothing touches the network before this passes ----
const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) stop(`Missing environment variables: ${missing.join(', ')}`);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ref = projectRefFromUrl(url);
if (!ref) stop('Could not read a project reference from NEXT_PUBLIC_SUPABASE_URL.');
if (process.env.ACCESS_CHECK_CONFIRM !== ref) {
  stop(
    `This script creates and deletes temporary accounts and test sessions in the Supabase project "${ref}".\n` +
      `To continue, set ACCESS_CHECK_CONFIRM to exactly "${ref}" and run it again.`,
  );
}
const burst = parseBurst(process.argv.slice(2));
if (!burst.ok) stop('--anon-burst must be a whole number from 1 to 100.');

// ---- State ----
const runId = randomUUID().slice(0, 8);
const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const makeClient = (key) => createClient(url, key, authOptions);
const admin = makeClient(serviceKey);
const createdUsers = [];
const createdSessions = [];
const rows = [];
const controls = { memberSeesSession: false, hostASeesOwn: false, memberGetsEvents: false };
const ZERO = '00000000-0000-4000-8000-000000000000';
const TABLES = ['questions', 'question_answers', 'sessions', 'session_private', 'session_questions', 'participants', 'votes'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const questionArgs = (text, correct = 0) => ({
  p_subject: 'english',
  p_difficulty: 'easy',
  p_text: text,
  p_options: ['Option A', 'Option B', 'Option C', 'Option D'],
  p_correct_index: correct,
});

const RPC_CALLS = {
  cast_vote: { p_session_id: ZERO, p_user_id: ZERO, p_option: 0, p_now_ms: 1 },
  commit_transition: {
    p_session_id: ZERO, p_expected_version: 0, p_engine_state: {}, p_public_state: {},
    p_current_question: null, p_set_contestant_id: null,
  },
  create_session: {
    p_host_id: ZERO, p_code: 'ABCDEF', p_public_state: {}, p_engine_state: {}, p_question_ids: Array(15).fill(ZERO),
  },
  join_session: { p_user_id: ZERO, p_code: 'ABCDEF', p_display_name: 'x', p_max_audience: 1 },
  create_question: questionArgs('x'),
  update_question: { p_id: ZERO, ...questionArgs('x') },
};

async function rec(id, group, title, fn) {
  try {
    const r = await fn();
    rows.push(makeRow(id, group, title, r.status, r.detail ?? ''));
  } catch (e) {
    rows.push(makeRow(id, group, title, 'INCONCLUSIVE', `the check could not run: ${scrub(e?.message ?? e).slice(0, 100)}`));
  }
}

async function makeHostLike(label, appMetadata) {
  const email = `access-check-${runId}-${label}@example.test`;
  const password = randomBytes(24).toString('base64url');
  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true, ...(appMetadata ? { app_metadata: appMetadata } : {}),
  });
  if (created.error || !created.data?.user) throw new Error(`createUser ${label} failed (${created.error?.code ?? 'no user'})`);
  createdUsers.push(created.data.user.id);
  const client = makeClient(anonKey);
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw new Error(`sign-in ${label} failed (${signedIn.error.code ?? 'error'})`);
  return { id: created.data.user.id, email, password, client };
}

async function makeAnonymous() {
  const client = makeClient(anonKey);
  const res = await client.auth.signInAnonymously();
  if (res.error || !res.data?.user) throw new Error(`anonymous sign-in failed (${res.error?.code ?? 'no user'})`);
  createdUsers.push(res.data.user.id);
  return { id: res.data.user.id, client };
}

async function setStatus(sessionId, status) {
  const state = { ...buildBaseState(), status, position: status === 'waiting' ? 0 : 1 };
  const res = await admin.from('sessions').update({ public_state: state }).eq('id', sessionId);
  if (res.error) throw new Error(`could not set status (${res.error.code ?? 'error'})`);
}

async function cleanup() {
  let ok = true;
  for (const id of createdSessions) {
    const res = await admin.from('sessions').delete().eq('id', id);
    if (res.error) { ok = false; console.error(`cleanup: could not delete a test session (${res.error.code ?? 'error'})`); }
  }
  for (const id of createdUsers) {
    const res = await admin.auth.admin.deleteUser(id);
    if (res.error) { ok = false; console.error(`cleanup: could not delete a test user (${res.error.code ?? 'error'})`); }
  }
  if (!ok) console.error(`Leftovers may remain. Run id: ${runId}. Users have emails starting access-check-${runId}- and display names starting access-.`);
  return ok;
}

function listen(client, sessionId, name) {
  const state = { subscribed: false, events: 0, channel: null };
  state.channel = client
    .channel(`access-${runId}-${name}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, () => { state.events += 1; })
    .subscribe((status) => { if (status === 'SUBSCRIBED') state.subscribed = true; });
  return state;
}

async function waitFor(predicate, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (predicate()) return true;
    await sleep(100);
  }
  return predicate();
}

async function runChecks(ctx) {
  const { hostA, hostB, userC, p1, p2, sessionA, questionIds } = ctx;
  const anon = makeClient(anonKey);
  const textOf = async (id) => (await admin.from('questions').select('text').eq('id', id).single()).data?.text ?? null;

  // A: not logged in
  for (const [i, table] of TABLES.entries()) {
    await rec(`A${i + 1}`, 'no login', `read ${table}`, async () => deniedWithControl(await anon.from(table).select('*'), true));
  }
  await rec('A8', 'no login', 'call each of the six functions', async () => {
    const bad = [];
    for (const [name, args] of Object.entries(RPC_CALLS)) {
      const r = rpcDeniedWithControl(await anon.rpc(name, args));
      if (r.status !== 'PASS') bad.push(`${name}: ${r.detail}`);
    }
    return bad.length === 0 ? { status: 'PASS', detail: 'all six denied' } : { status: 'FAIL', detail: bad.join('; ') };
  });
  await rec('A9', 'no login', 'call private.is_host', async () => rpcDeniedWithControl(await anon.schema('private').rpc('is_host')));

  // B: anonymous member of session A
  const p1sessions = await p1.client.from('sessions').select('id, public_state');
  await rec('B1', 'member', 'sees exactly their own session', async () => {
    const d = p1sessions.data;
    if (p1sessions.error || !Array.isArray(d) || d.length === 0) return { status: 'INCONCLUSIVE', detail: 'the member could not read their own session (control)' };
    if (d.length !== 1 || d[0].id !== sessionA) return { status: 'FAIL', detail: `${d.length} session row(s), not exactly their own` };
    controls.memberSeesSession = true;
    return { status: 'PASS', detail: 'one row, their own' };
  });
  await rec('B2', 'member', 'roster contains only their own session', async () => {
    const r = await p1.client.from('participants').select('session_id');
    if (r.error || !Array.isArray(r.data) || r.data.length === 0) return { status: 'INCONCLUSIVE', detail: 'the member could not read the roster (control)' };
    return r.data.every((x) => x.session_id === sessionA) ? { status: 'PASS', detail: `${r.data.length} row(s), all their session` } : { status: 'FAIL', detail: 'rows from another session came back' };
  });
  for (const [i, table] of ['questions', 'question_answers', 'session_private', 'votes', 'session_questions'].entries()) {
    await rec(`B${i + 3}`, 'member', `read ${table}`, async () => deniedWithControl(await p1.client.from(table).select('*'), controls.memberSeesSession));
  }
  await rec('B8', 'member', 'insert into the protected tables', async () => {
    const attempts = [
      ['questions', { subject: 'english', difficulty: 'easy', text: 'x', options: ['a', 'b', 'c', 'd'], created_by: p1.id }],
      ['sessions', { code: 'ZZZZZZ', host_id: p1.id, public_state: {}, current_question: null }],
      ['participants', { session_id: sessionA, user_id: p1.id, display_name: 'x', role: 'contestant' }],
      ['session_private', { session_id: sessionA, engine_state: {} }],
      ['votes', { session_id: sessionA, position: 1, participant_id: ZERO, option_index: 0 }],
    ];
    const leaked = [];
    for (const [table, row] of attempts) {
      const r = await p1.client.from(table).insert(row).select();
      if (deniedWithControl(r, true).status === 'FAIL') leaked.push(table);
    }
    return leaked.length === 0 ? { status: 'PASS', detail: 'all five denied' } : { status: 'FAIL', detail: `insert worked on: ${leaked.join(', ')}` };
  });
  await rec('B9', 'member', 'change the session row', async () => deniedWithControl(await p1.client.from('sessions').update({ public_state: { status: 'finished' } }).eq('id', sessionA).select(), true));
  await rec('B10', 'member', 'delete roster rows', async () => deniedWithControl(await p1.client.from('participants').delete().eq('session_id', sessionA).select(), true));
  await rec('B11', 'member', 'call each of the six functions', async () => {
    const bad = [];
    for (const [name, args] of Object.entries(RPC_CALLS)) {
      const r = rpcDeniedWithControl(await p1.client.rpc(name, args));
      if (r.status !== 'PASS') bad.push(`${name}: ${r.detail}`);
    }
    return bad.length === 0 ? { status: 'PASS', detail: 'all six denied' } : { status: 'FAIL', detail: bad.join('; ') };
  });
  await rec('B12', 'member', 'the public state they receive carries no secrets', async () => {
    const ps = p1sessions.data?.[0]?.public_state;
    if (!ps) return { status: 'INCONCLUSIVE', detail: 'no public state to inspect (control)' };
    const clean = (ps.correctIndex ?? null) === null && (ps.lifelines?.phone?.hintIsCorrect ?? null) === null;
    return clean ? { status: 'PASS', detail: 'correctIndex and hintIsCorrect are null' } : { status: 'FAIL', detail: 'a secret field is set' };
  });

  // C: anonymous non-member
  await rec('C1', 'non-member', 'read sessions', async () => deniedWithControl(await p2.client.from('sessions').select('*'), controls.memberSeesSession));
  await rec('C2', 'non-member', 'read participants', async () => deniedWithControl(await p2.client.from('participants').select('*'), controls.memberSeesSession));
  await rec('C3', 'non-member', 'read session_questions', async () => deniedWithControl(await p2.client.from('session_questions').select('*'), controls.memberSeesSession));

  // F (reads only): host A positive controls
  await rec('F1', 'host', 'host A reads their own questions', async () => {
    const r = await hostA.client.from('questions').select('id');
    if (classifyAllowed(r, 15) !== 'ALLOWED') return { status: 'INCONCLUSIVE', detail: 'host A could not read their own questions (control)' };
    controls.hostASeesOwn = true;
    return { status: r.data.length === 15 ? 'PASS' : 'FAIL', detail: `${r.data.length} row(s)` };
  });
  await rec('F2', 'host', 'host A reads their own answers', async () => {
    const r = await hostA.client.from('question_answers').select('question_id');
    return classifyAllowed(r, 15) === 'ALLOWED' ? { status: 'PASS', detail: `${r.data.length} row(s)` } : { status: 'INCONCLUSIVE', detail: 'host A could not read their answers (control)' };
  });
  await rec('F3', 'host', 'host A reads their session', async () => {
    const r = await hostA.client.from('sessions').select('id');
    return classifyAllowed(r, 1) === 'ALLOWED' ? { status: 'PASS', detail: `${r.data.length} row(s)` } : { status: 'INCONCLUSIVE', detail: 'host A could not read their session (control)' };
  });
  await rec('F4', 'host', 'host A reads their session questions', async () => {
    const r = await hostA.client.from('session_questions').select('position');
    return classifyAllowed(r, 15) === 'ALLOWED' ? { status: 'PASS', detail: `${r.data.length} row(s)` } : { status: 'INCONCLUSIVE', detail: 'host A could not read the question order (control)' };
  });
  await rec('F5', 'host', 'host A cannot read session_private', async () => deniedWithControl(await hostA.client.from('session_private').select('*'), controls.hostASeesOwn));
  await rec('F6', 'host', 'host A cannot read votes', async () => deniedWithControl(await hostA.client.from('votes').select('*'), controls.hostASeesOwn));

  // D: signed-in user with no host role
  await rec('D1', 'no host role', 'create a question', async () => rpcDeniedWithControl(await userC.client.rpc('create_question', questionArgs('access-check no role')), controls.hostASeesOwn));
  await rec('D2', 'no host role', 'read questions', async () => deniedWithControl(await userC.client.from('questions').select('*'), controls.hostASeesOwn));
  await rec('D3', 'no host role', 'read sessions', async () => deniedWithControl(await userC.client.from('sessions').select('*'), controls.hostASeesOwn));
  await rec('D4', 'no host role', 'cannot become a host by editing user metadata', async () => {
    const upd = await userC.client.auth.updateUser({ data: { role: 'host' } });
    if (upd.error) return { status: 'INCONCLUSIVE', detail: 'could not set user metadata for the test' };
    const again = await userC.client.auth.signInWithPassword({ email: userC.email, password: userC.password });
    if (again.error) return { status: 'INCONCLUSIVE', detail: 'could not sign in again' };
    return rpcDeniedWithControl(await userC.client.rpc('create_question', questionArgs('access-check metadata')), controls.hostASeesOwn);
  });

  // E: host B against host A's data
  await rec('E1', 'other host', "read host A's questions", async () => deniedWithControl(await hostB.client.from('questions').select('*').eq('created_by', hostA.id), controls.hostASeesOwn));
  await rec('E2', 'other host', "update host A's question", async () => {
    const r = await hostB.client.from('questions').update({ text: 'tampered' }).eq('id', questionIds[3]).select();
    const d = deniedWithControl(r, controls.hostASeesOwn);
    return d.status === 'PASS' && (await textOf(questionIds[3])) === 'tampered' ? { status: 'FAIL', detail: 'the row changed' } : d;
  });
  await rec('E3', 'other host', "delete host A's question", async () => deniedWithControl(await hostB.client.from('questions').delete().eq('id', questionIds[4]).select(), controls.hostASeesOwn));
  await rec('E4', 'other host', "read host A's session", async () => deniedWithControl(await hostB.client.from('sessions').select('*').eq('id', sessionA), controls.hostASeesOwn));
  await rec('E5', 'other host', "read host A's session questions", async () => deniedWithControl(await hostB.client.from('session_questions').select('*').eq('session_id', sessionA), controls.hostASeesOwn));
  await rec('E6', 'other host', "read host A's answers", async () => deniedWithControl(await hostB.client.from('question_answers').select('*').in('question_id', questionIds), controls.hostASeesOwn));

  // G: realtime (before any status flips)
  let g2 = null;
  await rec('G1', 'realtime', 'a member receives session events (control)', async () => {
    if (typeof WebSocket === 'undefined') return { status: 'INCONCLUSIVE', detail: 'this Node version has no WebSocket' };
    const mine = listen(p1.client, sessionA, 'member');
    const other = listen(p2.client, sessionA, 'stranger');
    try {
      const ready = await waitFor(() => mine.subscribed && other.subscribed, 8000);
      if (!ready) return { status: 'INCONCLUSIVE', detail: 'a channel did not subscribe in time' };
      const upd = await admin.from('sessions').update({ public_state: { ...buildBaseState(), probe: runId } }).eq('id', sessionA);
      if (upd.error) return { status: 'INCONCLUSIVE', detail: 'could not trigger a change' };
      await waitFor(() => mine.events > 0, 5000);
      await sleep(1500);
      controls.memberGetsEvents = mine.events > 0;
      g2 = makeRow('G2', 'realtime', 'a non-member receives no session events',
        controls.memberGetsEvents ? (other.events === 0 ? 'PASS' : 'FAIL') : 'INCONCLUSIVE',
        controls.memberGetsEvents ? `${other.events} event(s) for the stranger` : 'the member control did not receive events');
      return controls.memberGetsEvents ? { status: 'PASS', detail: `${mine.events} event(s)` } : { status: 'INCONCLUSIVE', detail: 'no event arrived for the member' };
    } finally {
      await p1.client.removeChannel(mine.channel);
      await p2.client.removeChannel(other.channel);
    }
  });
  rows.push(g2 ?? makeRow('G2', 'realtime', 'a non-member receives no session events', 'INCONCLUSIVE', 'the realtime test did not complete'));

  // F (writes): constraints and the live question lock
  const long = (n) => 'x'.repeat(n);
  await rec('F7', 'host', '201-character question text is rejected', async () => {
    const r = await hostA.client.rpc('create_question', questionArgs(long(201)));
    const m = classifyErrorCode(r, ['23514']);
    return m.outcome === 'MATCHED' ? { status: 'PASS', detail: 'check violation (23514)' } : { status: r.error ? 'INCONCLUSIVE' : 'FAIL', detail: `got code ${m.code ?? 'none (it was accepted)'}` };
  });
  await rec('F8', 'host', '81-character option is rejected', async () => {
    const r = await hostA.client.rpc('create_question', { ...questionArgs('access-check long option'), p_options: [long(81), 'B', 'C', 'D'] });
    const m = classifyErrorCode(r, ['23514']);
    return m.outcome === 'MATCHED' ? { status: 'PASS', detail: 'check violation (23514)' } : { status: r.error ? 'INCONCLUSIVE' : 'FAIL', detail: `got code ${m.code ?? 'none (it was accepted)'}` };
  });
  await rec('F9', 'host', 'a question in a waiting session can be edited', async () => {
    const r = await hostA.client.rpc('update_question', { p_id: questionIds[0], ...questionArgs('access-check edited while waiting', 0) });
    return classifyNoError(r) === 'OK' ? { status: 'PASS', detail: 'edit allowed' } : { status: 'FAIL', detail: `edit refused (${r.error?.code ?? 'error'})` };
  });
  await setStatus(sessionA, 'question_active');
  const lockedId = questionIds[1];
  const original = await textOf(lockedId);
  const untouched = async () => (await textOf(lockedId)) === original;
  await rec('F10a', 'live lock', 'update_question on a live question', async () => lockOutcome(await hostA.client.rpc('update_question', { p_id: lockedId, ...questionArgs('access-check locked edit', 1) }), { rpc: true }));
  await rec('F10b', 'live lock', 'direct update of a live question', async () => lockOutcome(await hostA.client.from('questions').update({ text: 'access-check locked direct' }).eq('id', lockedId).select(), { unchanged: await untouched() }));
  await rec('F10c', 'live lock', 'direct update of a live answer', async () => {
    const before = await admin.from('question_answers').select('correct_index').eq('question_id', lockedId).single();
    const r = await hostA.client.from('question_answers').update({ correct_index: (before.data?.correct_index ?? 0) === 0 ? 1 : 0 }).eq('question_id', lockedId).select();
    const after = await admin.from('question_answers').select('correct_index').eq('question_id', lockedId).single();
    return lockOutcome(r, { unchanged: before.data?.correct_index === after.data?.correct_index });
  });
  await rec('F10d', 'live lock', 'delete of a live question', async () => lockOutcome(await hostA.client.from('questions').delete().eq('id', lockedId).select(), { unchanged: (await textOf(lockedId)) !== null, acceptCodes: ['PJ006', '23503'] }));
  await setStatus(sessionA, 'finished');
  await rec('F11', 'live lock', 'a finished session releases the lock', async () => {
    const r = await hostA.client.rpc('update_question', { p_id: lockedId, ...questionArgs('access-check edited after finish', 1) });
    return classifyNoError(r) === 'OK' ? { status: 'PASS', detail: 'edit allowed again' } : { status: 'FAIL', detail: `edit refused (${r.error?.code ?? 'error'})` };
  });
  await rec('F12', 'live lock', 'a question used in a session cannot be deleted', async () => {
    const r = await hostA.client.from('questions').delete().eq('id', questionIds[2]).select();
    const m = classifyErrorCode(r, ['23503']);
    if (m.outcome === 'MATCHED') return { status: 'PASS', detail: 'blocked by the foreign key (23503)' };
    return r.error ? { status: 'PASS', detail: `blocked (${m.code})` } : { status: 'FAIL', detail: 'the delete went through' };
  });
  await rec('F13', 'host', 'a host cannot call create_session', async () => rpcDeniedWithControl(await hostA.client.rpc('create_session', { ...RPC_CALLS.create_session, p_host_id: hostA.id, p_question_ids: questionIds, p_code: 'ABCDEF' }), controls.hostASeesOwn));

  // H: optional anonymous sign-in burst
  if (burst.value !== null) {
    await rec('H1', 'rate limit', `${burst.value} anonymous sign-ins in a row`, async () => {
      let ok = 0;
      let firstError = null;
      for (let i = 0; i < burst.value; i += 1) {
        const client = makeClient(anonKey);
        const res = await client.auth.signInAnonymously();
        if (res.error) { firstError ??= res.error.code ?? res.error.status ?? 'error'; continue; }
        createdUsers.push(res.data.user.id);
        ok += 1;
      }
      return ok === burst.value ? { status: 'PASS', detail: `all ${ok} succeeded` } : { status: 'FAIL', detail: `${ok} of ${burst.value} succeeded; first error ${firstError}` };
    });
  }
}

async function main() {
  console.log(`Access check run ${runId} against project ${ref}`);
  let setupError = null;
  let ctx = null;
  try {
    const hostA = await makeHostLike('host-a', { role: 'host' });
    const hostB = await makeHostLike('host-b', { role: 'host' });
    const userC = await makeHostLike('plain-user');
    const p1 = await makeAnonymous();
    const p2 = await makeAnonymous();
    const questionIds = [];
    for (let n = 1; n <= 15; n += 1) {
      const r = await hostA.client.rpc('create_question', questionArgs(`access-check question ${n}`, n % 4));
      if (r.error || typeof r.data !== 'string') throw new Error(`create_question ${n} failed (${r.error?.code ?? 'no id'})`);
      questionIds.push(r.data);
    }
    const state = buildBaseState();
    const made = await admin.rpc('create_session', {
      p_host_id: hostA.id, p_code: generateCode(randomInt), p_public_state: state, p_engine_state: state, p_question_ids: questionIds,
    });
    if (made.error || typeof made.data !== 'string') throw new Error(`create_session failed (${made.error?.code ?? 'no id'})`);
    createdSessions.push(made.data);
    const joined = await admin.rpc('join_session', {
      p_user_id: p1.id,
      p_code: (await admin.from('sessions').select('code').eq('id', made.data).single()).data?.code,
      p_display_name: 'access-p1',
      p_max_audience: 100,
    });
    if (joined.error) throw new Error(`join_session failed (${joined.error.code ?? 'error'})`);
    ctx = { hostA, hostB, userC, p1, p2, sessionA: made.data, questionIds };
  } catch (e) {
    setupError = e;
  }

  if (ctx) {
    try { await runChecks(ctx); } catch (e) { setupError = e; }
  }
  const cleaned = await cleanup();

  if (setupError) console.error(`Setup or run problem: ${scrub(setupError?.message ?? setupError)}`);
  if (rows.length > 0) console.log(`\n${formatReport(rows)}`);
  const s = summarize(rows);
  const code = setupError || !cleaned ? 2 : s.exitCode;
  console.log(`\nExit code ${code}`);
  process.exit(code);
}

await main();
