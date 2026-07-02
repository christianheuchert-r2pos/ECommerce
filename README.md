# Storefront — Minimalist Full-Stack Ecommerce

A complete, easy-to-set-up online shop:

- **Frontend**: Angular 20 (standalone components, signals), custom minimalist SCSS
- **Backend**: Go 1.23 (stdlib router, no framework), REST API
- **Database**: PostgreSQL 16 with automatic embedded migrations
- **Payments**: Stripe Checkout — or a built-in **mock mode** so everything works with zero external accounts
- **Build**: Makefile + multi-stage Docker image (one container serves the API, the SPA, and uploaded media)

Shoppers browse anonymously with a cart and checkout — no customer accounts. A single admin signs in to manage products (images, videos, prices, descriptions, stock), categories, and orders.

## Quickstart (Docker, ~2 minutes)

```bash
cp .env.example .env    # defaults work out of the box
make up
```

- Shop: http://localhost:8080
- Admin: http://localhost:8080/admin — sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (default `admin@example.com` / `admin123`)

With no Stripe keys configured the shop runs in **mock payment mode**: checkout completes instantly and the order is marked paid. A demo catalog is seeded on first run so the shop isn't empty.

If ports are already taken on your machine: the app publishes on `APP_PORT` (default 8080, keep `PUBLIC_URL` in sync) and the compose Postgres publishes on host port 5433 to avoid colliding with a locally installed Postgres.

## Local development

```bash
make setup   # npm install + go mod download, creates .env
make dev     # Postgres (docker) + Go API on :8080 + Angular dev server on :4200
```

Open http://localhost:4200 — the dev server proxies `/api` and `/uploads` to the Go backend (hot reload on both sides: `go run` restarts via re-running `make dev-backend`, Angular reloads automatically).

Other targets (`make help` lists all):

| Target | What it does |
|---|---|
| `make build` | Production build of frontend + backend |
| `make test` | Go vet + Go tests + Angular unit tests (headless Chrome) |
| `make docker-build` | Build the production image |
| `make up` / `make down` / `make logs` | Manage the compose stack |
| `make seed` | Re-run demo seeding (only fills empty tables) |

## Enabling real Stripe payments

1. Grab your secret key at <https://dashboard.stripe.com/apikeys> and set `STRIPE_SECRET_KEY=sk_...` in `.env`.
2. Create a webhook endpoint pointing at `https://your-domain/api/stripe/webhook` subscribed to `checkout.session.completed` and `checkout.session.expired`, and set `STRIPE_WEBHOOK_SECRET=whsec_...`.
   For local testing: `stripe listen --forward-to localhost:8080/api/stripe/webhook`.
3. Set `PUBLIC_URL` to the address shoppers use (Stripe redirects back to it after payment).
4. `make up` again. Startup logs show `payments: Stripe mode`.

Orders are created as `pending`, flip to `paid` when the webhook confirms the session (stock is decremented then), and to `failed` if the session expires.

## Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port inside the container |
| `APP_PORT` | `8080` | Host port published by docker compose |
| `PUBLIC_URL` | `http://localhost:8080` | Base URL for payment redirects |
| `DATABASE_URL` | postgres://shop:shop@db:5432/shop | Postgres connection string |
| `JWT_SECRET` | change me | Signs admin session tokens |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | admin@example.com / admin123 | Admin login, upserted at startup |
| `STRIPE_SECRET_KEY` | *(empty = mock mode)* | Stripe API key |
| `STRIPE_WEBHOOK_SECRET` | *(empty)* | Stripe webhook signature secret |
| `CURRENCY` | `usd` | ISO currency code for prices |
| `UPLOAD_DIR` | `./uploads` | Where uploaded media is stored (a volume in Docker) |

## API

Public:

| Method | Path | Description |
|---|---|---|
| GET | `/api/products` | List products — `?search=&category=&sort=newest\|price_asc\|price_desc\|name&featured=true&page=&limit=` |
| GET | `/api/products/{slug}` | Product detail with media |
| GET | `/api/categories` | Categories |
| POST | `/api/checkout` | Validate cart, create order, return payment URL |
| GET | `/api/orders/{token}` | Order confirmation (unguessable token) |
| POST | `/api/stripe/webhook` | Stripe events (signature-verified) |
| GET | `/api/health` | Liveness + payment mode |

Admin (send `Authorization: Bearer <jwt>` from `POST /api/admin/login`):

| Method | Path | Description |
|---|---|---|
| POST | `/api/admin/login` | Email + password → JWT |
| GET | `/api/admin/me` | Current admin |
| GET/POST | `/api/admin/products` | List (incl. hidden) / create |
| GET/PUT/DELETE | `/api/admin/products/{id}` | Read / update / delete |
| POST | `/api/admin/products/{id}/media` | Upload file (multipart `file`) or add URL (`{"url","kind"}`) |
| PUT | `/api/admin/products/{id}/media/order` | Reorder (`{"mediaIds":[...]}`) |
| DELETE | `/api/admin/media/{id}` | Remove media (deletes local file) |
| GET/POST, PUT/DELETE | `/api/admin/categories[/{id}]` | Category CRUD |
| GET | `/api/admin/orders?status=` | List orders |
| GET | `/api/admin/orders/{id}` | Order detail with items |
| PUT | `/api/admin/orders/{id}/status` | `pending\|paid\|shipped\|cancelled\|failed` |

Checkout validates prices and stock server-side (the client cart is only a display hint) and responds `409` with per-item availability when something ran out.

## Project layout

```
backend/
  cmd/server/          entrypoint (flags: -seed-only)
  internal/config      env configuration
  internal/db          pgx pool, embedded migrations, seeding
  internal/auth        bcrypt + JWT + middleware
  internal/payments    Provider interface: stripe.go / mock.go
  internal/handlers    one file per resource
  internal/server      routes, static SPA serving
frontend/
  src/app/core         api/cart/auth services, guard, interceptor, money pipe
  src/app/shop         home, catalog, product detail, cart, checkout, confirmation
  src/app/admin        login, products, media manager, categories, orders
docs/superpowers/      design spec and implementation plan
```

## Design notes

- Prices are stored as **integer cents**; formatting happens in the UI.
- Orders are publicly addressable only by a 128-bit random token.
- Anonymous carts live in `localStorage`; the server is the source of truth at checkout.
- Product deletion keeps past orders intact (order items snapshot name/price).
- Uploaded media lives on a Docker volume; external image/video URLs work too.
