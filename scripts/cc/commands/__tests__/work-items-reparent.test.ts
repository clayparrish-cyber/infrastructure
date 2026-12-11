import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReparentBody,
  hasWorkerUpdateFields,
  parseOutcomeFlag,
  parseParentFlag,
} from '../work-items.js';

// `cc wi update --parent` and `--outcome` (2026-12-11, Clay): move an item
// under another container without touching its status; close with an outcome.

test('parseParentFlag: absent, "none", an id, and empty', () => {
  assert.equal(parseParentFlag(undefined), undefined);
  assert.equal(parseParentFlag('none'), null);
  assert.equal(parseParentFlag(' NONE '), null);
  assert.equal(parseParentFlag('6245a0ab'), '6245a0ab');
  assert.throws(() => parseParentFlag('  '), /needs a work item id/);
});

test('parseOutcomeFlag: only the four outcomes, and only with done or rejected', () => {
  assert.equal(parseOutcomeFlag(undefined, undefined), undefined);
  assert.equal(parseOutcomeFlag('Duplicate', 'rejected'), 'duplicate');
  assert.equal(parseOutcomeFlag('shipped', 'done'), 'shipped');
  assert.throws(() => parseOutcomeFlag('merged', 'rejected'), /must be one of/);
  assert.throws(() => parseOutcomeFlag('duplicate', undefined), /goes with --status done or --status rejected/);
  assert.throws(() => parseOutcomeFlag('duplicate', 'triaged'), /goes with/);
});

test('hasWorkerUpdateFields: id and actor alone are not an update', () => {
  assert.equal(hasWorkerUpdateFields({ id: 'x', actor: 'clay' }), false);
  assert.equal(hasWorkerUpdateFields({ id: 'x' }), false);
  assert.equal(hasWorkerUpdateFields({ id: 'x', status: 'done' }), true);
  assert.equal(hasWorkerUpdateFields({ id: 'x', notes: 'n' }), true);
});

test('buildReparentBody: the reparent operation, never a status', () => {
  assert.deepEqual(buildReparentBody('a', 'b', 'clay'), { id: 'a', operation: 'reparent', parent_id: 'b', actor: 'clay' });
  assert.deepEqual(buildReparentBody('a', null), { id: 'a', operation: 'reparent', parent_id: null });
  assert.equal('status' in buildReparentBody('a', 'b'), false);
});
