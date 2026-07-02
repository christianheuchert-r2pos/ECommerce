package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"

	"github.com/jackc/pgx/v5"
	stripe "github.com/stripe/stripe-go/v79"
	"github.com/stripe/stripe-go/v79/webhook"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

// StripeWebhook handles POST /api/stripe/webhook. It marks orders paid when
// Stripe confirms a checkout session and failed when a session expires.
func (h *Handler) StripeWebhook(w http.ResponseWriter, r *http.Request) {
	payload, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<16))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "could not read payload")
		return
	}
	event, err := webhook.ConstructEvent(payload, r.Header.Get("Stripe-Signature"), h.Cfg.StripeWebhookSecret)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid signature")
		return
	}

	switch event.Type {
	case "checkout.session.completed", "checkout.session.expired":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &session); err != nil {
			httpx.Error(w, http.StatusBadRequest, "invalid event payload")
			return
		}
		token := session.Metadata["order_token"]
		if token == "" {
			log.Printf("webhook: %s without order_token metadata (session %s)", event.Type, session.ID)
			break
		}
		if event.Type == "checkout.session.completed" {
			err = h.settleOrder(r.Context(), token, models.OrderPaid)
		} else {
			err = h.settleOrder(r.Context(), token, models.OrderFailed)
		}
		if err != nil {
			log.Printf("webhook: settle order %s: %v", token, err)
			httpx.Error(w, http.StatusInternalServerError, "failed to update order")
			return
		}
	default:
		// Unhandled event types are acknowledged so Stripe stops retrying.
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"received": true})
}

// settleOrder transitions a pending order to its final status. It is
// idempotent: an order that is no longer pending is left untouched. Stock is
// decremented only on the pending -> paid transition.
func (h *Handler) settleOrder(ctx context.Context, token, status string) error {
	tx, err := h.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // no-op after commit

	var orderID int64
	err = tx.QueryRow(ctx,
		`UPDATE orders SET status = $1, updated_at = now()
		 WHERE token = $2 AND status = $3 RETURNING id`,
		status, token, models.OrderPending).Scan(&orderID)
	if errors.Is(err, pgx.ErrNoRows) {
		// Already settled (idempotent retry) — not an error.
		return nil
	}
	if err != nil {
		return err
	}
	if status == models.OrderPaid {
		if err := decrementStock(ctx, tx, orderID); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
