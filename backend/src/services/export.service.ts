import type { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import type { ExportQuery } from '../validators/export.validator.js';

interface CsvTransaction {
  date: string;
  type: 'Income' | 'Expense';
  category: string;
  amount: string;
  description: string;
}

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

const protectSpreadsheetText = (value: string): string =>
  /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;

const escapeCsvField = (value: string): string =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export const serializeTransactionsCsv = (transactions: readonly CsvTransaction[]): string => {
  const header = 'date,type,category,amount,description';
  const rows = transactions.map((transaction) => [
    transaction.date,
    transaction.type,
    protectSpreadsheetText(transaction.category),
    transaction.amount,
    protectSpreadsheetText(transaction.description),
  ].map(escapeCsvField).join(','));

  return [header, ...rows].join('\r\n');
};

interface ExportRow {
  date: string;
  type: CsvTransaction['type'];
  category: string;
  amount: Prisma.Decimal;
  description: string | null;
}

export const getTransactionsCsv = async (
  userId: string,
  query: ExportQuery,
): Promise<string> => {
  const date = { gte: query.from, lte: query.to };
  const [incomes, expenses] = await Promise.all([
    prisma.income.findMany({
      where: { userId, date },
      select: {
        date: true,
        source: true,
        amount: true,
        description: true,
      },
    }),
    prisma.expense.findMany({
      where: { userId, date },
      select: {
        date: true,
        amount: true,
        description: true,
        category: { select: { name: true } },
      },
    }),
  ]);

  const rows: ExportRow[] = [
    ...incomes.map((income) => ({
      date: formatDate(income.date),
      type: 'Income' as const,
      category: income.source,
      amount: income.amount,
      description: income.description,
    })),
    ...expenses.map((expense) => ({
      date: formatDate(expense.date),
      type: 'Expense' as const,
      category: expense.category.name,
      amount: expense.amount,
      description: expense.description,
    })),
  ];

  rows.sort((left, right) =>
    left.date.localeCompare(right.date) ||
    left.type.localeCompare(right.type) ||
    left.category.localeCompare(right.category)
  );

  return serializeTransactionsCsv(rows.map((row) => ({
    date: row.date,
    type: row.type,
    category: row.category,
    amount: row.amount.toFixed(2),
    description: row.description ?? '',
  })));
};
