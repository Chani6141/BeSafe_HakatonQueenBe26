import assert from 'node:assert/strict';
import test from 'node:test';
import { metrics, meetsTarget, enforceTargetsAt } from './metrics.js';

test('hand-counted mock sample: two hits, eight misses, ten correct negatives', () => {
  assert.deepEqual(metrics(10, 10, 2, 0), {
    tp: 2, tn: 10, fp: 0, fn: 8, precision: 1, recall: 0.2,
  });
});

test('precision and recall use different denominators', () => {
  assert.deepEqual(metrics(5, 7, 3, 1), {
    tp: 3, tn: 6, fp: 1, fn: 2, precision: 0.75, recall: 0.6,
  });
  assert.equal(metrics(5, 7, 0, 0).precision, null);
});

test('both thresholds are inclusive, without rounding', () => {
  assert.ok(meetsTarget('HARM', 68, 80));
  assert.ok(!meetsTarget('HARM', 67, 80));
  assert.ok(meetsTarget('SAFE', 10, 100));
  assert.ok(!meetsTarget('SAFE', 10, 96));
  assert.ok(!meetsTarget('SAFE', 10001, 100000));
});

test('enforcement starts at midnight in Israel on December 21', () => {
  const start = Date.parse('2026-12-20T22:00:00Z');
  assert.equal(enforceTargetsAt(start - 1), false);
  assert.equal(enforceTargetsAt(start), true);
});
