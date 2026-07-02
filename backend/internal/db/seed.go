package db

import (
	"context"
	"fmt"
	"log"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"ecommerce/internal/auth"
)

// SeedAdmin upserts the admin account from ADMIN_EMAIL/ADMIN_PASSWORD so
// credential changes in the environment take effect on restart.
func SeedAdmin(ctx context.Context, pool *pgxpool.Pool, email, password string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || password == "" {
		return fmt.Errorf("seed: ADMIN_EMAIL and ADMIN_PASSWORD must be set")
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return fmt.Errorf("seed: hash admin password: %w", err)
	}
	_, err = pool.Exec(ctx,
		`INSERT INTO admins (email, password_hash) VALUES ($1, $2)
		 ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
		email, hash)
	if err != nil {
		return fmt.Errorf("seed: upsert admin: %w", err)
	}
	return nil
}

type demoProduct struct {
	name        string
	description string
	priceCents  int64
	stock       int
	category    string
	featured    bool
	imageSeed   string
	videoURL    string
}

// SeedDemo inserts a small demo catalog when the products table is empty,
// so a fresh install isn't a blank shop.
func SeedDemo(ctx context.Context, pool *pgxpool.Pool, currency string) error {
	var count int
	if err := pool.QueryRow(ctx, `SELECT COUNT(*) FROM products`).Scan(&count); err != nil {
		return fmt.Errorf("seed: count products: %w", err)
	}
	if count > 0 {
		return nil
	}

	categories := []string{"Home & Kitchen", "Electronics", "Apparel"}
	categoryIDs := map[string]int64{}
	for i, name := range categories {
		slug := strings.ToLower(strings.ReplaceAll(strings.Split(name, " &")[0], " ", "-"))
		var id int64
		if err := pool.QueryRow(ctx,
			`INSERT INTO categories (name, slug, position) VALUES ($1, $2, $3)
			 ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
			name, slug, i).Scan(&id); err != nil {
			return fmt.Errorf("seed: category %s: %w", name, err)
		}
		categoryIDs[name] = id
	}

	demo := []demoProduct{
		{"Ceramic Pour-Over Coffee Set", "Hand-glazed ceramic dripper and carafe for a slow, rich brew. Includes a reusable stainless filter.", 4900, 25, "Home & Kitchen", true, "coffee", ""},
		{"Cast Iron Skillet 10\"", "Pre-seasoned cast iron skillet that goes from stovetop to oven. Built to outlast everything else in your kitchen.", 3500, 40, "Home & Kitchen", false, "skillet", ""},
		{"Linen Apron", "Stonewashed linen apron with adjustable neck strap and deep front pockets.", 5800, 18, "Home & Kitchen", false, "apron", ""},
		{"Wireless Earbuds", "Compact true-wireless earbuds with 24-hour battery case, USB-C, and passive noise isolation.", 8900, 60, "Electronics", true, "earbuds", "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4"},
		{"Mechanical Keyboard", "Hot-swappable 75% mechanical keyboard with PBT keycaps and south-facing RGB.", 12900, 15, "Electronics", true, "keyboard", ""},
		{"Smart Desk Lamp", "Warm-to-cool adjustable LED lamp with wireless charging base and memory presets.", 6400, 30, "Electronics", false, "lamp", ""},
		{"Organic Cotton Tee", "Heavyweight 220 gsm organic cotton t-shirt, garment-dyed for a lived-in feel.", 2800, 100, "Apparel", false, "tshirt", ""},
		{"Merino Beanie", "Soft, breathable merino wool beanie — warm without the itch.", 2400, 45, "Apparel", false, "beanie", ""},
		{"Everyday Canvas Tote", "18 oz canvas tote with interior zip pocket and reinforced handles.", 3200, 55, "Apparel", true, "tote", ""},
	}

	for _, p := range demo {
		slug := strings.ToLower(strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(p.name, "\"", ""), ".", ""), " ", "-"))
		var productID int64
		if err := pool.QueryRow(ctx,
			`INSERT INTO products (name, slug, description, price_cents, currency, stock, category_id, active, featured)
			 VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8) RETURNING id`,
			p.name, slug, p.description, p.priceCents, currency, p.stock, categoryIDs[p.category], p.featured).
			Scan(&productID); err != nil {
			return fmt.Errorf("seed: product %s: %w", p.name, err)
		}
		for i := 0; i < 3; i++ {
			url := fmt.Sprintf("https://picsum.photos/seed/%s-%d/900/700", p.imageSeed, i)
			if _, err := pool.Exec(ctx,
				`INSERT INTO product_media (product_id, kind, url, position) VALUES ($1, 'image', $2, $3)`,
				productID, url, i); err != nil {
				return fmt.Errorf("seed: media for %s: %w", p.name, err)
			}
		}
		if p.videoURL != "" {
			if _, err := pool.Exec(ctx,
				`INSERT INTO product_media (product_id, kind, url, position) VALUES ($1, 'video', $2, 3)`,
				productID, p.videoURL); err != nil {
				return fmt.Errorf("seed: video for %s: %w", p.name, err)
			}
		}
	}
	log.Printf("db: seeded demo catalog (%d products)", len(demo))
	return nil
}
