SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE := docker compose

.PHONY: help setup dev dev-backend dev-frontend build build-backend build-frontend \
        test test-backend test-frontend seed docker-build up down logs clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

setup: ## Install dependencies and create .env from the example
	@test -f .env || cp .env.example .env
	cd frontend && npm install
	cd backend && go mod download
	@echo "Done. Edit .env if needed, then run: make dev  (or: make up)"

dev: ## Run Postgres (docker), Go API and Angular dev server together
	@$(COMPOSE) up -d db
	@trap 'kill 0' EXIT; \
	 (cd backend && DATABASE_URL=postgres://shop:shop@localhost:5433/shop?sslmode=disable go run ./cmd/server) & \
	 (cd frontend && npm start) & \
	 wait

dev-backend: ## Run only the Go API (expects compose Postgres on localhost:5433)
	cd backend && DATABASE_URL=postgres://shop:shop@localhost:5433/shop?sslmode=disable go run ./cmd/server

dev-frontend: ## Run only the Angular dev server (proxies /api to :8080)
	cd frontend && npm start

build: build-frontend build-backend ## Build frontend and backend for production

build-backend: ## Compile the Go server to backend/bin/server
	cd backend && CGO_ENABLED=0 go build -o bin/server ./cmd/server

build-frontend: ## Build the Angular app to frontend/dist
	cd frontend && npm run build

test: test-backend test-frontend ## Run all tests

test-backend: ## Run Go tests and vet
	cd backend && go vet ./... && go test ./...

test-frontend: ## Run Angular unit tests (headless, single run)
	cd frontend && npm test -- --watch=false --browsers=ChromeHeadless

seed: ## Re-run demo-data seeding (only fills empty tables)
	cd backend && DATABASE_URL=postgres://shop:shop@localhost:5433/shop?sslmode=disable SEED=1 go run ./cmd/server -seed-only

docker-build: ## Build the production Docker image
	docker build -t ecommerce:latest .

up: ## Start the full stack (app + Postgres) with docker compose
	@test -f .env || cp .env.example .env
	$(COMPOSE) up -d --build
	@port=$$(grep -E '^APP_PORT=' .env | cut -d= -f2); port=$${port:-8080}; \
	 echo "Shop:  http://localhost:$$port"; \
	 echo "Admin: http://localhost:$$port/admin (credentials from .env)"

down: ## Stop the docker compose stack
	$(COMPOSE) down

logs: ## Tail docker compose logs
	$(COMPOSE) logs -f

clean: ## Remove build artifacts
	rm -rf backend/bin frontend/dist frontend/.angular
