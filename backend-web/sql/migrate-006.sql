-- Promo yang sebelumnya dibuat admin hanya berlaku bila kodenya dimasukkan.
-- HAPPY15 dan WEEKEND2X memiliki aturan otomatis di seed dan tetap dipertahankan.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'promos'
      AND column_name = 'requires_code' AND column_default = 'false'
  ) THEN
    UPDATE promos SET requires_code = TRUE
    WHERE NOT requires_code AND xp_multiplier = 1 AND NOT weekend_only
      AND start_hour IS NULL AND end_hour IS NULL AND category IS NULL;
    ALTER TABLE promos ALTER COLUMN requires_code SET DEFAULT TRUE;
  END IF;
END $$;
