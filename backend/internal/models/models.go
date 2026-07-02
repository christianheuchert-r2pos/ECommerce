package models

import "time"

type Category struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Slug     string `json:"slug"`
	Position int    `json:"position"`
}

type Media struct {
	ID        int64  `json:"id"`
	ProductID int64  `json:"productId"`
	Kind      string `json:"kind"` // "image" or "video"
	URL       string `json:"url"`
	Position  int    `json:"position"`
}

type Product struct {
	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description string    `json:"description"`
	PriceCents  int64     `json:"priceCents"`
	Currency    string    `json:"currency"`
	Stock       int       `json:"stock"`
	CategoryID  *int64    `json:"categoryId"`
	Active      bool      `json:"active"`
	Featured    bool      `json:"featured"`
	Thumbnail   *string   `json:"thumbnail,omitempty"`
	Media       []Media   `json:"media,omitempty"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type OrderItem struct {
	ID         int64  `json:"id"`
	ProductID  *int64 `json:"productId"`
	Name       string `json:"name"`
	PriceCents int64  `json:"priceCents"`
	Quantity   int    `json:"quantity"`
}

// Order statuses.
const (
	OrderPending   = "pending"
	OrderPaid      = "paid"
	OrderFailed    = "failed"
	OrderShipped   = "shipped"
	OrderCancelled = "cancelled"
)

type Order struct {
	ID              int64       `json:"id"`
	Token           string      `json:"token"`
	Email           string      `json:"email"`
	Name            string      `json:"name"`
	AddressLine1    string      `json:"addressLine1"`
	AddressLine2    string      `json:"addressLine2"`
	City            string      `json:"city"`
	PostalCode      string      `json:"postalCode"`
	Country         string      `json:"country"`
	TotalCents      int64       `json:"totalCents"`
	Currency        string      `json:"currency"`
	Status          string      `json:"status"`
	StripeSessionID *string     `json:"-"`
	Items           []OrderItem `json:"items,omitempty"`
	CreatedAt       time.Time   `json:"createdAt"`
	UpdatedAt       time.Time   `json:"updatedAt"`
}

type Admin struct {
	ID    int64  `json:"id"`
	Email string `json:"email"`
}
