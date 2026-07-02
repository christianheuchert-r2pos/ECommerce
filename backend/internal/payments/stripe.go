package payments

import (
	"context"
	"fmt"
	"strings"

	stripe "github.com/stripe/stripe-go/v79"
	"github.com/stripe/stripe-go/v79/checkout/session"

	"ecommerce/internal/config"
)

type stripeProvider struct {
	publicURL string
	currency  string
}

func newStripeProvider(cfg config.Config) *stripeProvider {
	stripe.Key = cfg.StripeSecretKey
	return &stripeProvider{
		publicURL: strings.TrimSuffix(cfg.PublicURL, "/"),
		currency:  cfg.Currency,
	}
}

func (s *stripeProvider) Name() string { return "stripe" }
func (s *stripeProvider) Mock() bool   { return false }

func (s *stripeProvider) CreateCheckout(ctx context.Context, orderToken, email string, items []CheckoutItem) (string, string, error) {
	lineItems := make([]*stripe.CheckoutSessionLineItemParams, 0, len(items))
	for _, item := range items {
		lineItems = append(lineItems, &stripe.CheckoutSessionLineItemParams{
			Quantity: stripe.Int64(int64(item.Quantity)),
			PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
				Currency:   stripe.String(s.currency),
				UnitAmount: stripe.Int64(item.PriceCents),
				ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
					Name: stripe.String(item.Name),
				},
			},
		})
	}

	params := &stripe.CheckoutSessionParams{
		Mode:          stripe.String(string(stripe.CheckoutSessionModePayment)),
		LineItems:     lineItems,
		CustomerEmail: stripe.String(email),
		SuccessURL:    stripe.String(s.publicURL + "/order/" + orderToken),
		CancelURL:     stripe.String(s.publicURL + "/cart"),
	}
	params.Context = ctx
	params.AddMetadata("order_token", orderToken)

	sess, err := session.New(params)
	if err != nil {
		return "", "", fmt.Errorf("stripe: create checkout session: %w", err)
	}
	return sess.URL, sess.ID, nil
}
