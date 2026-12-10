# ExpenseAI – Smart Personal Finance Management Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.21-lightgrey.svg)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22-darkblue.svg)](https://www.prisma.io/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC.svg)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

ExpenseAI is a production-quality, privacy-first personal finance platform built as a clean TypeScript monorepo. It couples intelligent receipt OCR (Tesseract.js), automated monthly budget threshold monitoring (50%, 80%, 100%), and zero-PII spending insights (OpenAI + algorithmic rule-based fallback) with a pastel visual design matching the **Comet Wallet** dashboard aesthetic.

---

## 🎨 Visual Design System (Comet Wallet Reference)

- **Canvas & Ambient Lighting**: Soft `#F3F5FD` background framed by blurred pastel ambient circular gradients (`#FFD4E5` pink, `#DDD9FB` lavender, `#C9E4FF` light blue).
- **Primary Color Palette**: Glowing vibrant purple `#6C5CE7` (`shadow-comet-glow`), deep navy text `#1E1B4B`, and muted captions `#8A8FA8`.
- **Card Styling & Geometry**: `rounded-3xl` (24px–32px) cards with ambient soft drop-shadows (`box-shadow: 0 8px 30px rgba(30, 27, 75, 0.04)`), pill-shaped action buttons (`rounded-full`), and pill search inputs.
- **Layout Architecture**:
  - Slim icon-only left sidebar with active purple button and hover tooltips (collapses into a bottom tab bar on mobile screens).
  - Top navigation bar featuring search, unread notification counter badge, and user profile chip.
  - Dual-column content grid with a dedicated right summary panel (Balance header, Today's transactions list with "New" pill badges, Loan Calculator budget slider, and avatar chips).

---

## 🛠️ Monorepo Architecture & Tech Stack

```mermaid
graph TD
    subgraph Client ["/client (React + Vite + TypeScript)"]
        UI[Tailwind CSS & Comet Palette]
        Routing[React Router v6 + Protected / Admin Routes]
        Query[TanStack Query v5 + AuthContext]
        Viz[Recharts: Area, Bar, Donut, Line]
    end

    subgraph Server ["/server (Node.js + Express + TypeScript)"]
        REST[REST API /api/v1 + Swagger Docs]
        Auth[JWT 15m + Refresh Token 7d httpOnly Cookie]
        Security[Helmet, CORS, Rate Limiters, Bcrypt 10+]
    end

    subgraph Services ["Pluggable Service Interfaces"]
        OCR[OcrService: Tesseract.js Heuristic Parser]
        AI[InsightService: OpenAI + Zero-PII Rule Fallback]
        Storage[StorageService: Cloudinary + Local Disk]
    end

    subgraph Data ["Data Persistence Layer"]
        Prisma[Prisma ORM 5.22]
        DB[(PostgreSQL / Docker / Neon)]
    end

    UI --> REST
    REST --> Security
    Security --> Auth
    REST --> Services
    REST --> Prisma
    Prisma --> DB
```

### Component Directory Layout
```text
ExpenseAI/
├── client/                     # Frontend Application (React + Vite + Tailwind)
│   ├── src/
│   │   ├── components/         # Shared AppShell, Sidebar, Topbar, Modals, Badges
│   │   ├── context/            # AuthContext & Session management
│   │   ├── pages/              # Dashboard, Transactions, Receipts, Budgets, Analytics, Reports, Insights, Settings, Admin
│   │   ├── services/           # Axios/Fetch API client with JWT 401 refresh interception
│   │   └── types/              # Comprehensive TypeScript interfaces
│   └── tailwind.config.js      # Custom Comet design tokens
├── backend/                    # Canonical backend REST API (Node.js + Express + Prisma)
├── server/                     # Deprecated legacy backend retained only for reference/rollback
│   ├── prisma/                 # Prisma PostgreSQL schema and seed definitions
│   ├── src/
│   │   ├── controllers/        # Auth, Incomes, Expenses, Budgets, Receipts, Insights, Admin
│   │   ├── middleware/         # JWT verification, RBAC (FR-34), rate-limit, error handler
│   │   ├── routes/             # Versioned REST routing (/api/v1)
│   │   ├── services/           # Pluggable OcrService, InsightService, StorageService
│   │   └── __tests__/          # Automated unit & integration tests (100% pass)
├── docker-compose.yml          # PostgreSQL 16 container definition
└── package.json                # Monorepo workspaces orchestration
```

---

## 🚀 Quickstart & Setup Guide

### 1. Prerequisites
- **Node.js**: v18.0.0 or later (v24 LTS recommended)
- **Docker**: (Optional, for running local PostgreSQL container)

### 2. Installation
Clone the repository and install dependencies for the canonical `client` and `backend` workspaces:
```bash
npm install
```

### 3. Database Initialization (PostgreSQL)
To run local PostgreSQL using Docker Compose:
```bash
docker compose up -d postgres
```
Copy `backend/.env.example` to `backend/.env` and set the required placeholder values. Copy `client/.env.example` to `client/.env` if a frontend API URL override is needed.

The canonical Prisma schema and migration history are in `backend/prisma/`. Migration generation and deployment are controlled from the backend package; do not treat `server/prisma/` as the canonical schema.

### 4. Running the Development Servers
Run the canonical backend and frontend concurrently from the monorepo root:
```bash
npm run dev
```
Or start them individually:
```bash
# Terminal 1: Canonical backend (runs on http://localhost:5000)
npm run dev:backend

# Terminal 2: Frontend Web App (runs on http://localhost:5173)
npm run dev:client
```

### Canonical build and test commands
```bash
npm run build:backend
npm run build:client
npm run build
npm run test:backend
npm run test:backend:unit
npm run lint:client
```

Database-backed integration tests require the guarded disposable test database described in [backend/TESTING.md](./backend/TESTING.md). Do not run migration or integration commands against a production database.

The `server/` directory is a deprecated legacy implementation retained for reference and rollback. Root scripts, package workspaces and canonical hosting instructions use `backend/` instead.

---

## 🔐 Demo User Credentials

The application is pre-seeded with two active accounts:

| Role | Email | Password | Permissions & Scope |
| :--- | :--- | :--- | :--- |
| **Demo User** | `demo@expenseai.local` | `Demo123!` | Full personal finance tracking, receipt scanning, budgets, reports, AI insights. |
| **Admin Operator** | `admin@expenseai.local` | `Admin123!` | System stats, user management (FR-36), default categories manager (FR-37). *Enforces FR-38 strict privacy: zero access to personal transactions.* |

*(A convenient **Quick Autofill** pill button is available on the Login screen for instant 1-click credential filling).*

---

## 📖 API Documentation & Swagger

Interactive Swagger/OpenAPI documentation is not currently mounted by the canonical backend. Canonical endpoint documentation is maintained in the markdown files below.

The database-backed backend's receipt upload, OCR, confirmation, and management API is documented in [backend/RECEIPTS.md](./backend/RECEIPTS.md).
The privacy, configuration, migration, and scheduled-generation details for financial insights are documented in [backend/INSIGHTS.md](./backend/INSIGHTS.md).
The RBAC, administrator API, bootstrap, audit and privacy requirements are documented in [backend/ADMIN.md](./backend/ADMIN.md).

### Summary of REST Endpoints (`/api/v1`)
- **Authentication**: `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `PUT /auth/profile`, `PUT/DELETE /auth/profile/avatar`, `DELETE /auth/account`.
- **Transactions**: `GET /transactions` (globally sorted and paginated income/expense records), `GET/POST /incomes`, `PUT/DELETE /incomes/:id`, `GET/POST /expenses`, `PUT/DELETE /expenses/:id`, `GET/POST /categories`.
- **Dashboard Summary**: `GET /analytics/summary` (optional `month=YYYY-MM`, `startDate=YYYY-MM-DD`, or `endDate=YYYY-MM-DD` filters).
- **Dashboard Analytics**: `GET /analytics/category-breakdown` and `GET /analytics/trends?months=6` provide database-backed category allocations and monthly/daily chart data.
- **Budgets & Goals**: `GET/POST /budgets`, `DELETE /budgets/:id`, `GET/POST /goals`, `PUT/PATCH /goals/:id`, `POST /goals/:id/contributions`, and `DELETE /goals/:id`.
- **Notifications & Insights**: `GET/PATCH/DELETE /notifications`, `PATCH /notifications/read-all`, `GET /insights`, and `POST /insights/generate`.
- **Receipts**: The database-backed upload, OCR, confirmation, secure-view, replacement, and deletion endpoints are listed in [backend/RECEIPTS.md](./backend/RECEIPTS.md).
- **Account Security**: `PUT /auth/password` changes the password after current-password verification; `DELETE /auth/account` requires `{ "confirmation": "DELETE" }`.
- **Budgets & Goals**: `GET/POST /budgets`, `DELETE /budgets/:id`, `GET/POST/PUT/DELETE /goals`.
- **Receipts & OCR**: `POST /receipts/scan`, `POST /receipts/confirm`, `GET/PUT/DELETE /receipts/:id`, and secure image viewing; see [backend/RECEIPTS.md](./backend/RECEIPTS.md).
- **Analytics & Export**: `GET /analytics/summary`, `GET /analytics/trends`, `GET /reports/:month`, `GET /export/csv` (Formula-injection protected).
- **AI Insights**: `GET /insights`, `POST /insights/generate` (Aggregated figures only, zero PII).
- **Admin**: `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `DELETE /admin/users/:id`, `GET/POST/DELETE /admin/categories`.

---

## ⚙️ Environment Variables Reference

Copy `.env.example` to `.env` in the root or individual packages:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Port for the Express backend server |
| `NODE_ENV` | `development` | Runtime environment (`development` / `production`) |
| `DATABASE_URL` | `postgresql://postgres:postgrespassword@localhost:5432/expenseai?schema=public` | PostgreSQL connection string |
| `JWT_SECRET` | *(32+ char secret)* | Secret key for 15-minute access tokens |
| `JWT_REFRESH_SECRET` | *(32+ char secret)* | Secret key for 7-day httpOnly refresh cookies |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS frontend origin for the canonical backend |
| `OPENAI_API_KEY` | *(Optional)* | OpenAI API key for AI insights (falls back to rule engine if absent) |
| `CLOUDINARY_CLOUD_NAME` | *(Local development optional)* | Cloudinary cloud name (local development uses backend `uploads/` when unset) |
| `CLOUDINARY_API_KEY` | *(Local development optional)* | Cloudinary API key; all three Cloudinary values are required in production |
| `CLOUDINARY_API_SECRET` | *(Local development optional)* | Cloudinary API secret; never expose it to the frontend |
| `VITE_API_BASE_URL` | `http://localhost:5000/api/v1` | Backend API base URL consumed by Vite frontend |

### Phase 7 receipt service (`backend/`)

For the database-backed receipt API, configure `backend/.env` from [backend/.env.example](./backend/.env.example). Cloudinary is optional for local development, where validated images are stored under `backend/uploads/`; production requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Tesseract.js runs on the backend and fetches its English model from jsDelivr on first use, so allow backend outbound network access. No OpenAI key is used for OCR.

After reviewing and backing up the target database, apply pending backend migrations and generate the Prisma client from the backend directory:

```bash
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npm run build
```

`migrate deploy` applies every pending migration in `backend/prisma/migrations`; review the pending migration set before running it. Never use `prisma migrate reset` or `prisma db push` for this setup.

---

## 🧪 Testing & Quality Assurance

Run the automated test suite:
```bash
npm test
```

### Verified Test Suites:
- ✅ **Budget & Threshold Engine (`budget.test.ts`)**: Verifies spent, remaining buffer, percentage, and 50%, 80%, 100% threshold notification generation.
- ✅ **Formula Injection Neutralization (`csv.test.ts`)**: Verifies neutralization of spreadsheet execution characters (`=`, `+`, `-`, `@`) according to SRS FR-29.
- ✅ **Receipt OCR Parser (`ocr.test.ts`)**: Verifies heuristic parsing of vendor name, transaction date, total amount, and keyword category mapping according to SRS FR-19.
- ✅ **Auth & Role-Based Access Control (`auth_and_rbac.test.ts`)**:
  - Validates authentication token issuance and generic error handling.
  - Verifies that regular users receive `403 Forbidden` on admin endpoints (FR-34).
  - Verifies that the admin statistics endpoint strictly exposes aggregate KPIs and NEVER leaks personal transactions or receipt files (FR-38).

---

## 🚢 Production Deployment

Production deployment is not complete.

- **Frontend (Vercel)**:
  - Framework Preset: `Vite`
  - Root Directory: `client`
  - Build Command: `npm run build`
  - Output Directory: `dist`
  - Set `VITE_API_BASE_URL` to your production backend URL.
- **Backend (Railway or Render)**:
  - Root Directory: `backend`
  - Build Command: `npm run build` (generates Prisma Client before compiling TypeScript).
  - Start Command: `npm start`
  - Provision environment variables (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, and any enabled external integrations).
  - For verification and password-reset emails, configure `RESEND_API_KEY` and `EMAIL_FROM` using a verified Resend sender. Resend sends over HTTPS; its test sender can only deliver to the Resend account owner, so verify a domain to email other users. Resend takes priority when both it and SMTP are configured; complete SMTP settings remain available as a fallback.
  - For a personal, no-domain setup, you can send through Gmail using Google Apps Script over HTTPS. Copy `backend/scripts/google-apps-script-mailer.gs` into a Google Apps Script project, set the `EXPENSEAI_MAILER_SECRET` script property, deploy it as a web app that executes as your account and allows access to anyone, then configure `GOOGLE_APPS_SCRIPT_URL` and `GOOGLE_APPS_SCRIPT_SECRET` on the backend. Use a long random secret, keep it private, and expect Google's daily sending quotas. When configured, this provider takes precedence over Resend and SMTP.
  - Profile pictures are stored in Cloudinary. The backend migration adds nullable avatar fields to users and must be applied before using the profile-picture endpoints.
- **Database (Neon PostgreSQL)**:
  - Provision a serverless PostgreSQL instance on Neon.tech and paste the connection string into `DATABASE_URL`. Run `npm run prisma:generate && npm run prisma:migrate`.

When the Vercel frontend and Railway backend use different domains, the production refresh-token cookie uses `SameSite=None; Secure` for credentialed cross-site requests. Development continues to use `SameSite=Lax`. Configure `FRONTEND_URL` to the exact Vercel origin.

---

## 📄 License
This project is open-source and distributed under the MIT License.
