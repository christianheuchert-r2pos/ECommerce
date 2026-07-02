package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

var sortClauses = map[string]string{
	"newest":     "p.created_at DESC",
	"price_asc":  "p.price_cents ASC",
	"price_desc": "p.price_cents DESC",
	"name":       "p.name ASC",
}

// ListProducts handles GET /api/products?search=&category=&sort=&page=&limit=
func (h *Handler) ListProducts(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	search := q.Get("search")
	category := q.Get("category")
	featuredOnly := q.Get("featured") == "true"

	orderBy, ok := sortClauses[q.Get("sort")]
	if !ok {
		orderBy = sortClauses["newest"]
	}

	page, _ := strconv.Atoi(q.Get("page"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit < 1 || limit > 100 {
		limit = 12
	}

	where := `p.active = TRUE
		AND ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.description ILIKE '%' || $1 || '%')
		AND ($2 = '' OR p.category_id = (SELECT c.id FROM categories c WHERE c.slug = $2))
		AND ($3 = FALSE OR p.featured = TRUE)`

	var total int
	if err := h.Pool.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM products p WHERE `+where, search, category, featuredOnly).Scan(&total); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to count products")
		return
	}

	rows, err := h.Pool.Query(r.Context(),
		`SELECT `+productColumns+` FROM products p WHERE `+where+
			` ORDER BY `+orderBy+` LIMIT $4 OFFSET $5`,
		search, category, featuredOnly, limit, (page-1)*limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to list products")
		return
	}
	defer rows.Close()

	items := []models.Product{}
	for rows.Next() {
		p, err := scanProduct(rows)
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "failed to read products")
			return
		}
		items = append(items, p)
	}
	if rows.Err() != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to read products")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{
		"items": items,
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

// GetProduct handles GET /api/products/{slug}
func (h *Handler) GetProduct(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	row := h.Pool.QueryRow(r.Context(),
		`SELECT `+productColumns+` FROM products p WHERE p.slug = $1 AND p.active = TRUE`, slug)
	p, err := scanProduct(row)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "product not found")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load product")
		return
	}
	if p.Media, err = h.loadMedia(r.Context(), p.ID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load media")
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}
