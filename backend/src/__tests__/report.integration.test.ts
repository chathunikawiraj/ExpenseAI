import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Server } from 'node:http';
import { assertSafeTestDatabase } from '../test-utils/testDatabaseGuard.js';
import app from '../app.js';
import prisma from '../config/database.js';
import { signAccessToken } from '../utils/jwt.js';

assertSafeTestDatabase();

test('monthly report calculates scoped financial data, budgets, savings, and comparison', async () => {
  await prisma.$connect();

  const suffix = `${process.pid}.${Date.now()}`;
  const email = `report.${suffix}@example.test`;
  const otherEmail = `report.other.${suffix}@example.test`;
  let userId: string | undefined;
  let otherUserId: string | undefined;
  let server: Server | undefined;

  try {
    const user = await prisma.user.create({
      data: {
        name: 'Report Test User',
        email,
        passwordHash: 'not-used-by-this-test',
        isVerified: true,
      },
    });
    userId = user.id;
    const otherUser = await prisma.user.create({
      data: {
        name: 'Other Report Test User',
        email: otherEmail,
        passwordHash: 'not-used-by-this-test',
        isVerified: true,
      },
    });
    otherUserId = otherUser.id;
    const [category, otherCategory] = await Promise.all([
      prisma.category.create({
        data: { name: `Report category ${suffix}`, userId: user.id },
      }),
      prisma.category.create({
        data: { name: `Other report category ${suffix}`, userId: otherUser.id },
      }),
    ]);

    await prisma.income.createMany({
      data: [
        { userId: user.id, source: 'Start', amount: '200.10', date: new Date('2026-11-01T00:00:00.000Z') },
        { userId: user.id, source: 'End', amount: '300.20', date: new Date('2026-11-30T00:00:00.000Z') },
        { userId: user.id, source: 'Previous', amount: '100.00', date: new Date('2026-10-31T00:00:00.000Z') },
        { userId: user.id, source: 'Zero-baseline comparison', amount: '7.00', date: new Date('2026-07-15T00:00:00.000Z') },
        { userId: user.id, source: 'Next month', amount: '900.00', date: new Date('2026-12-01T00:00:00.000Z') },
        { userId: otherUser.id, source: 'Private', amount: '9999.00', date: new Date('2026-11-10T00:00:00.000Z') },
      ],
    });
    await prisma.expense.createMany({
      data: [
        { userId: user.id, categoryId: category.id, title: 'Groceries one', amount: '20.10', date: new Date('2026-11-01T00:00:00.000Z') },
        { userId: user.id, categoryId: category.id, title: 'Groceries two', amount: '30.20', date: new Date('2026-11-30T00:00:00.000Z') },
        { userId: user.id, categoryId: otherCategory.id, title: 'Other user category', amount: '9.40', date: new Date('2026-11-15T00:00:00.000Z') },
        { userId: user.id, categoryId: category.id, title: 'Previous month', amount: '10.00', date: new Date('2026-10-31T00:00:00.000Z') },
        { userId: otherUser.id, categoryId: otherCategory.id, title: 'Private', amount: '999.00', date: new Date('2026-11-10T00:00:00.000Z') },
      ],
    });
    await prisma.budget.createMany({
      data: [
        { userId: user.id, categoryId: category.id, month: new Date('2026-11-01T00:00:00.000Z'), amount: '100.00' },
        { userId: user.id, categoryId: null, month: new Date('2026-11-01T00:00:00.000Z'), amount: '200.00' },
        { userId: otherUser.id, categoryId: otherCategory.id, month: new Date('2026-11-01T00:00:00.000Z'), amount: '1.00' },
      ],
    });

    const goal = await prisma.savingsGoal.create({
      data: {
        userId: user.id,
        name: `Report goal ${suffix}`,
        targetAmount: '200.00',
        createdAt: new Date('2026-10-01T00:00:00.000Z'),
      },
    });
    const otherGoal = await prisma.savingsGoal.create({
      data: {
        userId: otherUser.id,
        name: `Other report goal ${suffix}`,
        targetAmount: '100.00',
        createdAt: new Date('2026-10-01T00:00:00.000Z'),
      },
    });
    await prisma.savingsContribution.createMany({
      data: [
        { goalId: goal.id, amount: '50.00', date: new Date('2026-10-31T00:00:00.000Z') },
        { goalId: goal.id, amount: '25.00', date: new Date('2026-11-30T00:00:00.000Z') },
        { goalId: goal.id, amount: '100.00', date: new Date('2026-12-01T00:00:00.000Z') },
        { goalId: otherGoal.id, amount: '99.00', date: new Date('2026-11-15T00:00:00.000Z') },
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
    const baseUrl = `http://127.0.0.1:${address.port}/api/v1/reports`;
    const headers = { Authorization: `Bearer ${token}` };

    const response = await fetch(`${baseUrl}/2026-11`, { headers });
    assert.equal(response.status, 200);
    const report = await response.json() as {
      month: string;
      summary: {
        totalIncome: number;
        totalExpenses: number;
        netBalance: number;
        incomeCount: number;
        expenseCount: number;
        hasTransactions: boolean;
      };
      categoryBreakdown: Array<{ categoryId: string; amount: number }>;
      budgetPerformance: Array<{
        budgetId: string;
        categoryId: string | null;
        categoryName: string | null;
        budgetAmount: number;
        actualSpending: number;
        remainingAmount: number;
        percentageUsed: number;
      }>;
      savingsProgress: Array<{
        goalId: string;
        savedAmount: number;
        contributedThisMonth: number;
      }>;
      comparison: {
        previousMonth: {
          month: string;
          totalIncome: number;
          totalExpenses: number;
          hasTransactions: boolean;
        };
        incomeChange: { amount: number; percentage: number | null };
        expenseChange: { amount: number; percentage: number | null };
      };
    };

    assert.equal(report.month, '2026-11');
    assert.deepEqual(report.summary, {
      totalIncome: 500.3,
      totalExpenses: 59.7,
      netBalance: 440.6,
      incomeCount: 2,
      expenseCount: 3,
      transactionCount: 5,
      hasTransactions: true,
    });
    assert.equal(report.categoryBreakdown.length, 2);
    assert.equal(
      report.categoryBreakdown.find((item) => item.categoryId === category.id)?.amount,
      50.3,
    );
    assert.equal(report.budgetPerformance.length, 2);
    const categoryBudget = report.budgetPerformance.find((item) => item.categoryId === category.id);
    assert.deepEqual(categoryBudget, {
      budgetId: categoryBudget?.budgetId,
      categoryId: category.id,
      categoryName: category.name,
      budgetAmount: 100,
      actualSpending: 50.3,
      remainingAmount: 49.7,
      percentageUsed: 50.3,
    });
    const overallBudget = report.budgetPerformance.find((item) => item.categoryId === null);
    assert.equal(overallBudget?.actualSpending, 59.7);
    assert.equal(overallBudget?.remainingAmount, 140.3);
    assert.deepEqual(report.savingsProgress, [{
      goalId: goal.id,
      name: goal.name,
      targetAmount: 200,
      savedAmount: 75,
      remainingAmount: 125,
      percentage: 37.5,
      isCompleted: false,
      contributedThisMonth: 25,
    }]);
    assert.deepEqual(report.comparison.previousMonth, {
      month: '2026-10',
      totalIncome: 100,
      totalExpenses: 10,
      netBalance: 90,
      incomeCount: 1,
      expenseCount: 1,
      hasTransactions: true,
    });
    assert.deepEqual(report.comparison.incomeChange, { amount: 400.3, percentage: 400.3 });
    assert.deepEqual(report.comparison.expenseChange, { amount: 49.7, percentage: 497 });

    const emptyResponse = await fetch(`${baseUrl}/2026-09`, { headers });
    assert.equal(emptyResponse.status, 200);
    const emptyReport = await emptyResponse.json() as {
      summary: { totalIncome: number; totalExpenses: number; hasTransactions: boolean };
      comparison: {
        previousMonth: { hasTransactions: boolean };
        incomeChange: { percentage: number | null };
      };
    };
    assert.equal(emptyReport.summary.totalIncome, 0);
    assert.equal(emptyReport.summary.totalExpenses, 0);
    assert.equal(emptyReport.summary.hasTransactions, false);
    assert.equal(emptyReport.comparison.previousMonth.hasTransactions, false);
    assert.equal(emptyReport.comparison.incomeChange.percentage, null);

    const zeroBaselineResponse = await fetch(`${baseUrl}/2026-07`, { headers });
    assert.equal(zeroBaselineResponse.status, 200);
    const zeroBaselineReport = await zeroBaselineResponse.json() as {
      summary: { totalIncome: number };
      comparison: {
        previousMonth: { hasTransactions: boolean };
        incomeChange: { amount: number; percentage: number | null };
      };
    };
    assert.equal(zeroBaselineReport.summary.totalIncome, 7);
    assert.equal(zeroBaselineReport.comparison.previousMonth.hasTransactions, false);
    assert.deepEqual(zeroBaselineReport.comparison.incomeChange, {
      amount: 7,
      percentage: null,
    });

    for (const month of ['2026-13', '2026-2', 'invalid']) {
      const invalidResponse = await fetch(`${baseUrl}/${month}`, { headers });
      assert.equal(invalidResponse.status, 400);
    }
    const unauthenticated = await fetch(`${baseUrl}/2026-11`);
    assert.equal(unauthenticated.status, 401);
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => error ? reject(error) : resolve());
      });
    }
    if (userId) {
      await prisma.expense.deleteMany({ where: { userId } });
      await prisma.budget.deleteMany({ where: { userId } });
      await prisma.savingsGoal.deleteMany({ where: { userId } });
      await prisma.income.deleteMany({ where: { userId } });
      await prisma.category.deleteMany({ where: { userId } });
    }
    if (otherUserId) {
      await prisma.expense.deleteMany({ where: { userId: otherUserId } });
      await prisma.budget.deleteMany({ where: { userId: otherUserId } });
      await prisma.savingsGoal.deleteMany({ where: { userId: otherUserId } });
      await prisma.income.deleteMany({ where: { userId: otherUserId } });
      await prisma.category.deleteMany({ where: { userId: otherUserId } });
    }
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await prisma.$disconnect();
  }
});
