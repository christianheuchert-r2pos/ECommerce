package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"ecommerce/internal/httpx"
	"ecommerce/internal/models"
)

const maxUploadBytes = 50 << 20 // 50 MB

// extKind maps allowed upload extensions to their media kind.
var extKind = map[string]string{
	".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image", ".gif": "image",
	".mp4": "video", ".webm": "video", ".mov": "video",
}

// AdminAddMedia handles POST /api/admin/products/{id}/media.
// Multipart requests upload a file; JSON requests add an external URL:
// {"url": "...", "kind": "image"|"video"}.
func (h *Handler) AdminAddMedia(w http.ResponseWriter, r *http.Request) {
	productID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid product id")
		return
	}
	var exists bool
	if err := h.Pool.QueryRow(r.Context(),
		`SELECT EXISTS(SELECT 1 FROM products WHERE id = $1)`, productID).Scan(&exists); err != nil || !exists {
		httpx.Error(w, http.StatusNotFound, "product not found")
		return
	}

	var url, kind string
	if strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		url, kind, err = h.saveUpload(w, r)
		if err != nil {
			httpx.Error(w, http.StatusBadRequest, err.Error())
			return
		}
	} else {
		var req struct {
			URL  string `json:"url"`
			Kind string `json:"kind"`
		}
		if err := httpx.Decode(r, &req); err != nil {
			httpx.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		req.URL = strings.TrimSpace(req.URL)
		if req.URL == "" || (!strings.HasPrefix(req.URL, "http://") && !strings.HasPrefix(req.URL, "https://")) {
			httpx.Error(w, http.StatusBadRequest, "url must start with http:// or https://")
			return
		}
		if req.Kind != "image" && req.Kind != "video" {
			httpx.Error(w, http.StatusBadRequest, `kind must be "image" or "video"`)
			return
		}
		url, kind = req.URL, req.Kind
	}

	var media models.Media
	err = h.Pool.QueryRow(r.Context(),
		`INSERT INTO product_media (product_id, kind, url, position)
		 VALUES ($1, $2, $3,
		         COALESCE((SELECT MAX(position) + 1 FROM product_media WHERE product_id = $1), 0))
		 RETURNING id, product_id, kind, url, position`,
		productID, kind, url).
		Scan(&media.ID, &media.ProductID, &media.Kind, &media.URL, &media.Position)
	if err != nil {
		h.removeUploadedFile(url)
		httpx.Error(w, http.StatusInternalServerError, "failed to save media")
		return
	}
	httpx.JSON(w, http.StatusCreated, media)
}

// saveUpload stores the multipart "file" field in the upload dir under a
// random name and returns its public URL and kind.
func (h *Handler) saveUpload(w http.ResponseWriter, r *http.Request) (url, kind string, err error) {
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes)
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		return "", "", errors.New("upload too large or malformed (max 50 MB)")
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		return "", "", errors.New(`missing "file" field`)
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(header.Filename))
	kind, ok := extKind[ext]
	if !ok {
		return "", "", errors.New("unsupported file type (use jpg, png, webp, gif, mp4, webm, mov)")
	}

	if err := os.MkdirAll(h.Cfg.UploadDir, 0o755); err != nil {
		return "", "", errors.New("upload storage unavailable")
	}
	nameBytes := make([]byte, 12)
	_, _ = rand.Read(nameBytes)
	name := hex.EncodeToString(nameBytes) + ext
	dst, err := os.Create(filepath.Join(h.Cfg.UploadDir, name))
	if err != nil {
		return "", "", errors.New("upload storage unavailable")
	}
	defer dst.Close()
	if _, err := io.Copy(dst, file); err != nil {
		_ = os.Remove(dst.Name())
		return "", "", errors.New("failed to store upload")
	}
	return "/uploads/" + name, kind, nil
}

// AdminReorderMedia handles PUT /api/admin/products/{id}/media/order with
// {"mediaIds": [3, 1, 2]} setting positions to array order.
func (h *Handler) AdminReorderMedia(w http.ResponseWriter, r *http.Request) {
	productID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid product id")
		return
	}
	var req struct {
		MediaIDs []int64 `json:"mediaIds"`
	}
	if err := httpx.Decode(r, &req); err != nil {
		httpx.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to reorder media")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	for position, mediaID := range req.MediaIDs {
		if _, err := tx.Exec(r.Context(),
			`UPDATE product_media SET position = $1 WHERE id = $2 AND product_id = $3`,
			position, mediaID, productID); err != nil {
			httpx.Error(w, http.StatusInternalServerError, "failed to reorder media")
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to reorder media")
		return
	}
	media, err := h.loadMedia(r.Context(), productID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to load media")
		return
	}
	httpx.JSON(w, http.StatusOK, media)
}

// AdminDeleteMedia handles DELETE /api/admin/media/{id}
func (h *Handler) AdminDeleteMedia(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "invalid media id")
		return
	}
	var url string
	err = h.Pool.QueryRow(r.Context(),
		`DELETE FROM product_media WHERE id = $1 RETURNING url`, id).Scan(&url)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "media not found")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "failed to delete media")
		return
	}
	h.removeUploadedFile(url)
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}
