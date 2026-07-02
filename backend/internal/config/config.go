package config

import "os"

// Config holds all runtime configuration, sourced from environment variables.
type Config struct {
	Port                string
	DatabaseURL         string
	JWTSecret           string
	AdminEmail          string
	AdminPassword       string
	StripeSecretKey     string
	StripeWebhookSecret string
	PublicURL           string
	UploadDir           string
	Currency            string
	StaticDir           string
}

func Load() Config {
	return Config{
		Port:                getenv("PORT", "8080"),
		DatabaseURL:         getenv("DATABASE_URL", "postgres://shop:shop@localhost:5432/shop?sslmode=disable"),
		JWTSecret:           getenv("JWT_SECRET", "dev-secret-change-me"),
		AdminEmail:          getenv("ADMIN_EMAIL", "admin@example.com"),
		AdminPassword:       getenv("ADMIN_PASSWORD", "admin123"),
		StripeSecretKey:     os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhookSecret: os.Getenv("STRIPE_WEBHOOK_SECRET"),
		PublicURL:           getenv("PUBLIC_URL", "http://localhost:8080"),
		UploadDir:           getenv("UPLOAD_DIR", "./uploads"),
		Currency:            getenv("CURRENCY", "usd"),
		StaticDir:           getenv("STATIC_DIR", "./static"),
	}
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
