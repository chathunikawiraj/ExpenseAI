export type Role = 'USER' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';

export type PaymentMethod =
  | 'CASH'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'BANK_TRANSFER'
  | 'OTHER';

export type RecurringFrequency = 'NONE' | 'WEEKLY' | 'MONTHLY';

export type InsightSource = 'AI' | 'RULE';
export type OcrStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  currency: string;
  monthlyIncome: number;
  avatarUrl: string | null;
  isVerified: boolean;
  status: UserStatus;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  isDefault: boolean;
  userId?: string | null;
  color?: string;
  icon?: string;
}

export interface Income {
  id: string;
  userId: string;
  source: string;
  amount: number;
  date: string;
  description?: string;
  recurring?: RecurringFrequency;
  createdAt: string;
  updatedAt?: string;
}

export interface Expense {
  id: string;
  userId: string;
  categoryId: string;
  category?: Category;
  title: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod | null;
  description?: string;
  recurring?: RecurringFrequency;
  receiptId?: string;
  receipt?: Receipt;
  createdAt: string;
  updatedAt?: string;
}

export interface UnifiedTransaction {
  id: string;
  type: 'income' | 'expense';
  title: string;
  amount: number;
  date: string;
  description?: string;
  createdAt: string;
  updatedAt?: string;
  categoryId?: string;
  category?: Category;
  paymentMethod?: PaymentMethod | null;
}

export interface Receipt {
  id: string;
  receiptId?: string;
  expenseId: string | null;
  fileUrl: string;
  ocrVendor: string | null;
  ocrDate: string | null;
  ocrAmount: number | null;
  ocrStatus: OcrStatus;
  uploadedAt: string;
}

export interface Budget {
  id: string;
  userId: string;
  categoryId: string | null;
  category: Category | null;
  month: string; // YYYY-MM
  amount: number;
  spent: number;
  remaining: number;
  percentage: number;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  remainingAmount: number;
  percentage: number;
  isCompleted: boolean;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsContribution {
  id: string;
  goalId: string;
  amount: number;
  date: string;
  note: string | null;
  createdAt: string;
}

export interface SavingsContributionHistory {
  data: SavingsContribution[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface InsightItem {
  id: string;
  userId: string;
  period: string;
  text: string;
  source: InsightSource;
  details?: {
    observations: string[];
    positiveTrends: string[];
    increasedCategories: string[];
    budgetObservations: string[];
    suggestions: string[];
  };
  createdAt: string;
  disclaimer?: string;
}

export interface MonthlyReportComparisonValue {
  amount: number;
  percentage: number | null;
}

export interface MonthlyReport {
  month: string;
  summary: {
    totalIncome: number;
    totalExpenses: number;
    netBalance: number;
    incomeCount: number;
    expenseCount: number;
    transactionCount: number;
    hasTransactions: boolean;
  };
  categoryBreakdown: Array<{
    categoryId: string;
    categoryName: string;
    amount: number;
    percentage: number;
  }>;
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
    name: string;
    targetAmount: number;
    savedAmount: number;
    remainingAmount: number;
    percentage: number;
    isCompleted: boolean;
    contributedThisMonth: number;
  }>;
  comparison: {
    previousMonth: {
      month: string;
      totalIncome: number;
      totalExpenses: number;
      netBalance: number;
      incomeCount: number;
      expenseCount: number;
      hasTransactions: boolean;
    };
    incomeChange: MonthlyReportComparisonValue;
    expenseChange: MonthlyReportComparisonValue;
    netBalanceChange: MonthlyReportComparisonValue;
  };
}

export interface DashboardMetrics {
  currentBalance: number;
  totalIncome: number;
  totalExpenses: number;
  budgetUsagePercentage: number;
  totalBudget: number;
  currency: string;
}

export interface DashboardSummary {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  transactionCount: number;
  incomeCount: number;
  expenseCount: number;
  dateRange: {
    startDate: string | null;
    endDate: string | null;
  };
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  amount: number;
  percentage: number;
}

export interface CategoryBreakdown {
  totalExpenses: number;
  categories: CategoryBreakdownItem[];
}

export interface AnalyticsTrends {
  monthly: Array<{ month: string; income: number; expense: number }>;
  daily: Array<{ date: string; expense: number }>;
}

export interface AdminStats {
  totalUsers: number;
  newRegistrations: number;
  activeUsers: number;
  reportingPeriod: { from: string; to: string };
  activityPeriodDays: number;
  totalReceiptUploads: number;
  ocrSuccessRate: number;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface AdminUserList {
  data: AdminUser[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AdminCategory {
  id: string;
  name: string;
  isDefault: true;
  deactivatedAt: string | null;
  createdAt: string;
  color?: string;
  icon?: string;
}
