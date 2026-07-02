package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"ecommerce/internal/config"
	"ecommerce/internal/db"
	"ecommerce/internal/handlers"
	"ecommerce/internal/payments"
	"ecommerce/internal/server"
)

func main() {
	seedOnly := flag.Bool("seed-only", false, "run migrations and seeding, then exit")
	flag.Parse()

	cfg := config.Load()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("startup: %v", err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		log.Fatalf("startup: %v", err)
	}
	if err := db.SeedAdmin(ctx, pool, cfg.AdminEmail, cfg.AdminPassword); err != nil {
		log.Fatalf("startup: %v", err)
	}
	if err := db.SeedDemo(ctx, pool, cfg.Currency); err != nil {
		log.Fatalf("startup: %v", err)
	}
	if *seedOnly {
		log.Println("seeding complete")
		return
	}

	provider := payments.New(cfg)
	if provider.Mock() {
		log.Println("payments: MOCK mode — no STRIPE_SECRET_KEY set, checkouts complete instantly")
	} else {
		log.Println("payments: Stripe mode")
	}

	handler := handlers.New(pool, cfg, provider)
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           server.New(handler),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdownCtx)
	}()

	log.Printf("listening on http://localhost:%s (admin: %s)", cfg.Port, cfg.AdminEmail)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("server: %v", err)
	}
}
