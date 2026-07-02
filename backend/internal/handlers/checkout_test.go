package handlers

import (
	"strings"
	"testing"
)

func validRequest() checkoutRequest {
	return checkoutRequest{
		Items: []checkoutItemInput{{ProductID: 1, Quantity: 2}},
		Email: "shopper@example.com",
		Name:  "Sam Shopper",
	}
}

func TestMergeItems(t *testing.T) {
	merged := mergeItems([]checkoutItemInput{
		{ProductID: 1, Quantity: 2},
		{ProductID: 2, Quantity: 1},
		{ProductID: 1, Quantity: 3},
	})
	if len(merged) != 2 {
		t.Fatalf("len = %d, want 2", len(merged))
	}
	if merged[0].ProductID != 1 || merged[0].Quantity != 5 {
		t.Errorf("merged[0] = %+v, want product 1 qty 5", merged[0])
	}
	if merged[1].ProductID != 2 || merged[1].Quantity != 1 {
		t.Errorf("merged[1] = %+v, want product 2 qty 1", merged[1])
	}
}

func TestValidateCheckoutAcceptsValidRequest(t *testing.T) {
	if err := validateCheckout(validRequest()); err != nil {
		t.Errorf("valid request rejected: %v", err)
	}
}

func TestValidateCheckoutRejections(t *testing.T) {
	cases := map[string]func(*checkoutRequest){
		"empty cart":    func(r *checkoutRequest) { r.Items = nil },
		"zero quantity": func(r *checkoutRequest) { r.Items[0].Quantity = 0 },
		"huge quantity": func(r *checkoutRequest) { r.Items[0].Quantity = 100 },
		"bad productId": func(r *checkoutRequest) { r.Items[0].ProductID = 0 },
		"no email":      func(r *checkoutRequest) { r.Email = "" },
		"bad email":     func(r *checkoutRequest) { r.Email = "not-an-email" },
		"no name":       func(r *checkoutRequest) { r.Name = "   " },
		"too many lines": func(r *checkoutRequest) {
			r.Items = make([]checkoutItemInput, maxCartLines+1)
			for i := range r.Items {
				r.Items[i] = checkoutItemInput{ProductID: int64(i + 1), Quantity: 1}
			}
		},
		"field too long": func(r *checkoutRequest) { r.City = strings.Repeat("x", maxFieldLength+1) },
	}
	for name, mutate := range cases {
		req := validRequest()
		mutate(&req)
		if err := validateCheckout(req); err == nil {
			t.Errorf("%s: expected error, got nil", name)
		}
	}
}

func TestComputeTotal(t *testing.T) {
	prices := map[int64]int64{1: 1250, 2: 999}
	items := []checkoutItemInput{
		{ProductID: 1, Quantity: 2}, // 2500
		{ProductID: 2, Quantity: 3}, // 2997
	}
	if got := computeTotal(prices, items); got != 5497 {
		t.Errorf("computeTotal = %d, want 5497", got)
	}
	if got := computeTotal(map[int64]int64{}, nil); got != 0 {
		t.Errorf("empty total = %d, want 0", got)
	}
}
