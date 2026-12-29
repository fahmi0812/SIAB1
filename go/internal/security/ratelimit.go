package security

import (
	"encoding/json"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"

	"siab1/internal/auth"
)

const (
	defaultMaxKeys       = 50000
	defaultSweepInterval = 30 * time.Second
)

// DefaultTrustedProxyCIDRs covers loopback and RFC1918 Docker/private proxy networks.
var DefaultTrustedProxyCIDRs = []string{
	"127.0.0.1/32",
	"::1/128",
	"10.0.0.0/8",
	"172.16.0.0/12",
	"192.168.0.0/16",
}

// RateLimitConfig configures the in-memory sliding-window rate limiter.
type RateLimitConfig struct {
	Window         time.Duration
	MaxRead        int
	MaxWrite       int
	MaxLogin       int
	MaxKeys        int
	SweepInterval  time.Duration
	TrustedProxies []string
	JWTSecret      string
}

type rateLimiter struct {
	mu             sync.Mutex
	window         time.Duration
	maxRead        int
	maxWrite       int
	maxLogin       int
	maxKeys        int
	sweepInterval  time.Duration
	lastSweep      time.Time
	trustedProxies []netip.Prefix
	jwtSecret      string
	hits           map[string][]time.Time
}

// RateLimit wraps next with default rate limiting settings.
func RateLimit(next http.Handler) http.Handler {
	return RateLimitWithConfig(RateLimitConfig{})(next)
}

// RateLimitWithConfig returns middleware enforcing bounded per-principal rate limits.
func RateLimitWithConfig(cfg RateLimitConfig) func(http.Handler) http.Handler {
	rl := newRateLimiter(cfg)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key, limit := rl.keyAndLimit(r)
			if !rl.allow(key, limit, time.Now()) {
				w.Header().Set("Retry-After", "60")
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusTooManyRequests)
				_ = json.NewEncoder(w).Encode(map[string]any{
					"detail":      "Terlalu banyak request. Coba lagi dalam beberapa menit.",
					"retry_after": 60,
				})
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func newRateLimiter(cfg RateLimitConfig) *rateLimiter {
	window := cfg.Window
	if window <= 0 {
		window = time.Minute
	}
	maxRead := cfg.MaxRead
	if maxRead <= 0 {
		maxRead = 1000
	}
	maxWrite := cfg.MaxWrite
	if maxWrite <= 0 {
		maxWrite = 300
	}
	maxLogin := cfg.MaxLogin
	if maxLogin <= 0 {
		maxLogin = 2000
	}
	maxKeys := cfg.MaxKeys
	if maxKeys <= 0 {
		maxKeys = defaultMaxKeys
	}
	sweepInterval := cfg.SweepInterval
	if sweepInterval <= 0 {
		sweepInterval = defaultSweepInterval
	}
	cidrs := cfg.TrustedProxies
	if cidrs == nil {
		cidrs = DefaultTrustedProxyCIDRs
	}
	return &rateLimiter{
		window:         window,
		maxRead:        maxRead,
		maxWrite:       maxWrite,
		maxLogin:       maxLogin,
		maxKeys:        maxKeys,
		sweepInterval:  sweepInterval,
		lastSweep:      time.Now(),
		trustedProxies: parseTrustedProxies(cidrs),
		jwtSecret:      strings.TrimSpace(cfg.JWTSecret),
		hits:           make(map[string][]time.Time),
	}
}

func parseTrustedProxies(cidrs []string) []netip.Prefix {
	out := make([]netip.Prefix, 0, len(cidrs))
	for _, raw := range cidrs {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		if p, err := netip.ParsePrefix(raw); err == nil {
			out = append(out, p)
			continue
		}
		if addr, err := netip.ParseAddr(raw); err == nil {
			bits := 32
			if addr.Is6() {
				bits = 128
			}
			out = append(out, netip.PrefixFrom(addr, bits))
		}
	}
	return out
}

func (rl *rateLimiter) isTrustedProxy(ipStr string) bool {
	addr, err := netip.ParseAddr(strings.TrimSpace(ipStr))
	if err != nil {
		return false
	}
	addr = addr.Unmap()
	for _, p := range rl.trustedProxies {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}

func (rl *rateLimiter) keyAndLimit(r *http.Request) (string, int) {
	path := r.URL.Path
	bucket := "read"
	limit := rl.maxRead

	isWrite := r.Method == http.MethodPost || r.Method == http.MethodPut || r.Method == http.MethodPatch || r.Method == http.MethodDelete
	if isWrite {
		bucket = "write"
		limit = rl.maxWrite
		if isLoginPath(path) {
			bucket = "login"
			limit = rl.maxLogin
		}
	}

	// For authenticated non-login routes, key by verified user ID so students behind
	// a single school NAT do not collide on one IP bucket.
	if bucket != "login" && rl.jwtSecret != "" {
		if principal := rl.authenticatedPrincipal(r); principal != "" {
			return "user:" + principal + ":" + bucket, limit
		}
	}

	ip := rl.clientIP(r)
	return "ip:" + ip + ":" + bucket, limit
}

func isLoginPath(path string) bool {
	if strings.HasPrefix(path, "/api/auth/login") || strings.HasPrefix(path, "/api/auth/signin") {
		return true
	}
	return strings.HasSuffix(path, "/auth/login") || strings.HasSuffix(path, "/auth/signin")
}

func extractToken(r *http.Request) string {
	if hdr := strings.TrimSpace(r.Header.Get("Authorization")); hdr != "" {
		if len(hdr) > 7 && strings.EqualFold(hdr[:7], "Bearer ") {
			return strings.TrimSpace(hdr[7:])
		}
	}
	if c, err := r.Cookie("access_token"); err == nil && strings.TrimSpace(c.Value) != "" {
		return strings.TrimSpace(c.Value)
	}
	return ""
}

func (rl *rateLimiter) authenticatedPrincipal(r *http.Request) string {
	token := extractToken(r)
	if token == "" {
		return ""
	}
	claims, err := auth.Parse(rl.jwtSecret, token)
	if err != nil || claims == nil {
		return ""
	}
	sub := strings.TrimSpace(claims.Sub)
	if sub == "" {
		return ""
	}
	return sub
}

func (rl *rateLimiter) allow(key string, limit int, now time.Time) bool {
	cutoff := now.Add(-rl.window)
	rl.mu.Lock()
	defer rl.mu.Unlock()

	if now.Sub(rl.lastSweep) >= rl.sweepInterval || len(rl.hits) >= rl.maxKeys {
		rl.sweepLocked(cutoff)
		rl.lastSweep = now
	}

	q := rl.hits[key]
	i := 0
	for i < len(q) && q[i].Before(cutoff) {
		i++
	}
	if i > 0 {
		q = q[i:]
	}
	if len(q) == 0 && len(rl.hits) >= rl.maxKeys {
		// Evict one oldest-activity key to guarantee bounded memory.
		rl.evictOldestLocked()
	}
	if len(q) >= limit {
		rl.hits[key] = q
		return false
	}
	rl.hits[key] = append(q, now)
	return true
}

func (rl *rateLimiter) sweepLocked(cutoff time.Time) {
	for k, q := range rl.hits {
		if len(q) == 0 || q[len(q)-1].Before(cutoff) {
			delete(rl.hits, k)
		}
	}
}

func (rl *rateLimiter) evictOldestLocked() {
	var oldestKey string
	var oldestTime time.Time
	first := true
	for k, q := range rl.hits {
		var t time.Time
		if len(q) > 0 {
			t = q[len(q)-1]
		}
		if first || t.Before(oldestTime) {
			oldestKey = k
			oldestTime = t
			first = false
		}
	}
	if !first {
		delete(rl.hits, oldestKey)
	}
}

func (rl *rateLimiter) clientIP(r *http.Request) string {
	peerIP := peerHost(r.RemoteAddr)
	if !rl.isTrustedProxy(peerIP) {
		return peerIP
	}

	// Only trust proxy headers when the direct socket peer is a configured trusted proxy.
	// Never trust Cloudflare-specific headers (retired).
	if realIP := strings.TrimSpace(r.Header.Get("X-Real-IP")); realIP != "" {
		if addr, err := netip.ParseAddr(realIP); err == nil {
			return addr.Unmap().String()
		}
	}

	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		// Walk from right to left to find the first untrusted client hop.
		for i := len(parts) - 1; i >= 0; i-- {
			candidate := strings.TrimSpace(parts[i])
			if addr, err := netip.ParseAddr(candidate); err == nil {
				ip := addr.Unmap().String()
				if !rl.isTrustedProxy(ip) {
					return ip
				}
			}
		}
		// Fallback to leftmost valid IP if all hops are private/trusted.
		for _, p := range parts {
			candidate := strings.TrimSpace(p)
			if addr, err := netip.ParseAddr(candidate); err == nil {
				return addr.Unmap().String()
			}
		}
	}

	return peerIP
}

func peerHost(remoteAddr string) string {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		return strings.TrimSpace(remoteAddr)
	}
	return strings.TrimSpace(host)
}
