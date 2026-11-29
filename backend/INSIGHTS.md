# Financial insights

The authenticated insights API is available at `/api/v1/insights` and `/api/insights`.

- `GET /insights` returns the authenticated user's saved insights.
- `POST /insights/generate` accepts an optional JSON body such as `{"period":"2026-11"}`. The period must be a valid `YYYY-MM` calendar month. Without it, the current UTC month is used.
- The response includes the insight source (`AI` or `RULE`) and the informational disclaimer. A cached insight returns HTTP 200; a newly generated insight returns HTTP 201. Requests with no transactions for the period return HTTP 422 unless a previous valid insight is available. Concurrent generation returns HTTP 409.

## AI privacy and configuration

OpenAI generation is disabled unless `INSIGHT_AI_ENABLED=true` and `OPENAI_API_KEY` is configured. `OPENAI_MODEL` selects the model and `INSIGHT_AI_TIMEOUT_MS` controls the bounded request timeout (1-60 seconds). If AI is disabled or fails, the service creates a deterministic rule-based insight instead.

The OpenAI adapter sends only the reporting month, currency, decimal amounts and percentages, plus opaque category and budget keys. It does not send user identifiers, names, email addresses, category names, transaction records, descriptions, receipt data, or vendor text. AI responses are restricted to structured codes; the backend validates them and renders all financial figures from its own calculations. The backend never relies on the model to calculate amounts or percentages.

## Scheduled generation and deployment

The server checks for the previous completed UTC month on startup and every 15 minutes. It processes at most 10 eligible users per cycle and only considers users with income or expense records in that period. A database lease keyed by user and period prevents duplicate work across server instances; saved period insights are reused. The scheduler is asynchronous and does not block API request handling.

Apply the additive migration `prisma/migrations/20261128010000_insight_ai_generation` through the normal reviewed deployment migration process before deploying code that uses insight source/details and generation leases. Do not run `prisma migrate reset` or `prisma db push`. Prisma Client must be regenerated from the updated schema as part of deployment.

## Testing

`npm run test:unit` includes isolated tests for period boundaries, Decimal comparison logic, AI payload privacy, strict response parsing, provider failure, and timeout fallback. `npm run test:integration` includes authenticated generation, cached-period retrieval, and user-isolation assertions in `src/__tests__/planning_account.test.ts`; it requires the project's guarded test database and was not run as part of this implementation.
