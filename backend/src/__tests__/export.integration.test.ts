import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Server } from 'node:http';
import { assertSafeTestDatabase } from '../test-utils/testDatabaseGuard.js';
import app from '../app.js';
import prisma from '../config/database.js';
import { signAccessToken } from '../utils/jwt.js';

assertSafeTestDatabase();

test('CSV export includes only the authenticated user records in the inclusive date range', async () => {
  await prisma.$connect();

  const suffix = `${process.pid}.${Date.now()}`;
  const email = `export.${suffix}@example.test`;
  const otherEmail = `export.other.${suffix}@example.test`;
  let userId: string | undefined;
  let otherUserId: string | undefined;
  let server: Server | undefined;

  try {
    const user = await prisma.user.create({
      data: {
        name: 'Export Test User',
        email,
        passwordHash: 'not-used-by-this-test',
        isVerified: true,
      },
    });
    userId = user.id;
    const otherUser = await prisma.user.create({
      data: {
        name: 'Other Export Test User',
        email: otherEmail,
        passwordHash: 'not-used-by-this-test',
        isVerified: true,
      },
    });
    otherUserId = otherUser.id;
    const [category, otherCategory] = await Promise.all([
      prisma.category.create({
        data: { name: 'Meals, "and" more', userId: user.id },
      }),
      prisma.category.create({
        data: { name: 'Private category', userId: otherUser.id },
      }),
    ]);

    await prisma.income.createMany({
      data: [
        {
          userId: user.id,
          source: 'Salary',
          amount: '100.25',
          date: new Date('2026-11-01T00:00:00.000Z'),
          description: 'Start date income',
        },
        {
          userId: user.id,
          source: '=HYPERLINK("https://example.test")',
          amount: '25.00',
          date: new Date('2026-11-30T00:00:00.000Z'),
          description: 'End date income',
        },
        {
          userId: user.id,
          source: 'Outside range',
          amount: '999.00',
          date: new Date('2026-12-01T00:00:00.000Z'),
        },
        {
          userId: otherUser.id,
          source: 'Other user income',
          amount: '5000.00',
          date: new Date('2026-11-10T00:00:00.000Z'),
        },
      ],
    });
    await prisma.expense.createMany({
      data: [
        {
          userId: user.id,
          categoryId: category.id,
          title: 'Start date expense',
          amount: '12.30',
          date: new Date('2026-11-01T00:00:00.000Z'),
          description: 'Quoted, description',
        },
        {
          userId: user.id,
          categoryId: category.id,
          title: 'End date expense',
          amount: '7.00',
          date: new Date('2026-11-30T00:00:00.000Z'),
          description: 'End date expense',
        },
        {
          userId: user.id,
          categoryId: category.id,
          title: 'Before range',
          amount: '888.00',
          date: new Date('2026-10-31T00:00:00.000Z'),
        },
        {
          userId: otherUser.id,
          categoryId: otherCategory.id,
          title: 'Other user expense',
          amount: '6000.00',
          date: new Date('2026-11-10T00:00:00.000Z'),
        },
      ],
    });

    const token = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const apiServer = app.listen(0);
    server = apiServer;
    await new Promise<void>((resolve) => apiServer.once('listening', resolve));
    const address = apiServer.address();
    assert.ok(address && typeof address !== 'string');
    const baseUrl = `http://127.0.0.1:${address.port}/api/v1/export/csv`;
    const headers = { Authorization: `Bearer ${token}` };

    const response = await fetch(`${baseUrl}?from=2026-11-01&to=2026-11-30`, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal(
      response.headers.get('content-disposition'),
      'attachment; filename="expenseai-transactions_2026-11-01_to_2026-11-30.csv"',
    );
    const csv = await response.text();
    const rows = csv.split('\r\n');
    assert.equal(rows[0], 'date,type,category,amount,description');
    assert.equal(rows.length, 5);
    assert.equal(rows[1], '2026-11-01,Expense,"Meals, ""and"" more",12.30,"Quoted, description"');
    assert.equal(rows[2], '2026-11-01,Income,Salary,100.25,Start date income');
    assert.equal(rows[3], '2026-11-30,Expense,"Meals, ""and"" more",7.00,End date expense');
    assert.equal(rows[4], '2026-11-30,Income,"\'=HYPERLINK(""https://example.test"")",25.00,End date income');
    assert.equal(csv.includes('Other user'), false);
    assert.equal(csv.includes('Outside range'), false);
    assert.equal(csv.includes('Before range'), false);

    for (const query of [
      '',
      '?from=2026-02-30&to=2026-03-01',
      '?from=2026-11-02&to=2026-11-01',
    ]) {
      const invalid = await fetch(`${baseUrl}${query}`, { headers });
      assert.equal(invalid.status, 400);
    }
    const unauthenticated = await fetch(`${baseUrl}?from=2026-11-01&to=2026-11-30`);
    assert.equal(unauthenticated.status, 401);

    const emptyResponse = await fetch(
      `${baseUrl}?from=2026-12-10&to=2026-12-20`,
      { headers },
    );
    assert.equal(emptyResponse.status, 200);
    assert.equal(await emptyResponse.text(), 'date,type,category,amount,description');
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => error ? reject(error) : resolve());
      });
    }
    if (userId) {
      await prisma.expense.deleteMany({ where: { userId } });
      await prisma.income.deleteMany({ where: { userId } });
      await prisma.category.deleteMany({ where: { userId } });
    }
    if (otherUserId) {
      await prisma.expense.deleteMany({ where: { userId: otherUserId } });
      await prisma.income.deleteMany({ where: { userId: otherUserId } });
      await prisma.category.deleteMany({ where: { userId: otherUserId } });
    }
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await prisma.$disconnect();
  }
});
