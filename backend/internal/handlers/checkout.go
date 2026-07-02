package handlers

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
	"ecommerce/internal/payments"
)

type checkoutItemInput struct {
	ProductID int64 `json:"productId"`
	Quantity  int   `json:"quantity"`
}

type checkoutRequest struct {
	Items        []checkoutItemInput `json:"items"`
	Email        string              `json:"email"`
	Name         string              `json:"name"`
	AddressLine1 string              `json:"addressLine1"`
	AddressLine2 string              `json:"addressLine2"`
	City         string              `json:"city"`
	PostalCode   string              `json:"postalCode"`
	Country      string              `json:"country"`
}

const (
	maxCartLines   = 100
	maxLineQty     = 99
	maxFieldLength = 200
)

// mergeItems combines duplicate product lines by summing quantities,
// preserving first-seen order.
func mergeItems(items []checkoutItemInput) []checkoutItemInput {
	index := map[int64]int{}
	merged := make([]checkoutItemInput, 0, len(items))
	for _, item := range items {
		if i, ok := index[item.ProductID]; ok {
			merged[i].Quantity += item.Quantity
			continue
		}
		index[item.ProductID] = len(merged)
		merged = append(merged, item)
	}
	return merged
}

// validateCheckout checks a merged checkout request for well-formedness.
func validateCheckout(req checkoutRequest) error {
	if len(req.Items) == 0 {
		return errors.New("cart is empty")
	}
	if len(req.Items) > maxCartLines {
		return fmt.Errorf("cart has too many lines (max %d)", maxCartLines)
	}
	for _, item := range req.Items {
		if item.ProductID <= 0 {
			return errors.New("invalid product id")
		}
		if item.Quantity < 1 || item.Quantity > maxLineQty {
			return fmt.Errorf("quantity must be between 1 and %d", maxLineQty)
		}
	}
	email := strings.TrimSpace(req.Email)
	if email == "" || !strings.Contains(email, "@") || len(email) > maxFieldLength {
		return errors.New("a valid email is required")
	}
	if strings.TrimSpace(req.Name) == "" {
		return errors.New("name is required")
	}
	for _, field := range []string{req.Name, req.AddressLine1, req.AddressLine2, req.City, req.PostalCode, req.Country} {
		if len(field) > maxFieldLength {
			return errors.New("field too long")
		}
	}
	return nil
}

// computeTotal sums price*quantity for each cart line. Every product id in
// items must be present in prices.
func computeTotal(prices map[int64]int64, items []checkoutItemInput) int64 {
	var total int64
	for _, item := range items {
		total += prices[item.ProductID] * int64(item.Quantity)
	}
	return total
}

type stockProblem struct {
	ProductID int64  `json:"productId"`
	Name      string `json:"name,omitempty"`
	Available int    `json:"available"`
}

// Checkout handles POST /api/checkout: validates the cart against the
// database, creates the order, and starts a payment with the configured
// provider. In mock mode the order is paid instantly.
func (h *Handler) Checkout(w http.ResponseWriter, r *http.Request) {
	var req checkoutRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	req.Items = mergeItems(req.Items)
	if err := validateCheckout(req); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	ctx := r.Context()
	tx, err := h.Pool.Begin(ctx)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "checkout failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck // no-op after commit

	ids := make([]int64, len(req.Items))
	for i, item := range req.Items {
		ids[i] = item.ProductID
	}
	rows, err := tx.Query(ctx,
		`SELECT id, name, price_cents, stock, active FROM products WHERE id = ANY($1) FOR UPDATE`, ids)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "checkout failed")
		return
	}
	type productInfo struct {
		name   string
		price  int64
		stock  int
		active bool
	}
	found := map[int64]productInfo{}
	for rows.Next() {
		var (
			id int64
			p  productInfo
		)
		if err := rows.Scan(&id, &p.name, &p.price, &p.stock, &p.active); err != nil {
			rows.Close()
			httpx.Error(w, http.StatusInternalServerError, "checkout failed")
			return
		}
		found[id] = p
	}
	rows.Close()
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "checkout failed")
		return
	}

	problems := []stockProblem{}
	prices := map[int64]int64{}
	for _, item := range req.Items {
		p, ok := found[item.ProductID]
		if !ok || !p.active {
			problems = append(problems, stockProblem{ProductID: item.ProductID, Available: 0})
			continue
		}
		if p.stock < item.Quantity {
			problems = append(problems, stockProblem{ProductID: item.ProductID, Name: p.name, Available: p.stock})
			continue
		}
		prices[item.ProductID] = p.price
	}
	if len(problems) > 0 {
		httpx.JSON(w, http.StatusConflict, map[string]any{
			"error": "some items are unavailable or out of stock",
			"items": problems,
		})
		return
	}

	token := randomToken()
	total := computeTotal(prices, req.Items)
	status := models.OrderPending
	if h.Payments.Mock() {
		status = models.OrderPaid
	}

	var orderID int64
	err = tx.QueryRow(ctx,
		`INSERT INTO orders (token, email, name, address_line1, address_line2, city, postal_code, country,
		                     total_cents, currency, status)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
		token, strings.TrimSpace(req.Email), strings.TrimSpace(req.Name),
		req.AddressLine1, req.AddressLine2, req.City, req.PostalCode, req.Country,
		total, h.Cfg.Currency, status).Scan(&orderID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "checkout failed")
		return
	}

	checkoutItems := make([]payments.CheckoutItem, 0, len(req.Items))
	for _, item := range req.Items {
		info := found[item.ProductID]
		if _, err := tx.Exec(ctx,
			`INSERT INTO order_items (order_id, product_id, name, price_cents, quantity)
			 VALUES ($1,$2,$3,$4,$5)`,
			orderID, item.ProductID, info.name, info.price, item.Quantity); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "checkout failed")
			return
		}
		checkoutItems = append(checkoutItems, payments.CheckoutItem{
			Name: info.name, PriceCents: info.price, Quantity: item.Quantity,
		})
	}

	// Mock mode: payment "succeeds" now, so decrement stock in the same
	// transaction. Stripe mode decrements when the webhook confirms payment.
	if h.Payments.Mock() {
		if err := decrementStock(ctx, tx, orderID); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "checkout failed")
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "checkout failed")
		return
	}

	redirectURL, sessionID, err := h.Payments.CreateCheckout(ctx, token, req.Email, checkoutItems)
	if err != nil {
		log.Printf("checkout: payment provider error: %v", err)
		if _, dbErr := h.Pool.Exec(ctx,
			`UPDATE orders SET status = $1, updated_at = now() WHERE id = $2`,
			models.OrderFailed, orderID); dbErr != nil {
			log.Printf("checkout: failed to mark order %d failed: %v", orderID, dbErr)
		}
		httpx.Error(w, http.StatusBadGateway, "payment provider is unavailable, please try again")
		return
	}
	if sessionID != "" {
		if _, err := h.Pool.Exec(ctx,
			`UPDATE orders SET stripe_session_id = $1, updated_at = now() WHERE id = $2`,
			sessionID, orderID); err != nil {
			log.Printf("checkout: failed to store session id for order %d: %v", orderID, err)
		}
	}

	httpx.JSON(w, http.StatusOK, map[string]string{
		"checkoutUrl": redirectURL,
		"orderToken":  token,
	})
}

// decrementStock reduces product stock by the quantities of an order's items.
func decrementStock(ctx context.Context, tx pgx.Tx, orderID int64) error {
	_, err := tx.Exec(ctx,
		`UPDATE products p SET stock = GREATEST(p.stock - oi.quantity, 0), updated_at = now()
		 FROM order_items oi
		 WHERE oi.order_id = $1 AND oi.product_id = p.id`, orderID)
	return err
}
