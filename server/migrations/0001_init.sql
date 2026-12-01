-- Googleアカウント（sub は Google が発行する不変のID）
CREATE TABLE IF NOT EXISTS users (
  sub TEXT PRIMARY KEY,
  name TEXT,
  picture TEXT,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL
);

-- ログイン中の端末。トークンそのものではなく SHA-256 を保存する
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_sub ON sessions (sub);

-- セーブデータ（JSON）。1人1行
CREATE TABLE IF NOT EXISTS saves (
  sub TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
