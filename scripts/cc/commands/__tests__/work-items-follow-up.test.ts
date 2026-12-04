import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkByOf,
  filterCheckDue,
  nextStepOf,
  parseCheckByFlag,
  parseNextStepFlag,
  resolveCheckDueDate,
  type WorkItem,
} from '../work-items.js';

// Owner, next step, check-by (Clay 2026-12-04): `cc wi create/update
// --next-step --check-by` and `cc wi list --check-due`.

function item(id: string, metadata: Record<string, unknown> | null): WorkItem {
  return { id, title: id, status: 'triaged', metadata, created_at: 'x', updated_at: 'x' } as WorkItem;
}

test('parseNextStepFlag: trims, refuses blank and over 200 chars', () => {
  assert.equal(parseNextStepFlag(undefined), undefined);
  assert.equal(parseNextStepFlag('  Email Anna  '), 'Email Anna');
  assert.throws(() => parseNextStepFlag('   '), /cannot be blank/);
  assert.equal(parseNextStepFlag('x'.repeat(200))?.length, 200);
  assert.throws(() => parseNextStepFlag('x'.repeat(201)), /200 characters or fewer/);
});

test('parseCheckByFlag: real YYYY-MM-DD only', () => {
  assert.equal(parseCheckByFlag(undefined), undefined);
  assert.equal(parseCheckByFlag('2026-12-11'), '2026-12-11');
  assert.throws(() => parseCheckByFlag('2026-02-30'), /real date/);
  assert.throws(() => parseCheckByFlag('12/11/2026'), /real date/);
  assert.throws(() => parseCheckByFlag(''), /real date/);
});

test('resolveCheckDueDate: bare flag = today; a date = that date', () => {
  assert.equal(resolveCheckDueDate(true, '2026-12-04'), '2026-12-04');
  assert.equal(resolveCheckDueDate('2026-12-05', '2026-12-04'), '2026-12-05');
  assert.throws(() => resolveCheckDueDate('soon', '2026-12-04'), /YYYY-MM-DD/);
});

test('checkByOf / nextStepOf read metadata, "-" / "" when absent', () => {
  assert.equal(checkByOf(item('a', { check_by: '2026-12-11' })), '2026-12-11');
  assert.equal(checkByOf(item('b', { check_by: 'soon' })), '-');
  assert.equal(checkByOf(item('c', null)), '-');
  assert.equal(nextStepOf(item('d', { next_step: 'Call' })), 'Call');
  assert.equal(nextStepOf(item('e', {})), '');
});

test('filterCheckDue: on or before the date, oldest first, no-date items dropped', () => {
  const items = [
    item('late', { check_by: '2026-12-06' }),
    item('today', { check_by: '2026-12-05' }),
    item('old', { check_by: '2026-12-01' }),
    item('none', {}),
  ];
  assert.deepEqual(filterCheckDue(items, '2026-12-05').map((i) => i.id), ['old', 'today']);
});
