# PayClear Implementation Plan

This plan reflects the current source tree and the running local app. It keeps the existing API and page functionality, isolates tests from user data, and replaces the dashboard visual system across the product.

## Current baseline

- Docker Compose runs the frontend, API, PostgreSQL, and Redis. The local health endpoint previously reported PostgreSQL, Redis, and BullMQ connected.
- Current source has separate pages for overview, analytics, payments and payment details, customers and customer details, refunds, subscriptions, webhooks, login, registration, password recovery, and settings/team roles.
- Frontend and backend lint/build checks passed during this review.
- An API integration suite covers auth, roles, tenant isolation, payment/idempotency, webhooks, refunds, subscriptions, and analytics, alongside four focused unit tests. The integration suite has not been run safely yet.
- The visible dashboard needs a visual overhaul: the current chart labels show minor-unit values, and the recent-payment table overflows horizontally at the observed viewport.

## Phase 0 — Protect development data and establish a safe test baseline

1. Give Jest a dedicated `payclear_test` database URL and fail fast if it is missing or points at the application database.
2. Replace the integration suite's global `deleteMany` cleanup with test-owned fixtures and targeted cleanup. Never clear the active merchant database from a test hook.
3. Make an unavailable test database fail or report an explicit skipped suite; do not let tests silently return as passing.
4. Align auth assertions with the current contract: access token in the response, refresh token in the HTTP-only cookie.
5. Create and migrate the disposable test database, then run unit and integration tests there.

**Exit check:** test runs leave the active PayClear account and records intact; the integration suite reports its real pass/fail status.

## Phase 1 — Define the complete UI redesign

Use a new visual direction throughout PayClear:

- Deep ink/navy navigation with a warm, light content canvas and a restrained mint/teal action color.
- Clearer typography and spacing, larger revenue figures, quieter borders, fewer generic cards, and stronger table hierarchy.
- A dashboard shell with a compact brand rail, clear workspace/account context, page title/actions, and responsive mobile navigation.
- Consistent status colors, form controls, buttons, modal/drawer behavior, loading states, error states, and empty states.
- Accessible contrast, keyboard focus, and layouts that work at desktop, tablet, and phone widths.

Deliver the tokens and shared component set first: app shell, page header, KPI, chart container, filter bar, table, status badge, form field, modal/drawer, toast, and skeleton/empty/error states.

**Exit check:** all pages share the new system and no page falls back to the old indigo/white styling.

## Phase 2 — Rebuild the main dashboard and analytics experience

1. Redesign Overview around the merchant's key decisions: net and gross revenue, payment success, refunds, customer growth, and active subscriptions.
2. Fix currency presentation so chart axes and tooltips display major units with currency formatting, while the API continues to store integer minor units.
3. Add readable revenue and volume trends, status distribution, recent activity, and useful date-range selection.
4. Redesign Analytics with revenue, success/failure, refunds, and customer growth views based on API data.

**Exit check:** charts are legible at all supported widths and match API totals for known test fixtures.

## Phase 3 — Redesign the day-to-day operations pages

- Payments: search, status/method/date filters, server pagination, readable table, and a useful payment detail page with timeline and refunds.
- Customers: searchable/paginated directory, customer detail, editable profile, and payment history.
- Refunds: clear refundable balance, amount/reason form, provider confirmation state, and history.
- Subscriptions: plan creation, customer/plan selection, next billing/status, and cancellation confirmation.
- Webhooks: delivery status, attempts, timestamps, payload detail, and retry feedback.
- Settings: business profile, team/RBAC management, webhook configuration/secret handling, and audit history.
- Auth: redesigned login/register/recovery screens, accessible validation, and clear success/error feedback.

**Exit check:** each visible action maps to an implemented API call, with role-based controls and useful loading/error feedback.

## Phase 4 — Verify the full application behavior

1. Run the integration suite against the isolated test database and fix failures.
2. Exercise register/login/refresh/logout, RBAC, and cross-merchant isolation.
3. Exercise sandbox payment create/success/failure/cancel, duplicate and concurrent idempotency keys, and signature checks.
4. Exercise webhook signature rejection, duplicate events, retry, partial/full refund balance rules, subscription create/cancel, and analytics totals.
5. Run browser QA at desktop and mobile widths and verify navigation, forms, overflow, accessibility basics, and empty/error states.

**Exit check:** the app can complete these flows in the sandbox, and tests cannot touch the active development database.

## Phase 5 — Rebuild and release checks

1. Rebuild the Docker frontend from the redesigned source and restart Compose; verify the served assets match the source.
2. Run backend/frontend lint and builds plus the safe unit/integration suites.
3. Run the GitHub Actions workflow and fix any CI-only failures.
4. Configure Razorpay test credentials/webhook secret for the real provider test path.
5. Before any production deployment, configure HTTPS, production secrets, restricted CORS, backup/restore, and production database/Redis.

**Exit check:** Compose and CI pass with the redesigned frontend, and deployment steps are documented and repeatable.

## Remaining external setup

- Password reset email delivery needs an email provider and templates; the current development token flow does not send email.
- Live Razorpay test-provider verification needs test credentials and a configured webhook endpoint.
- Production deployment needs a hosting target and production secrets.
