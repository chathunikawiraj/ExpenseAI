import prisma from '../config/database';
import { generateInsight } from './insights.service';
import { getPeriodBounds } from './insight-metrics';

export const INSIGHT_SCHEDULER_BATCH_SIZE = 10;

let scheduledPeriod: string | undefined;
let lastUserId: string | undefined;
let cycleRunning = false;

export const previousCompletedPeriod = (now = new Date()): string => {
  const currentPeriod =
    `${String(now.getUTCFullYear()).padStart(4, '0')}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return getPeriodBounds(currentPeriod).previousPeriod;
};

export const runMonthlyInsightGenerationCycle = async (
  now = new Date(),
): Promise<number> => {
  if (cycleRunning) return 0;
  cycleRunning = true;
  try {
    const period = previousCompletedPeriod(now);
    if (period !== scheduledPeriod) {
      scheduledPeriod = period;
      lastUserId = undefined;
    }

    const { start, end } = getPeriodBounds(period);
    const users = await prisma.user.findMany({
      where: {
        ...(lastUserId ? { id: { gt: lastUserId } } : {}),
        OR: [
          { incomes: { some: { date: { gte: start, lt: end } } } },
          { expenses: { some: { date: { gte: start, lt: end } } } },
        ],
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: INSIGHT_SCHEDULER_BATCH_SIZE,
    });

    if (!users.length) {
      lastUserId = undefined;
      return 0;
    }
    lastUserId = users[users.length - 1].id;

    for (const user of users) {
      try {
        await generateInsight(user.id, period);
      } catch {
        console.error('[ExpenseAI insights] Scheduled insight generation failed.');
      }
    }
    return users.length;
  } finally {
    cycleRunning = false;
  }
};
