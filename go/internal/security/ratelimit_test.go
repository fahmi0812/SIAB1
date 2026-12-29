package security

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"siab1/internal/auth"
)

func TestClientIPIgnoresSpoofedHeadersFromUntrustedPeer(t *testing.T) {
	rl := newRateLimiter(RateLimitConfig{
		TrustedProxies: []string{"127.0.0.1/32"},
	})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	req.RemoteAddr = "203.0.113.55:44123"
	req.Header.Set("X-Forwarded-For", "198.51.100.1")
	req.Header.Set("X-Real-IP", "198.51.100.2")
	req.Header.Set("CF-Connecting-IP", "198.51.100.3")

	if got := rl.clientIP(req); got != "203.0.113.55" {
		t.Fatalf("expected untrusted peer IP 203.0.113.55, got %q", got)
	}
}

func TestClientIPTrustsConfiguredProxyAndIgnoresCFHeader(t *testing.T) {
	rl := newRateLimiter(RateLimitConfig{
		TrustedProxies: []string{"127.0.0.1/32", "172.28.0.0/24"},
	})

	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	req.RemoteAddr = "172.28.0.10:50000"
	req.Header.Set("X-Forwarded-For", "198.51.100.9, 203.0.113.77, 172.28.0.2")
	req.Header.Set("CF-Connecting-IP", "198.51.100.99")

	if got := rl.clientIP(req); got != "203.0.113.77" {
		t.Fatalf("expected right-most untrusted hop 203.0.113.77, got %q", got)
	}

	req2 := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	req2.RemoteAddr = "127.0.0.1:50000"
	req2.Header.Set("CF-Connecting-IP", "198.51.100.99")
	if got := rl.clientIP(req2); got != "127.0.0.1" {
		t.Fatalf("expected CF-Connecting-IP to be ignored, got %q", got)
	}
}

func TestAuthenticatedStudentsBehindSameNATDoNotCollide(t *testing.T) {
	const secret = "test-jwt-secret-nat-isolation"
	tokA, err := auth.SignUser(secret, 101, "siswa101", "student", "Siswa A", "XII-1", true)
	if err != nil {
		t.Fatal(err)
	}
	tokB, err := auth.SignUser(secret, 102, "siswa102", "student", "Siswa B", "XII-1", true)
	if err != nil {
		t.Fatal(err)
	}

	h := RateLimitWithConfig(RateLimitConfig{
		Window:         time.Minute,
		MaxWrite:       2,
		TrustedProxies: []string{"127.0.0.1/32"},
		JWTSecret:      secret,
	})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	doReq := func(tok string) int {
		req := httptest.NewRequest(http.MethodPost, "/api/exams/auto-save", nil)
		req.RemoteAddr = "127.0.0.1:54321"
		req.Header.Set("X-Real-IP", "103.10.20.30") // shared school NAT IP
		req.Header.Set("Authorization", "Bearer "+tok)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}

	// Student A hits limit of 2; 3rd request is 429
	firstCode := doReq(tokA)
	secondCode := doReq(tokA)
	if firstCode != http.StatusOK || secondCode != http.StatusOK {
		t.Fatal("student A first two requests should pass")
	}
	if code := doReq(tokA); code != http.StatusTooManyRequests {
		t.Fatalf("student A 3rd request expected 429, got %d", code)
	}

	// Student B behind same NAT IP still has full quota
	if code := doReq(tokB); code != http.StatusOK {
		t.Fatalf("student B behind same NAT should not be blocked, got %d", code)
	}
}

func TestRateLimiterEvictsStaleKeysAndBoundsMemory(t *testing.T) {
	rl := newRateLimiter(RateLimitConfig{
		Window:        time.Second,
		MaxRead:       5,
		MaxKeys:       3,
		SweepInterval: 500 * time.Millisecond,
	})

	t0 := time.Now()
	for i := 0; i < 10; i++ {
		rl.allow(fmt.Sprintf("ip:10.0.0.%d:read", i), 5, t0)
	}
	if len(rl.hits) > 3 {
		t.Fatalf("expected map size bounded to <=3, got %d", len(rl.hits))
	}

	// Advance past window; sweep should clear stale keys
	t1 := t0.Add(2 * time.Second)
	rl.allow("ip:10.0.0.99:read", 5, t1)
	if len(rl.hits) != 1 {
		t.Fatalf("expected stale keys evicted leaving 1 key, got %d", len(rl.hits))
	}
}
