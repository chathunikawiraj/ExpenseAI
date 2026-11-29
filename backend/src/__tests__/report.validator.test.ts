import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reportMonthParamSchema } from '../validators/report.validator.js';

test('report month accepts valid calendar months', () => {
  assert.deepEqual(
    reportMonthParamSchema.parse({ month: '2028-02' }),
    { month: '2028-02' },
  );
});

test('report month rejects malformed and impossible months', () => {
  for (const month of ['2026-2', '2026-00', '2026-13', '20-11', 'not-a-month']) {
    assert.equal(
      reportMonthParamSchema.safeParse({ month }).success,
      false,
      `Expected ${month} to be rejected`,
    );
  }
});
