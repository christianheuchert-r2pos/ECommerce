package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestHashAndCheckPassword(t *testing.T) {
	hash, err := HashPassword("s3cret")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	if !CheckPassword(hash, "s3cret") {
		t.Error("correct password rejected")
	}
	if CheckPassword(hash, "wrong") {
		t.Error("wrong password accepted")
	}
}

func TestIssueAndVerifyToken(t *testing.T) {
	token, err := IssueToken("secret", 42, "admin@example.com", time.Hour)
	if err != nil {
		t.Fatalf("IssueToken: %v", err)
	}
	claims, err := VerifyToken("secret", token)
	if err != nil {
		t.Fatalf("VerifyToken: %v", err)
	}
	if claims.AdminID != 42 || claims.Email != "admin@example.com" {
		t.Errorf("claims = %+v, want AdminID 42, Email admin@example.com", claims)
	}
}

func TestVerifyTokenRejectsBadInput(t *testing.T) {
	expired, _ := IssueToken("secret", 1, "a@b.c", -time.Hour)
	otherSecret, _ := IssueToken("other", 1, "a@b.c", time.Hour)
	for name, token := range map[string]string{
		"expired":      expired,
		"wrong secret": otherSecret,
		"garbage":      "not.a.token",
		"empty":        "",
	} {
		if _, err := VerifyToken("secret", token); err == nil {
			t.Errorf("%s token accepted", name)
		}
	}
}

func TestMiddleware(t *testing.T) {
	var gotClaims *Claims
	inner := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotClaims = FromContext(r.Context())
		w.WriteHeader(http.StatusOK)
	})
	handler := Middleware("secret")(inner)

	cases := []struct {
		name       string
		authHeader string
		wantStatus int
	}{
		{"no header", "", http.StatusUnauthorized},
		{"malformed", "Token abc", http.StatusUnauthorized},
		{"bad token", "Bearer nope", http.StatusUnauthorized},
	}
	for _, tc := range cases {
		req := httptest.NewRequest("GET", "/", nil)
		if tc.authHeader != "" {
			req.Header.Set("Authorization", tc.authHeader)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != tc.wantStatus {
			t.Errorf("%s: status = %d, want %d", tc.name, rec.Code, tc.wantStatus)
		}
	}

	token, _ := IssueToken("secret", 7, "a@b.c", time.Hour)
	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("valid token: status = %d, want 200", rec.Code)
	}
	if gotClaims == nil || gotClaims.AdminID != 7 {
		t.Errorf("claims not propagated: %+v", gotClaims)
	}
}
