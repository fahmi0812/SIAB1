package exam

import (
	"math"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"siab1/internal/persistence"
)

func TestCheckStudentAPK(t *testing.T) {
	const (
		stableTok    = "BUILD-20260125120000-ABC123"
		newUpdateTok = "BUILD-20260201120000-XYZ789"
		otherTok     = "BUILD-20260301120000-OTH999"
	)

	t.Run("nil settings returns APK_NOT_CONFIGURED", func(t *testing.T) {
		got := checkStudentAPK(nil, stableTok)
		if got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED, got %v", got)
		}
	})

	t.Run("bypass and browser test allow request without token", func(t *testing.T) {
		for _, tc := range []struct {
			name     string
			settings *persistence.APKSettings
		}{
			{name: "bypass", settings: &persistence.APKSettings{Bypass: true}},
			{name: "browser_test", settings: &persistence.APKSettings{BrowserTest: true}},
		} {
			t.Run(tc.name, func(t *testing.T) {
				if got := checkStudentAPK(tc.settings, ""); got != nil {
					t.Fatalf("expected nil when %s enabled, got %v", tc.name, got)
				}
			})
		}
	})

	t.Run("legacy single token", func(t *testing.T) {
		settings := &persistence.APKSettings{MinimumToken: stableTok}

		if got := checkStudentAPK(settings, "  build-20260125120000-abc123  "); got != nil {
			t.Fatalf("expected matching legacy token to pass, got %v", got)
		}
		if got := checkStudentAPK(settings, ""); got == nil || got["error"] != "APK_TOKEN_MISSING" {
			t.Fatalf("expected APK_TOKEN_MISSING, got %v", got)
		}
		if got := checkStudentAPK(settings, "INVALID-TOKEN"); got == nil || got["error"] != "APK_TOKEN_INVALID_FORMAT" {
			t.Fatalf("expected APK_TOKEN_INVALID_FORMAT, got %v", got)
		}
		if got := checkStudentAPK(settings, "prefix-"+stableTok); got == nil || got["error"] != "APK_TOKEN_INVALID_FORMAT" {
			t.Fatalf("expected anchored format rejection, got %v", got)
		}
		if got := checkStudentAPK(settings, otherTok); got == nil || got["error"] != "APK_VERSION_MISMATCH" {
			t.Fatalf("expected APK_VERSION_MISMATCH, got %v", got)
		}
		if got := checkStudentAPK(&persistence.APKSettings{MinimumToken: ""}, stableTok); got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED for empty config, got %v", got)
		}
	})

	t.Run("TOKENS_V2 stable_enabled true accepts stable and new_update", func(t *testing.T) {
		settings := &persistence.APKSettings{
			MinimumToken: `TOKENS_V2:{"stable":"` + stableTok + `","new_update":"` + newUpdateTok + `","stable_enabled":true}`,
		}

		if got := checkStudentAPK(settings, stableTok); got != nil {
			t.Fatalf("expected stable token to pass, got %v", got)
		}
		if got := checkStudentAPK(settings, newUpdateTok); got != nil {
			t.Fatalf("expected new_update token to pass, got %v", got)
		}
		if got := checkStudentAPK(settings, otherTok); got == nil || got["error"] != "APK_VERSION_MISMATCH" {
			t.Fatalf("expected APK_VERSION_MISMATCH for unknown token, got %v", got)
		}
	})

	t.Run("TOKENS_V2 stable_enabled false rejects stable and accepts new_update", func(t *testing.T) {
		for _, raw := range []string{
			`TOKENS_V2:{"stable":"` + stableTok + `","new_update":"` + newUpdateTok + `","stable_enabled":false}`,
			`TOKENS_V2:{"stable":"` + stableTok + `","new_update":"` + newUpdateTok + `","stable_enabled":"false"}`,
			`TOKENS_V2:{"s":"` + stableTok + `","n":"` + newUpdateTok + `","se":0}`,
			`TOKENS_V2:{"s":"` + stableTok + `","n":"` + newUpdateTok + `","se":"0"}`,
			`TOKENS_V2:{"s":"` + stableTok + `","n":"` + newUpdateTok + `","stable_enabled":null,"se":0}`,
		} {
			settings := &persistence.APKSettings{MinimumToken: raw}

			if got := checkStudentAPK(settings, stableTok); got == nil || got["error"] != "APK_VERSION_MISMATCH" {
				t.Fatalf("expected stable token rejected when disabled (%s), got %v", raw, got)
			}
			if got := checkStudentAPK(settings, newUpdateTok); got != nil {
				t.Fatalf("expected new_update token accepted (%s), got %v", raw, got)
			}
		}

		onlyDisabledStable := &persistence.APKSettings{
			MinimumToken: `TOKENS_V2:{"s":"` + stableTok + `","se":0}`,
		}
		if got := checkStudentAPK(onlyDisabledStable, stableTok); got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED when only disabled stable exists, got %v", got)
		}
	})

	t.Run("TOKENS_V2 stable_enabled null without se defaults to true", func(t *testing.T) {
		settings := &persistence.APKSettings{
			MinimumToken: `TOKENS_V2:{"stable":"` + stableTok + `","new_update":"` + newUpdateTok + `","stable_enabled":null}`,
		}
		if got := checkStudentAPK(settings, stableTok); got != nil {
			t.Fatalf("expected stable token accepted when stable_enabled is null without se, got %v", got)
		}
		if got := checkStudentAPK(settings, newUpdateTok); got != nil {
			t.Fatalf("expected new_update token accepted, got %v", got)
		}
	})
}

func TestCheckStudentSignature(t *testing.T) {
	now := time.Now().Unix()
	validTS := strconv.FormatInt(now, 10)

	newReq := func(sig, ts string) *http.Request {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/signin", nil)
		if sig != "" {
			req.Header.Set("X-App-Signature", sig)
		}
		if ts != "" {
			req.Header.Set("X-App-Timestamp", ts)
		}
		return req
	}

	t.Run("unconfigured settings return APK_NOT_CONFIGURED", func(t *testing.T) {
		if got := checkStudentSignature(nil, newReq("aabb", validTS)); got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED for nil settings, got %v", got)
		}
		if got := checkStudentSignature(&persistence.APKSettings{AllowedSignatures: ""}, newReq("aabb", validTS)); got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED for empty signatures, got %v", got)
		}
		if got := checkStudentSignature(&persistence.APKSettings{AllowedSignatures: `SIGS_V2:{"stable":[],"new_update":[]}`}, newReq("aabb", validTS)); got == nil || got["error"] != "APK_NOT_CONFIGURED" {
			t.Fatalf("expected APK_NOT_CONFIGURED for empty SIGS_V2, got %v", got)
		}
	})

	t.Run("legacy comma-separated signatures", func(t *testing.T) {
		settings := &persistence.APKSettings{
			AllowedSignatures: "AA:BB:CC:DD, 11223344",
		}
		if got := checkStudentSignature(settings, newReq("aa:bb:cc:dd", validTS)); got != nil {
			t.Fatalf("expected first legacy signature to pass, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("11:22:33:44", validTS)); got != nil {
			t.Fatalf("expected second legacy signature with colons to pass, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("deadbeef", validTS)); got == nil || got["error"] != "INVALID_APP_SIGNATURE" {
			t.Fatalf("expected INVALID_APP_SIGNATURE, got %v", got)
		}
	})

	t.Run("SIGS_V2 dual-profile signatures", func(t *testing.T) {
		settings := &persistence.APKSettings{
			AllowedSignatures: `SIGS_V2:{"stable":["AA:BB:CC:11"],"new_update":["DD:EE:FF:22"]}`,
		}
		if got := checkStudentSignature(settings, newReq("AABBCC11", validTS)); got != nil {
			t.Fatalf("expected stable signature (uppercase) to pass, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("dd:ee:ff:22", validTS)); got != nil {
			t.Fatalf("expected new_update signature (with colons) to pass, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("99:88:77:66", validTS)); got == nil || got["error"] != "INVALID_APP_SIGNATURE" {
			t.Fatalf("expected INVALID_APP_SIGNATURE for unknown signature, got %v", got)
		}
	})

	t.Run("timestamp validation", func(t *testing.T) {
		settings := &persistence.APKSettings{
			AllowedSignatures: `SIGS_V2:{"stable":["aabbcc11"],"new_update":[]}`,
		}

		if got := checkStudentSignature(settings, newReq("aabbcc11", "")); got == nil || got["error"] != "SECURITY_HEADERS_MISSING" {
			t.Fatalf("expected SECURITY_HEADERS_MISSING for empty timestamp, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("", validTS)); got == nil || got["error"] != "SECURITY_HEADERS_MISSING" {
			t.Fatalf("expected SECURITY_HEADERS_MISSING for empty signature, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", "not-an-int")); got == nil || got["error"] != "INVALID_SECURITY_TIMESTAMP" {
			t.Fatalf("expected INVALID_SECURITY_TIMESTAMP, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", strconv.FormatInt(now-3601, 10))); got == nil || got["error"] != "REQUEST_EXPIRED" {
			t.Fatalf("expected REQUEST_EXPIRED for old timestamp, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", strconv.FormatInt(now+3601, 10))); got == nil || got["error"] != "REQUEST_EXPIRED" {
			t.Fatalf("expected REQUEST_EXPIRED for far-future timestamp, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", strconv.FormatInt(math.MinInt64, 10))); got == nil || got["error"] != "REQUEST_EXPIRED" {
			t.Fatalf("expected REQUEST_EXPIRED for MinInt64 timestamp without overflow, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", strconv.FormatInt(now-3590, 10))); got != nil {
			t.Fatalf("expected timestamp within -3600s window to pass, got %v", got)
		}
		if got := checkStudentSignature(settings, newReq("aabbcc11", strconv.FormatInt(now+3590, 10))); got != nil {
			t.Fatalf("expected timestamp within +3600s window to pass, got %v", got)
		}
	})
}
