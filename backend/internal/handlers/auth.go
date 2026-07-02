package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/auth"
	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

const tokenTTL = 24 * time.Hour

// Login handles POST /api/admin/login
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	var (
		admin models.Admin
		hash  string
	)
	err := h.Pool.QueryRow(r.Context(),
		`SELECT id, email, password_hash FROM admins WHERE email = $1`, req.Email).
		Scan(&admin.ID, &admin.Email, &hash)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !auth.CheckPassword(hash, req.Password)) {
		httpx.Error(w, http.StatusUnauthorized, "invalid email or password")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "login failed")
		return
	}

	token, err := auth.IssueToken(h.Cfg.JWTSecret, admin.ID, admin.Email, tokenTTL)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "login failed")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"token": token, "admin": admin})
}

// Me handles GET /api/admin/me
func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	claims := auth.FromContext(r.Context())
	if claims == nil {
		httpx.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	httpx.JSON(w, http.StatusOK, models.Admin{ID: claims.AdminID, Email: claims.Email})
}
