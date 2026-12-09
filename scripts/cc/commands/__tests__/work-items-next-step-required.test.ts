import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Command } from 'commander';
import { apiErrorMessage, registerWorkItems, requireNextStep } from '../work-items.js';

// Command Center refuses a gt-ops create with no next step (CC 602a02a1).
// The CLI checks first so an agent sees which flag to add, and a 400 from the
// server prints its own message and exits 1, never a silent ok.

test('requireNextStep: gt-ops needs --next-step or metadata.next_step', () => {
  assert.throws(() => requireNextStep('gt-ops', undefined), /--next-step/);
  assert.throws(() => requireNextStep('gt-ops', undefined, { next_step: '  ' }), /--next-step/);
  assert.doesNotThrow(() => requireNextStep('gt-ops', 'Call Anna'));
  assert.doesNotThrow(() => requireNextStep('gt-ops', undefined, { next_step: 'Call Anna' }));
});

test('requireNextStep: other projects and no project are left to the server', () => {
  assert.doesNotThrow(() => requireNextStep('mainline-apps', undefined));
  assert.doesNotThrow(() => requireNextStep(undefined, undefined));
});

test('apiErrorMessage pulls the error field out of a JSON body', () => {
  assert.equal(apiErrorMessage('{"error":"gt-ops work items need an owner and a next step"}'), 'gt-ops work items need an owner and a next step');
  assert.equal(apiErrorMessage('Bad Gateway'), 'Bad Gateway');
  assert.equal(apiErrorMessage('{"message":"x"}'), '{"message":"x"}');
});

class ExitSignal extends Error {
  constructor(public code: number) { super(`process.exit(${code})`); }
}

async function runCreate(
  t: { mock: { method: (...args: any[]) => any } },
  args: string[],
  reply: { status: number; json: unknown },
): Promise<{ calls: number; exitCode: number | null; errors: string[] }> {
  process.env.COMMAND_CENTER_API_KEY = 'fixture-not-a-real-credential';
  process.env.COMMAND_CENTER_URL = 'https://cc-fixture.invalid';
  let calls = 0;
  const errors: string[] = [];
  const fetchMock = t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    assert.equal(new URL(String(input)).origin, 'https://cc-fixture.invalid', 'no call may leave the fixture');
    calls += 1;
    return new Response(JSON.stringify(reply.json), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
  });
  const logMock = t.mock.method(console, 'log', (...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  const errMock = t.mock.method(console, 'error', (...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  const exitMock = t.mock.method(process, 'exit', (code?: number) => { throw new ExitSignal(code ?? 0); });
  const program = new Command();
  program.name('cc').option('--url <url>').exitOverride();
  registerWorkItems(program);
  let exitCode: number | null = null;
  try {
    await program.parseAsync(['node', 'cc', 'wi', 'create', ...args]);
  } catch (err) {
    if (err instanceof ExitSignal) exitCode = err.code;
    else throw err;
  } finally {
    fetchMock.mock.restore();
    logMock.mock.restore();
    errMock.mock.restore();
    exitMock.mock.restore();
  }
  return { calls, exitCode, errors };
}

const CREATED = { status: 201, json: { created: [{ id: '00000000-0000-0000-0000-000000000001', title: 'x' }], skipped: [], errors: [] } };

test('cc wi create -p gt-ops with no --next-step makes no request and exits 1', async (t) => {
  const { calls, exitCode, errors } = await runCreate(t, ['-t', 'x', '-p', 'gt-ops'], CREATED);
  assert.equal(calls, 0);
  assert.equal(exitCode, 1);
  assert.match(errors.join('\n'), /--next-step/);
});

test('cc wi create -p gt-ops with next_step in --metadata goes through', async (t) => {
  const { calls, exitCode } = await runCreate(t, ['-t', 'x', '-p', 'gt-ops', '--metadata', '{"next_step":"Call Anna"}'], CREATED);
  assert.equal(calls, 1);
  assert.equal(exitCode, null);
});

test('a 400 from Command Center prints its message and exits 1', async (t) => {
  const { exitCode, errors } = await runCreate(t, ['-t', 'x', '-p', 'gt-ops', '--next-step', 'Call Anna'], {
    status: 400,
    json: { error: 'gt-ops work items need an owner and a next step; missing next_step.' },
  });
  assert.equal(exitCode, 1);
  const out = errors.join('\n');
  assert.match(out, /missing next_step/);
  assert.doesNotMatch(out, /\{"error"/);
});
