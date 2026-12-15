// Pure helpers for scripts/access-check.mjs.
// No network, no environment access, no clock and no randomness of their own.

export const STATUSES = Object.freeze(['PASS', 'FAIL', 'INCONCLUSIVE']);

// Error codes that mean "the call itself was malformed or the function is not
// visible", not "access was denied". A check that sees one of these cannot prove anything.
const SHAPE_ERROR_CODES = new Set(['PGRST100', 'PGRST102', 'PGRST202', 'PGRST204', '42883', '22P02']);

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function scrub(text) {
  return String(text ?? '')
    .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[redacted]');
}

export function projectRefFromUrl(url) {
  try {
    const host = new URL(String(url)).hostname.toLowerCase();
    const first = host.split('.')[0];
    return first ? first : null;
  } catch {
    return null;
  }
}

export function parseBurst(args) {
  const arg = (Array.isArray(args) ? args : []).find((a) => typeof a === 'string' && a.startsWith('--anon-burst='));
  if (arg === undefined) return { ok: true, value: null };
  const raw = arg.slice('--anon-burst='.length);
  if (!/^\d{1,3}$/.test(raw)) return { ok: false, value: null };
  const n = Number(raw);
  if (n < 1 || n > 100) return { ok: false, value: null };
  return { ok: true, value: n };
}

export function generateCode(randomInt) {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    const n = randomInt(CODE_ALPHABET.length);
    if (!Number.isInteger(n) || n < 0 || n >= CODE_ALPHABET.length) throw new Error('randomInt out of range');
    out += CODE_ALPHABET[n];
  }
  return out;
}

export function buildBaseState() {
  return {
    status: 'waiting',
    position: 0,
    contestantId: null,
    questionEndsAt: null,
    selectedAnswer: null,
    lockedAnswer: null,
    correctIndex: null,
    lastResult: null,
    lifelines: {
      fiftyFifty: { used: false, usedAtPosition: null, removed: null },
      phone: { used: false, usedAtPosition: null, hint: null, hintIsCorrect: null },
      audience: { used: false, usedAtPosition: null, percentages: null, notEnoughVotes: false },
    },
    winnings: null,
    finishReason: null,
  };
}

// Selects and writes. DENIED = an error, or no rows came back.
export function classifyDenied(result) {
  if (result === null || typeof result !== 'object') return 'UNCLEAR';
  if (result.error) return 'DENIED';
  if (result.count === 0) return 'DENIED';
  const data = result.data;
  if (data === null || data === undefined) return 'DENIED';
  if (Array.isArray(data) && data.length === 0) return 'DENIED';
  return 'LEAKED';
}

// Function calls. DENIED = an error that is about access, LEAKED = it ran,
// UNCLEAR = the call itself was malformed so nothing was proved.
export function classifyRpcDenied(result) {
  if (result === null || typeof result !== 'object') return 'UNCLEAR';
  if (!result.error) return 'LEAKED';
  return SHAPE_ERROR_CODES.has(result.error.code) ? 'UNCLEAR' : 'DENIED';
}

export function classifyAllowed(result, expectedMin = 1) {
  if (result === null || typeof result !== 'object' || result.error) return 'BROKEN';
  const d = result.data;
  if (Array.isArray(d)) return d.length >= expectedMin ? 'ALLOWED' : 'BROKEN';
  return d === null || d === undefined ? 'BROKEN' : 'ALLOWED';
}

export function classifyNoError(result) {
  return result !== null && typeof result === 'object' && !result.error ? 'OK' : 'ERROR';
}

export function classifyErrorCode(result, expectedCodes) {
  const code = result?.error?.code ?? null;
  return { outcome: code !== null && expectedCodes.includes(code) ? 'MATCHED' : 'MISMATCH', code };
}

// Never include row contents, only how many came back.
export function leakDetail(result) {
  const d = result?.data;
  return Array.isArray(d) ? `${d.length} row(s) came back` : 'a value came back';
}

export function deniedWithControl(result, controlOk) {
  const c = classifyDenied(result);
  if (c === 'LEAKED') return { status: 'FAIL', detail: leakDetail(result) };
  if (c === 'UNCLEAR') return { status: 'INCONCLUSIVE', detail: 'no usable result' };
  if (!controlOk) return { status: 'INCONCLUSIVE', detail: 'denied, but the matching positive control did not pass' };
  return { status: 'PASS', detail: result.error ? `error ${result.error.code ?? 'unknown'}` : 'no rows' };
}

export function rpcDeniedWithControl(result, controlOk = true) {
  const c = classifyRpcDenied(result);
  if (c === 'LEAKED') return { status: 'FAIL', detail: 'the function ran' };
  if (c === 'UNCLEAR') return { status: 'INCONCLUSIVE', detail: `call shape problem (${result?.error?.code ?? 'no result'})` };
  if (!controlOk) return { status: 'INCONCLUSIVE', detail: 'denied, but the matching positive control did not pass' };
  return { status: 'PASS', detail: `error ${result.error.code ?? 'unknown'}` };
}

// Live-question lock outcomes. options.unchanged = whether a service-role re-read shows the row untouched.
export function lockOutcome(result, options = {}) {
  const { unchanged = false, rpc = false, acceptCodes = ['PJ006'] } = options;
  if (result === null || typeof result !== 'object') return { status: 'INCONCLUSIVE', detail: 'no usable result' };
  const code = result.error?.code ?? null;
  if (code !== null && acceptCodes.includes(code)) return { status: 'PASS', detail: `blocked (${code})` };
  if (result.error) return { status: 'INCONCLUSIVE', detail: `blocked, but with code ${code ?? 'unknown'}` };
  if (rpc) return { status: 'FAIL', detail: 'the change was applied' };
  if (Array.isArray(result.data) && result.data.length > 0) return { status: 'FAIL', detail: 'the change was applied' };
  return unchanged
    ? { status: 'PASS', detail: 'no rows changed (blocked by RLS, trigger not reached)' }
    : { status: 'FAIL', detail: 'the row changed' };
}

export function makeRow(id, group, title, status, detail) {
  if (!STATUSES.includes(status)) throw new Error(`invalid status: ${String(status)}`);
  if (typeof id !== 'string' || id === '') throw new Error('row id required');
  return { id, group: String(group), title: String(title), status, detail: String(detail ?? '') };
}

export function summarize(rows) {
  let pass = 0;
  let fail = 0;
  let inconclusive = 0;
  for (const r of rows) {
    if (r.status === 'PASS') pass += 1;
    else if (r.status === 'FAIL') fail += 1;
    else inconclusive += 1;
  }
  const exitCode = fail > 0 ? 1 : inconclusive > 0 ? 3 : 0;
  return { pass, fail, inconclusive, exitCode };
}

function clip(text, max) {
  const flat = scrub(text).replace(/[\r\n]+/g, ' ');
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export function formatReport(rows) {
  const header = ['ID', 'GROUP', 'STATUS', 'TITLE', 'DETAIL'];
  const body = rows.map((r) => [clip(r.id, 12), clip(r.group, 18), r.status, clip(r.title, 70), clip(r.detail, 80)]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const line = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  const s = summarize(rows);
  return [
    line(header),
    line(widths.map((w) => '-'.repeat(w))),
    ...body.map(line),
    '',
    `${s.pass} passed, ${s.fail} failed, ${s.inconclusive} inconclusive`,
  ].join('\n');
}
