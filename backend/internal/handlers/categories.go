package handlers

import (
	"net/http"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

// ListCategories handles GET /api/categories
func (h *Handler) ListCategories(w http.ResponseWriter, r *http.Request) {
	rows, err := h.Pool.Query(r.Context(),
		`SELECT id, name, slug, position FROM categories ORDER BY position, name`)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to list categories")
		return
	}
	defer rows.Close()

	categories := []models.Category{}
	for rows.Next() {
		var c models.Category
		if err := rows.Scan(&c.ID, &c.Name, &c.Slug, &c.Position); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "failed to read categories")
			return
		}
		categories = append(categories, c)
	}
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to read categories")
		return
	}
	httpx.JSON(w, http.StatusOK, categories)
}
