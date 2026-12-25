package middleware

import (
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// RateLimiter adalah in-memory sliding-window rate limiter yang thread-safe
// dengan pembersihan periodik untuk entri IP yang sudah kedaluwarsa.
type RateLimiter struct {
	mu       sync.Mutex
	limit    int
	window   time.Duration
	now      func() time.Time
	entries  map[string][]time.Time
	stopOnce sync.Once
	stopCh   chan struct{}
}

// NewRateLimiter membuat rate limiter baru dengan batas `limit` permintaan per `window`.
func NewRateLimiter(limit int, window time.Duration) *RateLimiter {
	if limit <= 0 {
		limit = 10
	}
	if window <= 0 {
		window = time.Minute
	}

	rl := &RateLimiter{
		limit:   limit,
		window:  window,
		now:     time.Now,
		entries: make(map[string][]time.Time),
		stopCh:  make(chan struct{}),
	}

	cleanupInterval := window
	if cleanupInterval < time.Minute {
		cleanupInterval = time.Minute
	}
	go rl.cleanupLoop(cleanupInterval)

	return rl
}

func (rl *RateLimiter) cleanupLoop(interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			rl.Cleanup()
		case <-rl.stopCh:
			return
		}
	}
}

// Stop menghentikan goroutine pembersihan periodik.
func (rl *RateLimiter) Stop() {
	rl.stopOnce.Do(func() {
		close(rl.stopCh)
	})
}

// Cleanup menghapus entri IP yang sudah tidak memiliki timestamp aktif dalam window.
func (rl *RateLimiter) Cleanup() {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	cutoff := rl.now().Add(-rl.window)
	for key, timestamps := range rl.entries {
		valid := filterValidTimestamps(timestamps, cutoff)
		if len(valid) == 0 {
			delete(rl.entries, key)
		} else {
			rl.entries[key] = valid
		}
	}
}

// Allow mengecek apakah key (misal IP klien) masih berada dalam kuota window aktif.
// Jika ditolak, mengembalikan durasi tunggu hingga slot berikutnya tersedia.
func (rl *RateLimiter) Allow(key string) (bool, time.Duration) {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	current := rl.now()
	cutoff := current.Add(-rl.window)

	valid := filterValidTimestamps(rl.entries[key], cutoff)
	if len(valid) >= rl.limit {
		rl.entries[key] = valid
		retryAfter := valid[0].Add(rl.window).Sub(current)
		if retryAfter < 0 {
			retryAfter = 0
		}
		return false, retryAfter
	}

	valid = append(valid, current)
	rl.entries[key] = valid
	return true, 0
}

// Middleware mengembalikan Gin handler yang membatasi permintaan per IP klien.
func (rl *RateLimiter) Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		key := c.ClientIP()
		if key == "" {
			key = "unknown"
		}

		allowed, retryAfter := rl.Allow(key)
		if !allowed {
			retrySeconds := int(math.Ceil(retryAfter.Seconds()))
			if retrySeconds < 1 {
				retrySeconds = 1
			}
			c.Header("Retry-After", strconv.Itoa(retrySeconds))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":               "Terlalu banyak percobaan login. Silakan tunggu beberapa saat sebelum mencoba lagi.",
				"retry_after_seconds": retrySeconds,
			})
			return
		}

		c.Next()
	}
}

func filterValidTimestamps(timestamps []time.Time, cutoff time.Time) []time.Time {
	if len(timestamps) == 0 {
		return nil
	}
	idx := 0
	for _, ts := range timestamps {
		if ts.After(cutoff) {
			timestamps[idx] = ts
			idx++
		}
	}
	if idx == 0 {
		return nil
	}
	return timestamps[:idx]
}
