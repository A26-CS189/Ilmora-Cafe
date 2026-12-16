-- Perbaikan view pemakaian bahan untuk DS: koreksi stok (adjust/stok awal)
-- tidak dihitung sebagai pemakaian. Jalankan sekali:
-- psql -U postgres -p 5433 -d ilmora_cafe -f backend/patch-ds-view.sql
CREATE OR REPLACE VIEW v_ds_ingredient_usage_daily AS
SELECT
  sm.created_at::date AS day,
  i.id AS ingredient_id,
  i.name AS ingredient,
  i.unit,
  SUM(CASE WHEN sm.type IN ('out', 'waste', 'production') THEN ABS(sm.qty) ELSE 0 END) AS qty_out,
  SUM(CASE WHEN sm.type = 'in' THEN sm.qty ELSE 0 END) AS qty_in
FROM stock_movements sm
JOIN ingredients i ON i.id = sm.ingredient_id
GROUP BY sm.created_at::date, i.id, i.name, i.unit;
