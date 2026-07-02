// Package handlers implements all HTTP endpoints of the shop API.
package handlers

import (
	"context"
	"crypto/rand"
	"encoding/hex"

	"github.com/jackc/pgx/v5/pgxpool"

	"ecommerce/internal/config"
	"ecommerce/internal/models"
	"ecommerce/internal/payments"
)

// Handler bundles the dependencies shared by all endpoints.
type Handler struct {
	Pool     *pgxpool.Pool
	Cfg      config.Config
	Payments payments.Provider
}

func New(pool *pgxpool.Pool, cfg config.Config, provider payments.Provider) *Handler {
	return &Handler{Pool: pool, Cfg: cfg, Payments: provider}
}

// randomToken returns 32 hex chars of cryptographic randomness.
func randomToken() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand failing is unrecoverable
	}
	return hex.EncodeToString(b)
}

const productColumns = `p.id, p.name, p.slug, p.description, p.price_cents, p.currency, p.stock,
	p.category_id, p.active, p.featured, p.created_at, p.updated_at,
	(SELECT m.url FROM product_media m
	  WHERE m.product_id = p.id AND m.kind = 'image'
	  ORDER BY m.position, m.id LIMIT 1) AS thumbnail`

type productRow interface {
	Scan(dest ...any) error
}

func scanProduct(row productRow) (models.Product, error) {
	var p models.Product
	err := row.Scan(&p.ID, &p.Name, &p.Slug, &p.Description, &p.PriceCents, &p.Currency, &p.Stock,
		&p.CategoryID, &p.Active, &p.Featured, &p.CreatedAt, &p.UpdatedAt, &p.Thumbnail)
	return p, err
}

func (h *Handler) loadMedia(ctx context.Context, productID int64) ([]models.Media, error) {
	rows, err := h.Pool.Query(ctx,
		`SELECT id, product_id, kind, url, position FROM product_media
		 WHERE product_id = $1 ORDER BY position, id`, productID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	media := []models.Media{}
	for rows.Next() {
		var m models.Media
		if err := rows.Scan(&m.ID, &m.ProductID, &m.Kind, &m.URL, &m.Position); err != nil {
			return nil, err
		}
		media = append(media, m)
	}
	return media, rows.Err()
}
