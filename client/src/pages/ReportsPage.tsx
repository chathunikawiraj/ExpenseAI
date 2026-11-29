import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { AppShell } from '../components/layout/AppShell';
import { EmptyState } from '../components/common/EmptyState';
import { ResourceStatus } from '../components/common/ResourceStatus';
import { useToast } from '../components/common/Toast';
import { useAuth } from '../context/AuthContext';
import { analyticsApi } from '../services/apiService';
import type { MonthlyReport } from '../types';
import { formatCurrency } from '../utils/formatCurrency';

const colors = ['#9275F5', '#F17D9A', '#647FEA', '#4BC9A2', '#B49AFF'];

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const monthDateRange = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { start, end: `${month}-${String(lastDay).padStart(2, '0')}` };
};

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const currency = user?.currency || 'LKR';
  const [selectedMonth, setSelectedMonth] = useState(currentMonth());
  const initialRange = monthDateRange(currentMonth());
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const range = monthDateRange(selectedMonth);
    setStartDate(range.start);
    setEndDate(range.end);
  }, [selectedMonth]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    analyticsApi.getMonthlyReport(selectedMonth)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((cause: unknown) => {
        if (active) {
          setReport(null);
          setLoadError(cause instanceof Error ? cause.message : 'Could not load the monthly report.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [selectedMonth, retryCount]);

  const monthLabel = useMemo(() => {
    const [year, monthNumber] = selectedMonth.split('-').map(Number);
    return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [selectedMonth]);

  const categoryData = (report?.categoryBreakdown ?? []).map((item, index) => ({
    name: item.categoryName,
    value: item.amount,
    percentage: item.percentage,
    color: colors[index % colors.length],
  }));

  const handleExportCsv = async () => {
    if (!startDate || !endDate) {
      showToast('Choose both a start date and end date.', 'error');
      return;
    }
    if (startDate > endDate) {
      showToast('Start date must be on or before the end date.', 'error');
      return;
    }

    setIsExporting(true);
    try {
      const blob = await analyticsApi.exportCsv(startDate, endDate);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `expenseai-transactions_${startDate}_to_${endDate}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      showToast('CSV report downloaded.', 'success');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not export the CSV report.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy tracking-tight">
            Monthly Financial Reports
          </h1>
          <p className="text-xs text-navy-muted mt-0.5">
            Live monthly statements, budget performance and formula-safe CSV export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-5 py-2.5 bg-white hover:bg-gray-50 text-navy text-xs font-bold rounded-full border border-gray-200 shadow-sm flex items-center gap-1.5 transition-all"
          >
            <Printer className="w-4 h-4 text-primary" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={isExporting}
            className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-full shadow-comet-glow flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'Preparing...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-4 shadow-comet flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-navy">
            Reporting month
            <input
              type="month"
              value={selectedMonth}
              onChange={(event) => event.target.value && setSelectedMonth(event.target.value)}
              className="mt-1 block px-3 py-1.5 bg-[#F8F9FE] border border-gray-200 rounded-full text-xs font-semibold text-navy focus:outline-none"
            />
          </label>
          <label className="text-xs font-bold text-navy">
            CSV start
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1 block px-3 py-1.5 bg-[#F8F9FE] border border-gray-200 rounded-full text-xs font-semibold text-navy focus:outline-none"
            />
          </label>
          <label className="text-xs font-bold text-navy">
            CSV end
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="mt-1 block px-3 py-1.5 bg-[#F8F9FE] border border-gray-200 rounded-full text-xs font-semibold text-navy focus:outline-none"
            />
          </label>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full self-start lg:self-auto">
          <ShieldCheck className="w-3.5 h-3.5" />
          Formula-safe export
        </div>
      </div>

      <ResourceStatus
        isLoading={isLoading}
        error={loadError}
        onRetry={() => setRetryCount((count) => count + 1)}
      />

      {!isLoading && !loadError && report && (
        <>
          {!report.summary.hasTransactions && (
            <EmptyState
              title={`No activity for ${monthLabel}`}
              description="No income or expense records were found for this reporting month."
            />
          )}

          <div className="bg-white rounded-4xl p-6 sm:p-8 shadow-comet flex flex-col gap-8 print:shadow-none print:p-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between border-b border-gray-100 pb-6 gap-4">
              <div>
                <span className="text-[10px] font-bold text-primary uppercase tracking-widest">
                  EXPENSEAI STATEMENT
                </span>
                <h2 className="text-2xl font-black text-navy mt-1">Monthly Financial Overview</h2>
                <p className="text-xs text-navy-muted mt-0.5">{monthLabel}</p>
              </div>
              <span className="text-xs font-bold text-navy text-right">
                {report.summary.transactionCount} transactions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="p-5 rounded-3xl bg-emerald-50 border border-emerald-100">
                <span className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                  <ArrowDownLeft className="w-4 h-4" /> Total income
                </span>
                <span className="text-2xl font-black text-emerald-900 mt-2 block">
                  {formatCurrency(report.summary.totalIncome, currency)}
                </span>
              </div>
              <div className="p-5 rounded-3xl bg-rose-50 border border-rose-100">
                <span className="text-xs font-bold text-rose-800 flex items-center gap-1">
                  <ArrowUpRight className="w-4 h-4" /> Total expenses
                </span>
                <span className="text-2xl font-black text-rose-900 mt-2 block">
                  {formatCurrency(report.summary.totalExpenses, currency)}
                </span>
              </div>
              <div className="p-5 rounded-3xl bg-purple-50 border border-purple-100">
                <span className="text-xs font-bold text-purple-900">Net balance</span>
                <span className="text-2xl font-black text-primary mt-2 block">
                  {formatCurrency(report.summary.netBalance, currency)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-gray-100 rounded-3xl p-5">
                <h3 className="text-sm font-bold text-navy mb-3">Category breakdown</h3>
                {categoryData.length ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categoryData} dataKey="value" innerRadius={55} outerRadius={90} paddingAngle={4}>
                          {categoryData.map((item) => (
                            <Cell key={item.name} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-navy-muted py-10 text-center">No expense categories recorded.</p>
                )}
              </div>

              <div className="border border-gray-100 rounded-3xl p-5">
                <h3 className="text-sm font-bold text-navy mb-3">Previous-month comparison</h3>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-navy-muted">{report.comparison.previousMonth.month} income</span>
                    <span className="font-bold text-navy">
                      {formatCurrency(report.comparison.previousMonth.totalIncome, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-navy-muted">{report.comparison.previousMonth.month} expenses</span>
                    <span className="font-bold text-navy">
                      {formatCurrency(report.comparison.previousMonth.totalExpenses, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 pt-3 border-t border-gray-100">
                    <span className="text-navy-muted">Income change</span>
                    <span className="font-bold text-navy">
                      {formatCurrency(report.comparison.incomeChange.amount, currency)}
                      {report.comparison.incomeChange.percentage !== null
                        ? ` (${report.comparison.incomeChange.percentage.toFixed(1)}%)`
                        : ' (no previous baseline)'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-navy-muted">Expense change</span>
                    <span className="font-bold text-navy">
                      {formatCurrency(report.comparison.expenseChange.amount, currency)}
                      {report.comparison.expenseChange.percentage !== null
                        ? ` (${report.comparison.expenseChange.percentage.toFixed(1)}%)`
                        : ' (no previous baseline)'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-navy mb-3">Budget vs. actual</h3>
              {report.budgetPerformance.length ? (
                <div className="border border-gray-100 rounded-3xl overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-xs">
                    <thead className="bg-[#F8F9FE] text-[11px] font-bold text-navy-muted uppercase">
                      <tr>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Budget</th>
                        <th className="py-3 px-4">Actual</th>
                        <th className="py-3 px-4">Remaining</th>
                        <th className="py-3 px-4 text-right">Used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {report.budgetPerformance.map((budget) => (
                        <tr key={budget.budgetId}>
                          <td className="py-3 px-4 font-bold text-navy">
                            {budget.categoryName || 'Overall monthly limit'}
                          </td>
                          <td className="py-3 px-4 text-navy-muted">
                            {formatCurrency(budget.budgetAmount, currency)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-navy">
                            {formatCurrency(budget.actualSpending, currency)}
                          </td>
                          <td className="py-3 px-4 text-navy">
                            {formatCurrency(budget.remainingAmount, currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-navy">
                            {budget.percentageUsed.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-navy-muted rounded-2xl bg-gray-50 px-4 py-3">
                  No budgets are configured for this month.
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold text-navy mb-3">Savings goals progress</h3>
              {report.savingsProgress.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {report.savingsProgress.map((goal) => (
                    <div key={goal.goalId} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 text-xs">
                      <span className="font-bold text-navy">{goal.name}</span>
                      <p className="text-navy-muted mt-1">
                        {formatCurrency(goal.savedAmount, currency)} of {formatCurrency(goal.targetAmount, currency)}
                      </p>
                      <div className="mt-3 h-2 rounded-full bg-gray-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(100, goal.percentage)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-navy-muted mt-1">
                        {goal.percentage.toFixed(1)}% · {formatCurrency(goal.contributedThisMonth, currency)} this month
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-navy-muted rounded-2xl bg-gray-50 px-4 py-3">
                  No savings goals are active for this month.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
};
