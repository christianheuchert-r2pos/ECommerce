package handlers

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

type productInput struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	PriceCents  int64  `json:"priceCents"`
	Stock       int    `json:"stock"`
	CategoryID  *int64 `json:"categoryId"`
	Active      bool   `json:"active"`
	Featured    bool   `json:"featured"`
}

func (in *productInput) validate() error {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return errors.New("name is required")
	}
	if in.PriceCents < 0 {
		return errors.New("price must not be negative")
	}
	if in.Stock < 0 {
		return errors.New("stock must not be negative")
	}
	return nil
}

// AdminListProducts handles GET /api/admin/products — includes inactive products.
func (h *Handler) AdminListProducts(w http.ResponseWriter, r *http.Request) {
	search := r.URL.Query().Get("search")
	rows, err := h.Pool.Query(r.Context(),
		`SELECT `+productColumns+` FROM products p
		 WHERE ($1 = '' OR p.name ILIKE '%' || $1 || '%')
		 ORDER BY p.created_at DESC`, search)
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
	httpx.JSON(w, http.StatusOK, items)
}

// AdminGetProduct handles GET /api/admin/products/{id}
func (h *Handler) AdminGetProduct(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid product id")
		return
	}
	row := h.Pool.QueryRow(r.Context(),
		`SELECT `+productColumns+` FROM products p WHERE p.id = $1`, id)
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

// AdminCreateProduct handles POST /api/admin/products
func (h *Handler) AdminCreateProduct(w http.ResponseWriter, r *http.Request) {
	var in productInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := in.validate(); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	slug, err := uniqueSlug(r.Context(), h.Pool, "products", Slugify(in.Name), 0)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to create product")
		return
	}
	var id int64
	err = h.Pool.QueryRow(r.Context(),
		`INSERT INTO products (name, slug, description, price_cents, currency, stock, category_id, active, featured)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
		in.Name, slug, in.Description, in.PriceCents, h.Cfg.Currency, in.Stock, in.CategoryID, in.Active, in.Featured).
		Scan(&id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to create product")
		return
	}
	h.respondWithProduct(w, r, id, http.StatusCreated)
}

// AdminUpdateProduct handles PUT /api/admin/products/{id}
func (h *Handler) AdminUpdateProduct(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid product id")
		return
	}
	var in productInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := in.validate(); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	slug, err := uniqueSlug(r.Context(), h.Pool, "products", Slugify(in.Name), id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to update product")
		return
	}
	tag, err := h.Pool.Exec(r.Context(),
		`UPDATE products SET name=$1, slug=$2, description=$3, price_cents=$4, stock=$5,
		        category_id=$6, active=$7, featured=$8, updated_at=now()
		 WHERE id=$9`,
		in.Name, slug, in.Description, in.PriceCents, in.Stock, in.CategoryID, in.Active, in.Featured, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to update product")
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.Error(w, http.StatusNotFound, "product not found")
		return
	}
	h.respondWithProduct(w, r, id, http.StatusOK)
}

// AdminDeleteProduct handles DELETE /api/admin/products/{id}
func (h *Handler) AdminDeleteProduct(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid product id")
		return
	}
	// Collect locally uploaded files before the cascade removes the rows.
	media, err := h.loadMedia(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to delete product")
		return
	}
	tag, err := h.Pool.Exec(r.Context(), `DELETE FROM products WHERE id = $1`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to delete product")
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.Error(w, http.StatusNotFound, "product not found")
		return
	}
	for _, m := range media {
		h.removeUploadedFile(m.URL)
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (h *Handler) respondWithProduct(w http.ResponseWriter, r *http.Request, id int64, status int) {
	row := h.Pool.QueryRow(r.Context(),
		`SELECT `+productColumns+` FROM products p WHERE p.id = $1`, id)
	p, err := scanProduct(row)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load product")
		return
	}
	if p.Media, err = h.loadMedia(r.Context(), p.ID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load media")
		return
	}
	httpx.JSON(w, status, p)
}

// removeUploadedFile deletes a file from the upload dir if the URL points
// into /uploads/. External URLs are ignored.
func (h *Handler) removeUploadedFile(url string) {
	name, ok := strings.CutPrefix(url, "/uploads/")
	if !ok || name == "" || strings.Contains(name, "/") || strings.Contains(name, "..") {
		return
	}
	_ = os.Remove(filepath.Join(h.Cfg.UploadDir, name))
}
