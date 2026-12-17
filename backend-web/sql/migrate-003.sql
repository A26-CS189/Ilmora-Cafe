-- =====================================================================
-- migrate-003: pengaturan admin, soft-delete, siklus misi "special", indeks leaderboard
-- Aman dijalankan berulang kali.
-- =====================================================================
BEGIN;

-- Pengaturan yang bisa diubah admin (rasio poin/XP, biaya roulette)
CREATE TABLE IF NOT EXISTS app_settings (
  key   VARCHAR(50) PRIMARY KEY,
  value JSONB NOT NULL
);
INSERT INTO app_settings (key, value) VALUES
  ('conversion_ratio',   '{"idrPerUnit":1000,"pointsPerUnit":1,"xpPerUnit":2}'),
  ('roulette_spin_cost', '{"points":50}')
ON CONFLICT (key) DO NOTHING;

-- Hapus lunak (riwayat penukaran dan putaran tetap utuh)
ALTER TABLE rewards     ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE spin_prizes ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Siklus misi: daily | weekly | special (event khusus), sesuai kontrak API
ALTER TABLE missions DROP CONSTRAINT IF EXISTS missions_cadence_check;
UPDATE missions SET cadence = 'special' WHERE cadence = 'season';
ALTER TABLE missions ALTER COLUMN cadence SET DEFAULT 'special';
ALTER TABLE missions ADD CONSTRAINT missions_cadence_check CHECK (cadence IN ('daily', 'weekly', 'special'));

-- Indeks agregasi leaderboard harian/bulanan (kontrak: composite index created_at, member_id)
CREATE INDEX IF NOT EXISTS idx_ledger_created_member ON point_ledger (created_at, member_id);
CREATE INDEX IF NOT EXISTS idx_spin_logs_member      ON spin_logs (member_id, spun_at DESC);

-- Merapikan data contoh lama (seed.sql) yang sudah digantikan data frontend (seed-002.sql)
DELETE FROM missions WHERE title IN ('Pelanggan Setia', 'Pecinta Kopi', 'Sultan Ilmora');
UPDATE rewards SET deleted_at = NOW(), is_active = FALSE
WHERE deleted_at IS NULL AND name IN ('Gratis Es Teh', 'Diskon Rp10.000', 'Es Kopi Susu Gratis', 'Tumbler Ilmora');
UPDATE spin_prizes SET deleted_at = NOW(), is_active = FALSE WHERE deleted_at IS NULL AND color_hex IS NULL;

COMMIT;
