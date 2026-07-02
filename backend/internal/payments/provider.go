// Package payments abstracts the payment gateway so the shop can run with
// Stripe Checkout or, when no keys are configured, a mock provider that
// completes orders instantly.
package payments

import (
	"context"

	"ecommerce/internal/config"
)

type CheckoutItem struct {
	Name       string
	PriceCents int64
	Quantity   int
}

type Provider interface {
	// Name identifies the provider ("stripe" or "mock").
	Name() string
	// Mock reports whether payments complete instantly without a gateway.
	Mock() bool
	// CreateCheckout starts a payment for the order identified by token and
	// returns the URL to send the shopper to, plus the gateway session id
	// (empty for the mock provider).
	CreateCheckout(ctx context.Context, orderToken, email string, items []CheckoutItem) (redirectURL, sessionID string, err error)
}

// New selects the provider from configuration: Stripe when a secret key is
// present, the mock provider otherwise.
func New(cfg config.Config) Provider {
	if cfg.StripeSecretKey != "" {
		return newStripeProvider(cfg)
	}
	return &mockProvider{publicURL: cfg.PublicURL}
}
