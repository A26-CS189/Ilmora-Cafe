-- Migrasi 004: Riwayat Tutup Operasional (Stock Opname Harian)
CREATE TABLE IF NOT EXISTS operational_closings (
  id                BIGSERIAL PRIMARY KEY,
  operational_date  DATE UNIQUE NOT NULL,
  closed_by         BIGINT REFERENCES users(id),
  closed_by_name    TEXT NOT NULL DEFAULT 'Staf',
  note              TEXT NOT NULL DEFAULT '',
  total_ingredients INT NOT NULL DEFAULT 0,
  discrepancy_count INT NOT NULL DEFAULT 0,
  discrepancies     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
