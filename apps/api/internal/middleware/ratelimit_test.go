package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRateLimiterMiddleware_TenPerMinuteLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)

	currentTime := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	rl := NewRateLimiter(10, time.Minute)
	defer rl.Stop()
	rl.now = func() time.Time { return currentTime }

	r := gin.New()
	r.POST("/api/v1/auth/login", rl.Middleware(), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})

	// Percobaan 1 s.d. 10 dari IP A harus lolos
	for i := 1; i <= 10; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
		req.RemoteAddr = "203.0.113.10:12345"
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		require.Equal(t, http.StatusOK, w.Code, "percobaan ke-%d seharusnya lolos", i)
	}

	// Percobaan ke-11 dalam window 1 menit harus ditolak 429 + Retry-After
	currentTime = currentTime.Add(15 * time.Second)
	reqBlocked := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	reqBlocked.RemoteAddr = "203.0.113.10:12346"
	wBlocked := httptest.NewRecorder()
	r.ServeHTTP(wBlocked, reqBlocked)

	require.Equal(t, http.StatusTooManyRequests, wBlocked.Code)

	retryHeader := wBlocked.Header().Get("Retry-After")
	retrySecs, err := strconv.Atoi(retryHeader)
	require.NoError(t, err)
	assert.Equal(t, 45, retrySecs)

	var body map[string]any
	require.NoError(t, json.Unmarshal(wBlocked.Body.Bytes(), &body))
	assert.NotEmpty(t, body["error"])
	assert.Equal(t, float64(45), body["retry_after_seconds"])

	// IP B tidak terpengaruh limit IP A
	reqOtherIP := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	reqOtherIP.RemoteAddr = "198.51.100.77:5555"
	wOtherIP := httptest.NewRecorder()
	r.ServeHTTP(wOtherIP, reqOtherIP)
	assert.Equal(t, http.StatusOK, wOtherIP.Code)

	// Setelah melewati window 1 menit, Cleanup menghapus entri kedaluwarsa & IP A kembali lolos
	currentTime = currentTime.Add(50 * time.Second)
	rl.Cleanup()
	_, exists := rl.entries["203.0.113.10"]
	assert.False(t, exists, "entri IP A yang kedaluwarsa harus dihapus Cleanup")

	reqAfterWindow := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	reqAfterWindow.RemoteAddr = "203.0.113.10:12347"
	wAfterWindow := httptest.NewRecorder()
	r.ServeHTTP(wAfterWindow, reqAfterWindow)
	assert.Equal(t, http.StatusOK, wAfterWindow.Code)
}

func TestRateLimiterDefaultsAndConcurrency(t *testing.T) {
	// Limit <= 0 fallback ke default 10/menit
	rl := NewRateLimiter(0, 0)
	defer rl.Stop()
	assert.Equal(t, 10, rl.limit)
	assert.Equal(t, time.Minute, rl.window)

	const totalWorkers = 25
	var allowedCount atomic.Int32
	var blockedCount atomic.Int32

	var wg sync.WaitGroup
	wg.Add(totalWorkers)
	for i := 0; i < totalWorkers; i++ {
		go func() {
			defer wg.Done()
			allowed, retryAfter := rl.Allow("192.0.2.50")
			if allowed {
				allowedCount.Add(1)
			} else {
				assert.GreaterOrEqual(t, retryAfter, time.Duration(0))
				blockedCount.Add(1)
			}
		}()
	}
	wg.Wait()

	assert.Equal(t, int32(10), allowedCount.Load())
	assert.Equal(t, int32(totalWorkers-10), blockedCount.Load())
}
