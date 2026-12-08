import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Command } from 'commander';
import {
  DEFAULT_CREATE_ASSIGNEE,
  HUMAN_ASSIGNEE,
  registerWorkItems,
  resolveCreateAssignee,
} from '../work-items.js';

// Default owner (Clay 2026-12-07): with no owner flag `cc wi create` sends
// no assigned_to and Command Center defaults it to claude (command-center
// #36), keeping agent discoveries eligible for the weekly agent inbox.
// --human assigns clay. An explicit --assigned-to still wins.

test('resolveCreateAssignee: no flags leaves the owner to the server default (claude)', () => {
  assert.equal(DEFAULT_CREATE_ASSIGNEE, 'claude');
  assert.equal(resolveCreateAssignee({}), undefined);
  assert.equal(resolveCreateAssignee({ assignedTo: '  ' }), undefined);
});

test('resolveCreateAssignee: --human assigns clay', () => {
  assert.equal(HUMAN_ASSIGNEE, 'clay');
  assert.equal(resolveCreateAssignee({ human: true }), 'clay');
  assert.equal(resolveCreateAssignee({ human: true, assignedTo: 'Clay' }), 'clay');
});

test('resolveCreateAssignee: an explicit --assigned-to wins', () => {
  assert.equal(resolveCreateAssignee({ assignedTo: 'charlie' }), 'charlie');
  assert.equal(resolveCreateAssignee({ assignedTo: 'night-build' }), 'night-build');
});

test('resolveCreateAssignee: --human with a different --assigned-to is refused', () => {
  assert.throws(() => resolveCreateAssignee({ human: true, assignedTo: 'kamal' }), /cannot be combined/);
});

type Call = { method: string; path: string; body: Record<string, unknown> | null };

class ExitSignal extends Error {
  constructor(public code: number) { super(`process.exit(${code})`); }
}

async function runCreate(t: { mock: { method: (...args: any[]) => any } }, args: string[]): Promise<{ calls: Call[]; exitCode: number | null }> {
  process.env.COMMAND_CENTER_API_KEY = 'fixture-not-a-real-credential';
  process.env.COMMAND_CENTER_URL = 'https://cc-fixture.invalid';
  const calls: Call[] = [];
  const fetchMock = t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://cc-fixture.invalid', 'no call may leave the fixture');
    calls.push({ method: init?.method ?? 'GET', path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : null });
    const json = { created: [{ id: '00000000-0000-0000-0000-000000000001', title: 'x' }], skipped: [], errors: [] };
    return new Response(JSON.stringify(json), { status: 201, headers: { 'Content-Type': 'application/json' } });
  });
  const logMock = t.mock.method(console, 'log', () => {});
  const errMock = t.mock.method(console, 'error', () => {});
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
  return { calls, exitCode };
}

const BASE = ['-t', 'Test item', '-p', 'gt-ops', '--next-step', 'Do the thing'];

test('cc wi create with no owner flags sends no assigned_to (the server defaults it to claude)', async (t) => {
  const { calls } = await runCreate(t, BASE);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal('assigned_to' in (calls[0].body ?? {}), false);
});

test('cc wi create --human sends assigned_to clay', async (t) => {
  const { calls } = await runCreate(t, [...BASE, '--human']);
  assert.equal(calls[0].body?.assigned_to, 'clay');
});

test('cc wi create --assigned-to kamal sends kamal', async (t) => {
  const { calls } = await runCreate(t, [...BASE, '--assigned-to', 'kamal']);
  assert.equal(calls[0].body?.assigned_to, 'kamal');
});

test('cc wi create --human --assigned-to kamal makes no request', async (t) => {
  const { calls, exitCode } = await runCreate(t, [...BASE, '--human', '--assigned-to', 'kamal']);
  assert.equal(calls.length, 0);
  assert.notEqual(exitCode, 0);
});
