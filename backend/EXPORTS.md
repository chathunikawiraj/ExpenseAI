# Transaction CSV export

The authenticated endpoint `GET /api/v1/export/csv` (also available at
`GET /api/export/csv`) downloads income and expense transactions for the
inclusive `from` and `to` dates:

```http
GET /api/v1/export/csv?from=2026-11-01&to=2026-11-30
Authorization: Bearer <access-token>
```

The CSV columns are `date,type,category,amount,description`. Income source is
used as the income category; expense category names are used for expenses.
Dates use UTC date-only values. Empty exports contain the header row.

All fields are escaped according to CSV quoting rules. Text fields beginning
with spreadsheet formula characters (`=`, `+`, `-`, or `@`) are prefixed with
an apostrophe before CSV escaping. Numeric amounts are formatted to two
decimal places and are not formula-escaped.
