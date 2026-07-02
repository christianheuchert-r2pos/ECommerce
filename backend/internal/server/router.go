// Package server wires handlers, middleware, uploads, and the SPA together.
package server

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"ecommerce/internal/auth"
	"ecommerce/internal/handlers"
	"ecommerce/internal/httpx"
)

func New(h *handlers.Handler) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		if err := h.Pool.Ping(r.Context()); err != nil {
			httpx.Error(w, http.StatusServiceUnavailable, "database unavailable")
			return
		}
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok", "payments": h.Payments.Name()})
	})

	// Public shop API
	mux.HandleFunc("GET /api/products", h.ListProducts)
	mux.HandleFunc("GET /api/products/{slug}", h.GetProduct)
	mux.HandleFunc("GET /api/categories", h.ListCategories)
	mux.HandleFunc("POST /api/checkout", h.Checkout)
	mux.HandleFunc("GET /api/orders/{token}", h.GetOrderByToken)
	mux.HandleFunc("POST /api/stripe/webhook", h.StripeWebhook)

	// Admin API — login is public, everything else requires a valid JWT.
	mux.HandleFunc("POST /api/admin/login", h.Login)

	admin := http.NewServeMux()
	admin.HandleFunc("GET /api/admin/me", h.Me)
	admin.HandleFunc("GET /api/admin/products", h.AdminListProducts)
	admin.HandleFunc("POST /api/admin/products", h.AdminCreateProduct)
	admin.HandleFunc("GET /api/admin/products/{id}", h.AdminGetProduct)
	admin.HandleFunc("PUT /api/admin/products/{id}", h.AdminUpdateProduct)
	admin.HandleFunc("DELETE /api/admin/products/{id}", h.AdminDeleteProduct)
	admin.HandleFunc("POST /api/admin/products/{id}/media", h.AdminAddMedia)
	admin.HandleFunc("PUT /api/admin/products/{id}/media/order", h.AdminReorderMedia)
	admin.HandleFunc("DELETE /api/admin/media/{id}", h.AdminDeleteMedia)
	admin.HandleFunc("GET /api/admin/categories", h.ListCategories)
	admin.HandleFunc("POST /api/admin/categories", h.AdminCreateCategory)
	admin.HandleFunc("PUT /api/admin/categories/{id}", h.AdminUpdateCategory)
	admin.HandleFunc("DELETE /api/admin/categories/{id}", h.AdminDeleteCategory)
	admin.HandleFunc("GET /api/admin/orders", h.AdminListOrders)
	admin.HandleFunc("GET /api/admin/orders/{id}", h.AdminGetOrder)
	admin.HandleFunc("PUT /api/admin/orders/{id}/status", h.AdminUpdateOrderStatus)
	mux.Handle("/api/admin/", auth.Middleware(h.Cfg.JWTSecret)(admin))

	// Any other /api path is a JSON 404, not the SPA fallback.
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		httpx.Error(w, http.StatusNotFound, "not found")
	})

	// Uploaded media
	mux.Handle("GET /uploads/", http.StripPrefix("/uploads/",
		http.FileServer(http.Dir(h.Cfg.UploadDir))))

	// Angular SPA with index.html fallback for client-side routes.
	mux.Handle("/", spaHandler(h.Cfg.StaticDir))

	return httpx.Recover(httpx.Logger(httpx.CORS(mux)))
}

func spaHandler(staticDir string) http.Handler {
	fileServer := http.FileServer(http.Dir(staticDir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := filepath.Clean(strings.TrimPrefix(r.URL.Path, "/"))
		if path != "." && !strings.Contains(path, "..") {
			if info, err := os.Stat(filepath.Join(staticDir, path)); err == nil && !info.IsDir() {
				fileServer.ServeHTTP(w, r)
				return
			}
		}
		index := filepath.Join(staticDir, "index.html")
		if _, err := os.Stat(index); err != nil {
			http.Error(w, "frontend build not found — API is running; use `make dev` for the Angular dev server or `make up` for the full stack", http.StatusNotFound)
			return
		}
		http.ServeFile(w, r, index)
	})
}
