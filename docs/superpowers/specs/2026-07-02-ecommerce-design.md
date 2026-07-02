# Ecommerce Platform — Design

Date: 2026-07-02
Status: Approved (decisions delegated by owner: "You can make all the api routes and schemas. Complete this repo.")

## Goal

A minimalist, easy-to-set-up full-stack ecommerce site:

- **Frontend**: Angular (standalone components, signals), custom SCSS, no heavy UI framework.
- **Backend**: Go (stdlib `net/http` router, Go 1.22+ pattern routing), minimal dependencies.
- **Database**: PostgreSQL 16.
- **Payments**: Stripe Checkout (hosted page) — the most common payment API — with a **mock payment mode** when no Stripe keys are set so the app runs out-of-the-box.
- **Build**: Makefile + multi-stage Dockerfile (single image: Go binary serving API + built Angular assets) + docker-compose (app + postgres).

## Users

- **Shoppers**: anonymous. Browse catalog, search/filter/sort, view product detail (image gallery + video), cart (localStorage), checkout, order confirmation. No accounts.
- **Admin**: logs in (email/password → JWT). Manages products (name, description, price, stock, category, featured/active flags), media (upload images/videos or paste URLs, reorder), categories, and orders (view, update status).

## Architecture

```
Browser ── Angular SPA ──> Go API (/api/*) ──> Postgres
                │                 │
                │                 ├──> Stripe Checkout (or mock provider)
                └── /uploads/* ───┴──> disk volume (media uploads)
```

Single Go binary serves: `/api/*` (JSON), `/uploads/*` (media), and the Angular `dist/` as static SPA fallback. In dev, Angular runs on `ng serve` with a proxy to the Go API.

### Payment flow (Stripe mode)

1. `POST /api/checkout` with cart items + customer info → server validates items/prices/stock against DB, creates `pending` order, creates Stripe Checkout Session, returns `checkoutUrl`.
2. Browser redirects to Stripe. On success Stripe redirects to `/order/{token}`.
3. Stripe webhook `checkout.session.completed` → order marked `paid`, stock decremented.

### Payment flow (mock mode, no Stripe keys)

`POST /api/checkout` validates, creates order, marks it `paid` immediately, decrements stock, returns the confirmation URL. Same UX, zero external setup.

Orders are referenced publicly by an unguessable `token` (not sequential id), so anonymous shoppers can view their confirmation.

## Database schema

- `admins(id, email unique, password_hash, created_at)` — seeded from `ADMIN_EMAIL`/`ADMIN_PASSWORD` env at startup.
- `categories(id, name, slug unique, position)`
- `products(id, name, slug unique, description, price_cents, currency, stock, category_id FK nullable, active, featured, created_at, updated_at)`
- `product_media(id, product_id FK cascade, kind 'image'|'video', url, position)`
- `orders(id, token unique, email, name, address_line1, address_line2, city, postal_code, country, total_cents, currency, status 'pending'|'paid'|'failed'|'shipped'|'cancelled', stripe_session_id, created_at, updated_at)`
- `order_items(id, order_id FK cascade, product_id FK nullable (set null), name, price_cents, quantity)` — snapshot of price/name at purchase time.

Prices stored as integer cents. Migrations are embedded SQL files applied automatically at startup (tracked in `schema_migrations`).

## API routes

Public:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/products` | List active products; `?search=&category=&sort=(newest|price_asc|price_desc|name)&page=&limit=` |
| GET | `/api/products/{slug}` | Product detail with media |
| GET | `/api/categories` | List categories |
| POST | `/api/checkout` | Validate cart, create order, return Stripe URL (or mock confirmation URL) |
| GET | `/api/orders/{token}` | Order confirmation lookup |
| POST | `/api/stripe/webhook` | Stripe webhook (signature-verified) |
| GET | `/api/health` | Liveness/readiness |

Admin (Bearer JWT):

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/admin/login` | Email/password → JWT |
| GET | `/api/admin/me` | Current admin |
| GET/POST | `/api/admin/products` | List (incl. inactive) / create |
| GET/PUT/DELETE | `/api/admin/products/{id}` | Read / update / delete |
| POST | `/api/admin/products/{id}/media` | Add media (multipart upload or JSON URL) |
| PUT | `/api/admin/products/{id}/media/order` | Reorder media |
| DELETE | `/api/admin/media/{id}` | Remove media |
| GET/POST | `/api/admin/categories` | List / create |
| PUT/DELETE | `/api/admin/categories/{id}` | Update / delete |
| GET | `/api/admin/orders` | List orders (filter by status) |
| GET | `/api/admin/orders/{id}` | Order detail |
| PUT | `/api/admin/orders/{id}/status` | Update fulfillment status |

## Backend layout (Go, minimal deps)

```
backend/
  cmd/server/main.go
  internal/config      env config
  internal/db          pgx pool, embedded migrations
  internal/models      structs
  internal/auth        bcrypt, JWT issue/verify, middleware
  internal/payments    Provider interface: stripe.go, mock.go
  internal/handlers    one file per resource
  internal/httpx       JSON respond/bind helpers, middleware (CORS, logging, recover)
```

Dependencies: `jackc/pgx/v5`, `golang-jwt/jwt/v5`, `stripe/stripe-go`, `golang.org/x/crypto` (bcrypt). Router is stdlib `http.ServeMux`.

## Frontend layout (Angular)

```
frontend/src/app/
  core/        api.service, cart.service (signals + localStorage), auth.service,
               auth.interceptor, admin.guard, models.ts, money pipe
  shop/        home, product-list, product-detail, cart, checkout, order-confirmation
  admin/       login, layout, product-list, product-edit (media manager), categories, orders
```

Minimalist custom SCSS design system (CSS variables, one accent color, system font stack). Cart badge in header. Responsive.

## Configuration (.env)

`PORT`, `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_URL`, `UPLOAD_DIR`, `CURRENCY`. Stripe keys empty → mock payment mode (logged clearly at startup).

## Error handling

- API errors: consistent `{"error": "message"}` JSON with proper status codes.
- Checkout re-validates price/stock server-side; insufficient stock → 409 with per-item detail.
- Webhook signature verification; unknown events ignored with 200.
- Frontend: inline error banners; empty states for catalog/cart/orders.

## Testing

- Go unit tests: checkout validation/total math, slug generation, JWT auth middleware, payment-mode selection.
- `make test` runs backend tests + frontend build check.
- Seed data (`make seed` / auto-seed when DB empty) so the shop isn't blank on first run.

## Out of scope (YAGNI, minimalism)

Customer accounts, reviews, coupons, multi-currency, tax/shipping calculators (flat behavior), email sending, inventory reservations, i18n.
