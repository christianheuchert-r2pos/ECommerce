package handlers

import "testing"

func TestSlugify(t *testing.T) {
	cases := map[string]string{
		"Blue Mug!":            "blue-mug",
		"  Fancy   Lamp  ":     "fancy-lamp",
		"Café au Lait":         "café-au-lait",
		"100% Cotton T-Shirt":  "100-cotton-t-shirt",
		"---":                  "item",
		"":                     "item",
		"UPPER lower 42":       "upper-lower-42",
		"dots.and/slashes\\ok": "dots-and-slashes-ok",
	}
	for input, want := range cases {
		if got := Slugify(input); got != want {
			t.Errorf("Slugify(%q) = %q, want %q", input, got, want)
		}
	}
}
