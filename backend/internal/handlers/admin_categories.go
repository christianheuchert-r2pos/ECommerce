package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

type categoryInput struct {
	Name     string `json:"name"`
	Position int    `json:"position"`
}

func (in *categoryInput) validate() error {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return errors.New("name is required")
	}
	return nil
}

// AdminCreateCategory handles POST /api/admin/categories
func (h *Handler) AdminCreateCategory(w http.ResponseWriter, r *http.Request) {
	var in categoryInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := in.validate(); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	slug, err := uniqueSlug(r.Context(), h.Pool, "categories", Slugify(in.Name), 0)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to create category")
		return
	}
	var c models.Category
	err = h.Pool.QueryRow(r.Context(),
		`INSERT INTO categories (name, slug, position) VALUES ($1, $2, $3)
		 RETURNING id, name, slug, position`,
		in.Name, slug, in.Position).Scan(&c.ID, &c.Name, &c.Slug, &c.Position)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to create category")
		return
	}
	httpx.JSON(w, http.StatusCreated, c)
}

// AdminUpdateCategory handles PUT /api/admin/categories/{id}
func (h *Handler) AdminUpdateCategory(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid category id")
		return
	}
	var in categoryInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := in.validate(); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	slug, err := uniqueSlug(r.Context(), h.Pool, "categories", Slugify(in.Name), id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to update category")
		return
	}
	var c models.Category
	err = h.Pool.QueryRow(r.Context(),
		`UPDATE categories SET name = $1, slug = $2, position = $3 WHERE id = $4
		 RETURNING id, name, slug, position`,
		in.Name, slug, in.Position, id).Scan(&c.ID, &c.Name, &c.Slug, &c.Position)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "category not found")
		return
	}
	httpx.JSON(w, http.StatusOK, c)
}

// AdminDeleteCategory handles DELETE /api/admin/categories/{id}.
// Products in the category keep existing with category unset (FK SET NULL).
func (h *Handler) AdminDeleteCategory(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid category id")
		return
	}
	tag, err := h.Pool.Exec(r.Context(), `DELETE FROM categories WHERE id = $1`, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to delete category")
		return
	}
	if tag.RowsAffected() == 0 {
		httpx.Error(w, http.StatusNotFound, "category not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}
