# Monthly financial reports

The authenticated endpoint `GET /api/v1/reports/:month` (also available at
`GET /api/reports/:month`) returns the current user's report for a `YYYY-MM`
calendar month. For example:

```http
GET /api/v1/reports/2026-11
Authorization: Bearer <access-token>
```

The `summary` contains income, expenses, net balance and transaction counts.
`categoryBreakdown` lists expenses by category. `budgetPerformance` includes
budgets created for that month, including overall budgets, and their actual
spending. `savingsProgress` shows each goal's contribution-based progress
through the end of the selected month, along with contributions made during
that month. Dates are evaluated in UTC as date-only calendar values.

`comparison.previousMonth` contains the preceding month's totals and record
counts. Change percentages are `null` when the previous month's amount is zero;
the record counts and `hasTransactions` distinguish an empty previous month
from a month with records.

When there are no income or expense records, the report still returns a
successful response with zero totals and empty category breakdowns. Budgets and
savings goals are returned only when applicable to the selected month.
