package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

var validOrderStatuses = map[string]bool{
	models.OrderPending:   true,
	models.OrderPaid:      true,
	models.OrderFailed:    true,
	models.OrderShipped:   true,
	models.OrderCancelled: true,
}

// AdminListOrders handles GET /api/admin/orders?status=
func (h *Handler) AdminListOrders(w http.ResponseWriter, r *http.Request) {
	status := r.URL.Query().Get("status")
	if status != "" && !validOrderStatuses[status] {
		httpx.Error(w, http.StatusBadRequest, "invalid status filter")
		return
	}
	rows, err := h.Pool.Query(r.Context(),
		`SELECT `+orderColumns+` FROM orders
		 WHERE ($1 = '' OR status = $1)
		 ORDER BY created_at DESC LIMIT 500`, status)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to list orders")
		return
	}
	defer rows.Close()
	orders := []models.Order{}
	for rows.Next() {
		o, err := scanOrder(rows)
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "failed to read orders")
			return
		}
		orders = append(orders, o)
	}
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to read orders")
		return
	}
	httpx.JSON(w, http.StatusOK, orders)
}

// AdminGetOrder handles GET /api/admin/orders/{id}
func (h *Handler) AdminGetOrder(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid order id")
		return
	}
	row := h.Pool.QueryRow(r.Context(),
		`SELECT `+orderColumns+` FROM orders WHERE id = $1`, id)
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

// AdminUpdateOrderStatus handles PUT /api/admin/orders/{id}/status
func (h *Handler) AdminUpdateOrderStatus(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid order id")
		return
	}
	var req struct {
		Status string `json:"status"`
	}
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if !validOrderStatuses[req.Status] {
		httpx.Error(w, http.StatusBadRequest, "invalid status")
		return
	}
	tag, err := h.Pool.Exec(r.Context(),
		`UPDATE orders SET status = $1, updated_at = now() WHERE id = $2`, req.Status, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to update order")
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.Error(w, http.StatusNotFound, "order not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": req.Status})
}
