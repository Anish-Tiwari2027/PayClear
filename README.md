# PayClear

PayClear is a modular merchant payment dashboard built with React, TypeScript, Express, Prisma, PostgreSQL, Redis/BullMQ, and Razorpay Test Mode. It supports merchant accounts, tenant-scoped customers and payments, refunds, subscriptions, analytics, and webhook monitoring.

## Requirements

- Node.js 22 and npm
- Docker Desktop (recommended for PostgreSQL and Redis)
- Razorpay test credentials only when using the live Razorpay test API; local sandbox mode works without provider credentials

## Quick start with Docker

1. Copy `.env.example` to `.env` and replace both JWT secrets with random values. Keep `RAZORPAY_MODE=sandbox` for local simulation.
2. Start the services: `docker compose up -d --build`.
3. Open [http://localhost:8080](http://localhost:8080) and register a merchant.
4. The API health endpoint is [http://localhost:5000/health](http://localhost:5000/health).

Compose starts PostgreSQL (mapped to host port `5433` by default to avoid conflicts with local PostgreSQL on `5432`) and Redis, applies the initial Prisma migration, then starts the API and frontend. Local Docker credentials are development-only and must not be reused in production.

## Run services without Docker

Start PostgreSQL and Redis, then configure `.env` with their local connection details.

```powershell
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed   # optional demo merchant: founder@novapay.io / PayClear@2026
npm run dev
```

In another terminal:

```powershell
cd frontend
npm ci
npm run dev
```

The Vite development server runs on port 5173 and proxies `/api` to the backend on port 5000. `VITE_API_URL` can point to another API base URL when needed.

## Payment modes

- `RAZORPAY_MODE=sandbox` creates local sandbox orders and uses a server-side HMAC signature for a clearly labelled simulated checkout. No card data is collected or stored.
- `RAZORPAY_MODE=razorpay` requires Razorpay **test** key ID and secret. The secret remains on the backend. Configure the Razorpay webhook URL as `https://<your-host>/api/v1/webhooks/razorpay` and set the webhook signing secret in `RAZORPAY_WEBHOOK_SECRET`.

Do not use live payment credentials for this project. PayClear does not claim PCI compliance.

## API overview

All merchant API endpoints are under `/api/v1` and require a bearer access token except registration, login, refresh, and the provider webhook receiver.

| Area | Endpoints |
| --- | --- |
| Authentication | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/forgot-password`, `/auth/reset-password` |
| Merchant & RBAC | `/merchants`, `/merchants/webhook-secret/rotate`, `/merchants/members`, `/merchants/audit-logs` |
| Customers | `/customers`, `/customers/:id` |
| Payments | `/payments`, `/payments/:id`, `/:id/verify`, `/:id/fail`, `/:id/sandbox-complete` |
| Refunds | `/refunds`, `/refunds/:id` |
| Subscriptions | `/subscriptions`, `/subscriptions/plans`, `/:id/cancel` |
| Analytics | `/analytics/overview`, `/analytics/report` |
| Webhooks | `/webhooks/razorpay`, `/webhooks/events`, `/webhooks/events/:id/retry`, `/webhooks/simulate` |

Send an `Idempotency-Key` header when creating a payment to safely replay requests. Amounts in the API are integer minor units (for INR, paise). All tenant-owned records are scoped from the authenticated merchant membership.

## Checks

```powershell
cd backend; npm run lint; npm test; npm run build
cd ../frontend; npm run lint; npm run build
```

CI (`.github/workflows/ci.yml`) provisions PostgreSQL and Redis service containers, validates/migrates Prisma schema, and runs lint, tests, and builds for both backend and frontend.

## Security notes

Use HTTPS in deployed environments, rotate all secrets, restrict CORS to trusted origins, and store secrets in your deployment platform's secret manager. Refresh tokens are delivered as an HTTP-only cookie; access tokens are short-lived. Never commit `.env` files or expose provider secrets to the browser.

## Postman

Import `postman/PayClear.collection.json` into Postman. Set `baseUrl` (`http://localhost:5000/api/v1`) and run Register or Login first; set the `token` collection variable to `data.accessToken` from the response. The collection covers Health, Auth, Customers, Payments (including `Idempotency-Key`), Refunds, Subscriptions, Analytics, Webhooks, and Audit Logs.
