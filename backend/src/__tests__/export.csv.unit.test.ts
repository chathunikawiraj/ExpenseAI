import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serializeTransactionsCsv } from '../services/export.service.js';
import { exportQuerySchema } from '../validators/export.validator.js';

test('CSV serializer quotes commas, quotes, and embedded newlines', () => {
  const csv = serializeTransactionsCsv([{
    date: '2026-11-01',
    type: 'Expense',
    category: 'Meals, "and" more',
    amount: '12.30',
    description: 'First line\r\nSecond line',
  }]);

  assert.equal(
    csv,
    'date,type,category,amount,description\r\n2026-11-01,Expense,"Meals, ""and"" more",12.30,"First line\r\nSecond line"',
  );
});

test('CSV serializer protects formula-leading text without changing numeric amounts', () => {
  const csv = serializeTransactionsCsv([
    {
      date: '2026-11-01',
      type: 'Income',
      category: '=HYPERLINK("https://example.test")',
      amount: '-12.50',
      description: ' +SUM(A1:A2)',
    },
    {
      date: '2026-11-02',
      type: 'Expense',
      category: '@SUM(1,1)',
      amount: '1.00',
      description: '-not a numeric field',
    },
  ]);

  assert.equal(
    csv,
    'date,type,category,amount,description\r\n2026-11-01,Income,"\'=HYPERLINK(""https://example.test"")",-12.50,\' +SUM(A1:A2)\r\n2026-11-02,Expense,"\'@SUM(1,1)",1.00,\'-not a numeric field',
  );
});

test('export query requires valid inclusive dates and rejects reversed ranges or extra fields', () => {
  assert.equal(
    exportQuerySchema.safeParse({ from: '2026-11-01', to: '2026-11-30' }).success,
    true,
  );
  assert.equal(
    exportQuerySchema.safeParse({ from: '0099-01-01', to: '0099-12-31' }).success,
    true,
  );
  for (const input of [
    {},
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-11-02', to: '2026-11-01' },
    { from: '2026-11-01', to: '2026-11-30', userId: 'untrusted' },
  ]) {
    assert.equal(exportQuerySchema.safeParse(input).success, false);
  }
});
