# Phase 9 administration API

## First administrator setup

The bootstrap command creates an administrator only when the supplied email does not already exist. It refuses to promote or modify an existing account, preventing an interactive registration flow from becoming an privilege-escalation mechanism.

Set these values in the protected backend environment, then run:

```bash
npm run bootstrap:admin
```

Required environment variables:

- `ADMIN_BOOTSTRAP_NAME`
- `ADMIN_BOOTSTRAP_EMAIL`
- `ADMIN_BOOTSTRAP_PASSWORD`

Use a generated password and keep it outside source control. The bootstrap command prints no secrets.

## Protected endpoints

All endpoints require a valid access token and the `ADMIN` role.

- `GET /api/v1/admin/stats`
- `GET /api/v1/admin/users`
- `GET /api/v1/admin/users/:id`
- `PATCH /api/v1/admin/users/:id/status`
- `DELETE /api/v1/admin/users/:id`
- `GET /api/v1/admin/categories`
- `POST /api/v1/admin/categories`
- `PUT /api/v1/admin/categories/:id`
- `DELETE /api/v1/admin/categories/:id`

The `/api/admin` mount is also available for compatibility. It has the same protected behavior.

## Data and privacy

Admin user responses contain only ID, name, email, role, status and registration date. Dashboard statistics are aggregates only. Admin routes do not include, query or expose transaction, receipt, budget, savings, report or individual insight data.

Suspension revokes every active refresh token. Reactivation changes account status only and does not restore revoked sessions. Access tokens are revalidated against the current database status on every authenticated request.

Administrators cannot delete themselves or the last active administrator. Account deletion reuses the receipt storage cleanup queue and is otherwise handled with database cascading and a serializable transaction.

Default categories support archive/deactivation. Deletion is physical only when no expense or budget references the category; otherwise the category is deactivated and historical records remain valid. The `20261209150000_seed_default_expense_categories` migration installs the standard expense categories for all users.

## Audit events

The additive `AdminAuditLog` table records:

- `USER_SUSPEND`
- `USER_REACTIVATE`
- `USER_DELETE`
- `CATEGORY_CREATE`
- `CATEGORY_UPDATE`
- `CATEGORY_DEACTIVATE`

Audit metadata is intentionally limited to safe names, statuses and reference counts. Passwords, tokens, receipt URLs, financial amounts and transaction descriptions are not recorded.

## Migration

Review and apply the additive migration:

`prisma/migrations/20261129000000_phase9_admin_audit_category_archive/migration.sql`

It adds category deactivation and the audit table. Regenerate Prisma Client after applying schema changes. Do not use `prisma migrate reset` or `prisma db push`.
