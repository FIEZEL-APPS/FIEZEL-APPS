-- 0023_unique_username_registry.sql: Registri Global Nama Pengguna & Handle Unik (SLOT 20)
-- Database tujuan: fiezel-core (CORE_DB)
-- Menjamin tidak ada dua pengguna (sub berbeda) yang memakai handle atau nama tampilan
-- yang sama (case-insensitive) di seluruh permukaan FIEZEL (Onboarding, Profil, Sosial, Papan Peringkat).

CREATE TABLE IF NOT EXISTS username_registry (
  norm_handle TEXT PRIMARY KEY,
  norm_display TEXT NOT NULL UNIQUE,
  sub TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS universal_leaderboard_meta (
  meta_key TEXT PRIMARY KEY,
  meta_val TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT 0
);
