package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestRateLimiterMiddleware(t *testing.T) {
	gin.SetMode(gin.TestMode)

	currentTime := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	rl := NewRateLimiter(3, time.Minute)
	defer rl.Stop()
	rl.now = func() time.Time { return currentTime }

	r := gin.New()
	r.POST("/login", rl.Middleware(), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	// 3 permintaan pertama dari IP A harus lolos
	for i := 0; i < 3; i++ {
		req := httptest.NewRequest(http.MethodPost, "/login", nil)
		req.RemoteAddr = "203.0.113.10:12345"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("attempt %d: expected 200, got %d", i+1, w.Code)
		}
	}

	// Permintaan ke-4 dari IP A harus ditolak 429 + Retry-After
	currentTime = currentTime.Add(15 * time.Second)
	reqBlocked := httptest.NewRequest(http.MethodPost, "/login", nil)
	reqBlocked.RemoteAddr = "203.0.113.10:12346"
	wBlocked := httptest.NewRecorder()
	r.ServeHTTP(wBlocked, reqBlocked)

	if wBlocked.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 Too Many Requests, got %d", wBlocked.Code)
	}
	retryHeader := wBlocked.Header().Get("Retry-After")
	retrySecs, err := strconv.Atoi(retryHeader)
	if err != nil || retrySecs != 45 {
		t.Fatalf("expected Retry-After=45, got %q (err=%v)", retryHeader, err)
	}

	var body map[string]any
	if err := json.Unmarshal(wBlocked.Body.Bytes(), &body); err != nil {
		t.Fatalf("failed to decode 429 JSON: %v", err)
	}
	if _, ok := body["error"].(string); !ok {
		t.Fatalf("expected Indonesian error message in body, got %v", body)
	}

	// IP B tidak terpengaruh limit IP A
	reqOtherIP := httptest.NewRequest(http.MethodPost, "/login", nil)
	reqOtherIP.RemoteAddr = "198.51.100.77:5555"
	wOtherIP := httptest.NewRecorder()
	r.ServeHTTP(wOtherIP, reqOtherIP)
	if wOtherIP.Code != http.StatusOK {
		t.Fatalf("expected IP B to pass with 200, got %d", wOtherIP.Code)
	}

	// Setelah melewati window 1 menit, IP A kembali diizinkan & Cleanup menghapus entri kadaluwarsa
	currentTime = currentTime.Add(50 * time.Second)
	rl.Cleanup()
	if _, exists := rl.entries["203.0.113.10"]; exists {
		t.Fatalf("expected expired entry for IP A to be cleaned up")
	}

	reqAfterWindow := httptest.NewRequest(http.MethodPost, "/login", nil)
	reqAfterWindow.RemoteAddr = "203.0.113.10:12347"
	wAfterWindow := httptest.NewRecorder()
	r.ServeHTTP(wAfterWindow, reqAfterWindow)
	if wAfterWindow.Code != http.StatusOK {
		t.Fatalf("expected IP A to pass after window reset, got %d", wAfterWindow.Code)
	}
}
