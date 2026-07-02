# Ecommerce Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full ecommerce platform per `docs/superpowers/specs/2026-07-02-ecommerce-design.md`: Angular SPA + Go API + Postgres + Stripe Checkout (with mock mode), built via Makefile and Docker.

**Architecture:** Single Go binary serves `/api/*`, `/uploads/*`, and the built Angular SPA. Postgres via pgx with embedded SQL migrations. Payments behind a `payments.Provider` interface (Stripe or mock). Anonymous cart in localStorage, validated server-side at checkout.

**Tech Stack:** Go 1.23 (stdlib `http.ServeMux`, pgx/v5, golang-jwt/v5, stripe-go, x/crypto bcrypt), Angular 20 (standalone, signals, SCSS), PostgreSQL 16, Docker multi-stage, GNU Make.

## Global Constraints

- Prices are integer cents everywhere (`price_cents`, `total_cents`); currency from `CURRENCY` env (default `usd`).
- API errors: JSON `{"error":"message"}` with correct status code.
- Public order lookup uses unguessable `token`, never sequential id.
- Empty `STRIPE_SECRET_KEY` → mock payment mode (must log mode at startup).
- Admin-only auth: Bearer JWT signed with `JWT_SECRET`; admin seeded from `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- Keep dependencies minimal; no ORM, no router library, no Angular UI kit.

---

### Task 1: Repo scaffolding

**Files:** Create `.gitignore`, `.env.example`, `Makefile` (targets: help, setup, dev, dev-backend, dev-frontend, build, test, seed, docker-build, up, down, logs, clean), `docker-compose.yml` (services: `db` postgres:16-alpine with healthcheck + volume, `app` built from Dockerfile, env-file, uploads volume), `README.md` (quickstart: `cp .env.example .env && make up`).

- [x] Write all scaffolding files; `make help` prints targets.

### Task 2: Backend foundation (config, db, migrations, models)

**Files:** Create `backend/go.mod`, `backend/internal/config/config.go` (Load() from env with defaults), `backend/internal/db/db.go` (pgxpool connect w/ retry), `backend/internal/db/migrate.go` (embed migrations dir, apply in order, record in `schema_migrations`), `backend/internal/db/migrations/0001_init.sql` (full schema from spec), `backend/internal/models/models.go`.

**Produces:** `config.Config{Port, DatabaseURL, JWTSecret, AdminEmail, AdminPassword, StripeSecretKey, StripeWebhookSecret, PublicURL, UploadDir, Currency, StaticDir}`; `db.Connect(ctx, url) (*pgxpool.Pool, error)`; `db.Migrate(ctx, pool) error`; model structs `Product, Media, Category, Order, OrderItem, Admin`.

- [x] Schema SQL matches spec tables exactly; models use JSON tags consumed by the Angular models in Task 9.

### Task 3: Auth (bcrypt, JWT, middleware, seed) — TDD

**Files:** Create `backend/internal/auth/auth.go`, `backend/internal/auth/auth_test.go`, `backend/internal/handlers/auth.go` (login, me), seed in `backend/internal/db/seed.go`.

**Produces:** `auth.HashPassword/CheckPassword`, `auth.IssueToken(secret, adminID, email, ttl)`, `auth.VerifyToken(secret, token)`, `auth.Middleware(secret) func(http.Handler) http.Handler` setting admin claims in context.

- [x] Tests: round-trip hash/check, issue/verify token, expired/garbage token rejected, middleware 401 without/with-bad token, passes with good token.

### Task 4: httpx helpers + public catalog handlers — TDD

**Files:** Create `backend/internal/httpx/httpx.go` (JSON, Error, Decode, middleware: Recover, Logger, CORS), `backend/internal/handlers/products.go` (list w/ search/category/sort/pagination, detail by slug incl. media), `backend/internal/handlers/categories.go`, `backend/internal/handlers/slug.go` + `slug_test.go` (`Slugify`).

**Produces:** `GET /api/products`, `GET /api/products/{slug}`, `GET /api/categories` per spec; `Slugify("Blue Mug!") == "blue-mug"`.

- [x] Slugify unit tests; sort whitelist (`newest|price_asc|price_desc|name`) with safe default.

### Task 5: Payments + checkout + orders + webhook — TDD

**Files:** Create `backend/internal/payments/provider.go` (interface + `New(cfg)` mode selection), `payments/stripe.go`, `payments/mock.go`, `backend/internal/handlers/checkout.go` (validate cart vs DB, insufficient stock → 409 w/ details, create order+items in tx, call provider, mock → mark paid + decrement stock), `checkout_test.go` (total math, quantity/format validation), `backend/internal/handlers/orders.go` (GET by token), `backend/internal/handlers/webhook.go` (signature verify, `checkout.session.completed` → mark paid + decrement stock, idempotent).

**Produces:** `payments.Provider{ CreateCheckout(ctx, order, items) (redirectURL string, sessionID string, err error) }`; `POST /api/checkout` → `{checkoutUrl}`; `GET /api/orders/{token}`.

- [x] Unit tests for order total computation and cart validation errors (no DB needed — pure functions extracted).

### Task 6: Admin handlers (products, media upload, categories, orders)

**Files:** Create `backend/internal/handlers/admin_products.go` (CRUD incl. inactive), `admin_media.go` (multipart upload to `UPLOAD_DIR` w/ type/size checks, JSON URL add, delete, reorder), `admin_categories.go` (CRUD), `admin_orders.go` (list w/ status filter, detail w/ items, status update whitelist).

- [x] Upload validates extension/MIME (jpg/png/webp/gif/mp4/webm), 50 MB cap, random filename; deletes local file on media delete.

### Task 7: Router, static SPA serving, main.go, seed data

**Files:** Create `backend/internal/server/router.go` (all routes; admin subtree wrapped in auth middleware; `/uploads/` file server; SPA fallback handler serving `StaticDir` with index.html fallback), `backend/internal/db/seed.go` (admin from env + demo catalog when products table empty), `backend/cmd/server/main.go` (config→db→migrate→seed→router→listen w/ graceful shutdown).

- [x] `go vet ./...` and `go test ./...` pass; `go build ./cmd/server` succeeds.

### Task 8: Backend smoke test against local Postgres

- [x] Start disposable postgres (docker), run server, `curl /api/health`, `/api/products` (seeded), admin login, create product, checkout in mock mode → order `paid`, stock decremented. Fix anything found.

### Task 9: Frontend scaffold + design system

**Files:** `npx @angular/cli new frontend` (SCSS, no SSR), add `frontend/proxy.conf.json` (`/api`,`/uploads` → :8080), `src/styles.scss` minimalist design system (CSS vars, accent color, buttons, forms, cards, badges), `src/app/core/models.ts` (mirror API JSON), `core/api.service.ts`, `core/cart.service.ts` (signals + localStorage) + `cart.service.spec.ts`, `core/auth.service.ts`, `core/auth.interceptor.ts`, `core/admin.guard.ts`.

**Produces:** `CartService{items, count, subtotal, add, remove, setQty, clear}`; `ApiService` typed methods for every route in the spec.

- [x] Cart service spec: add/increment/remove/persist.

### Task 10: Shop pages

**Files:** Create `app/shop/` components: `header` (nav + cart badge), `home` (featured + categories), `product-list` (search/filter/sort/pagination), `product-detail` (gallery + video + add to cart), `cart`, `checkout` (form → POST /api/checkout → redirect), `order-confirmation` (by token). Routes in `app.routes.ts`.

- [x] `ng build` passes; money displayed via shared pipe from cents.

### Task 11: Admin pages

**Files:** Create `app/admin/` components: `login`, `admin-layout` (nav + logout), `products` (table w/ active/featured toggles), `product-edit` (form + media manager: upload file / add URL / reorder / delete), `categories`, `orders` (list + status select). Guarded routes under `/admin`.

- [x] `ng build` passes; guard redirects unauthenticated to `/admin/login`.

### Task 12: Docker + Makefile integration + docs

**Files:** Create `Dockerfile` (stage 1: node → `ng build`; stage 2: golang → static binary; stage 3: alpine + binary + dist + uploads dir, non-root). Finalize Makefile `build` (backend+frontend), `up` (compose). Final `README.md` (setup, Stripe setup incl. webhook, mock mode, API table, admin usage).

- [x] `docker compose up` from clean clone + `.env` → working shop on :8080. Full smoke test through container.

### Task 13: Final verification

- [x] `make test` green; `go vet` clean; `ng build` clean; end-to-end mock checkout through the containerized stack; review diff for leftovers/debug code.

## Self-Review

Spec coverage: Tasks 1–12 cover every spec section (scaffold=build/config, 2=schema, 3=auth, 4=catalog, 5=payments/orders/webhook, 6=admin API, 7=serving/seed, 9–11=frontend, 12=docker/docs). Type names consistent: `Provider.CreateCheckout`, `CartService` API, config field names used across tasks. No placeholders remain.
