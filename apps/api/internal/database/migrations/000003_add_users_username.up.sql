-- Tambah kolom username opsional pada tabel users (mendukung login via email atau username)
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS username VARCHAR(100);

-- Unique index case-insensitive untuk username yang terisi
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
    ON users (LOWER(username))
    WHERE username IS NOT NULL;

-- Backfill aman untuk akun admin bawaan jika belum memiliki username dan belum dipakai user lain
UPDATE users
SET username = 'admin'
WHERE LOWER(email) = 'admin@progshol.local'
  AND username IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM users WHERE LOWER(username) = 'admin'
  );
