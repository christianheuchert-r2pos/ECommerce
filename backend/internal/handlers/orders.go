package handlers

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

const orderColumns = `id, token, email, name, address_line1, address_line2, city, postal_code, country,
	total_cents, currency, status, stripe_session_id, created_at, updated_at`

type orderRow interface {
	Scan(dest ...any) error
}

func scanOrder(row orderRow) (models.Order, error) {
	var o models.Order
	err := row.Scan(&o.ID, &o.Token, &o.Email, &o.Name, &o.AddressLine1, &o.AddressLine2,
		&o.City, &o.PostalCode, &o.Country, &o.TotalCents, &o.Currency, &o.Status,
		&o.StripeSessionID, &o.CreatedAt, &o.UpdatedAt)
	return o, err
}

func (h *Handler) loadOrderItems(ctx context.Context, orderID int64) ([]models.OrderItem, error) {
	rows, err := h.Pool.Query(ctx,
		`SELECT id, product_id, name, price_cents, quantity FROM order_items
		 WHERE order_id = $1 ORDER BY id`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []models.OrderItem{}
	for rows.Next() {
		var item models.OrderItem
		if err := rows.Scan(&item.ID, &item.ProductID, &item.Name, &item.PriceCents, &item.Quantity); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// GetOrderByToken handles GET /api/orders/{token} — the public order
// confirmation lookup. Orders are addressed by unguessable token only.
func (h *Handler) GetOrderByToken(w http.ResponseWriter, r *http.Request) {
	token := r.PathValue("token")
	row := h.Pool.QueryRow(r.Context(),
		`SELECT `+orderColumns+` FROM orders WHERE token = $1`, token)
	order, err := scanOrder(row)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "order not found")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load order")
		return
	}
	if order.Items, err = h.loadOrderItems(r.Context(), order.ID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load order items")
		return
	}
	httpx.JSON(w, http.StatusOK, order)
}
