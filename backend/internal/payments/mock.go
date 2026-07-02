package payments

import (
	"context"
	"strings"
)

// mockProvider "completes" payment immediately: checkout redirects straight
// to the order confirmation page. Used when no Stripe keys are configured.
type mockProvider struct {
	publicURL string
}

func (m *mockProvider) Name() string { return "mock" }
func (m *mockProvider) Mock() bool   { return true }

func (m *mockProvider) CreateCheckout(_ context.Context, orderToken, _ string, _ []CheckoutItem) (string, string, error) {
	return strings.TrimSuffix(m.publicURL, "/") + "/order/" + orderToken, "", nil
}
