-- Data contoh untuk misi, reward, dan roulette.
-- Aman dijalankan ulang: hanya mengisi tabel yang masih kosong.
-- Jalankan: psql -U postgres -p 5433 -d ilmora_cafe -f seed.sql

INSERT INTO missions (title, description, metric, target_value, reward_points, reward_xp)
SELECT * FROM (VALUES
  ('Pelanggan Setia', 'Lakukan 3 transaksi',        'transaction_count', 3,      20, 30),
  ('Pecinta Kopi',    'Lakukan 10 transaksi',       'transaction_count', 10,     75, 100),
  ('Sultan Ilmora',   'Belanja total Rp200.000',    'spend_total',       200000, 50, 80)
) AS v(title, description, metric, target_value, reward_points, reward_xp)
WHERE NOT EXISTS (SELECT 1 FROM missions);

INSERT INTO rewards (name, description, points_cost, stock)
SELECT * FROM (VALUES
  ('Gratis Es Teh',        'Satu gelas es teh gratis',      50,  NULL::int),
  ('Diskon Rp10.000',      'Potongan belanja Rp10.000',     100, 100),
  ('Es Kopi Susu Gratis',  'Satu gelas es kopi susu',       150, 50),
  ('Tumbler Ilmora',       'Tumbler eksklusif Ilmora Cafe', 500, 10)
) AS v(name, description, points_cost, stock)
WHERE NOT EXISTS (SELECT 1 FROM rewards);

INSERT INTO spin_prizes (label, prize_type, value, weight)
SELECT * FROM (VALUES
  ('+5 Poin',   'points', 5,  35),
  ('+10 Poin',  'points', 10, 25),
  ('+25 Poin',  'points', 25, 10),
  ('+20 XP',    'xp',     20, 20),
  ('Coba Lagi', 'none',   0,  10)
) AS v(label, prize_type, value, weight)
WHERE NOT EXISTS (SELECT 1 FROM spin_prizes);

-- ---------- BAHAN, MENU CONTOH, DAN RESEP ----------
INSERT INTO ingredients (name, unit, current_stock, min_stock, cost_per_unit)
SELECT * FROM (VALUES
  ('Biji Kopi',      'gram', 5000::numeric,  1000::numeric, 200::numeric),
  ('Susu UHT',       'ml',   20000::numeric, 3000::numeric, 20::numeric),
  ('Gula Aren Cair', 'ml',   3000::numeric,  500::numeric,  30::numeric),
  ('Gelas Plastik',  'pcs',  500::numeric,   100::numeric,  700::numeric)
) AS v(name, unit, current_stock, min_stock, cost_per_unit)
WHERE NOT EXISTS (SELECT 1 FROM ingredients);

INSERT INTO menu_items (name, category, price)
SELECT 'Es Kopi Susu', 'Kopi', 18000
WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE name = 'Es Kopi Susu');

INSERT INTO recipes (menu_item_id, ingredient_id, qty_per_serving)
SELECT m.id, i.id, v.qty
FROM (VALUES ('Biji Kopi', 18), ('Susu UHT', 150), ('Gula Aren Cair', 20), ('Gelas Plastik', 1)) AS v(ing, qty)
JOIN ingredients i ON i.name = v.ing
JOIN menu_items m ON m.name = 'Es Kopi Susu'
ON CONFLICT DO NOTHING;
