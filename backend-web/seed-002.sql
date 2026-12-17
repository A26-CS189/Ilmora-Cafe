-- =====================================================================
-- seed-002: data contoh yang sama dengan frontend (seedData.js)
-- Akun demo:  admin@ilmora.id / admin123   kasir@ilmora.id / kasir123
--             andara@student.ac.id / member123 (dan 5 member lain)
-- Aman dijalankan berulang kali.
-- =====================================================================
BEGIN;

-- ---------- STAF ----------
INSERT INTO users (name, email, password_hash, role) VALUES
  ('Pak Faisal',   'admin@ilmora.id', '$2a$10$AfWLP/HHRw7zyCLrqc9Xeu5uDVl3K3l2JhLTdWxvUd5gczAEgPRMq', 'admin'),
  ('Rina Kartika', 'kasir@ilmora.id', '$2a$10$WBv6QuFFyoKXZ4ZchKm8OemdXs47csItya9lXSeYpwR//yWqvFmSS', 'kasir')
ON CONFLICT (email) DO NOTHING;

-- ---------- MEMBER DEMO ----------
WITH demo(name, email, phone, points, xp, pass_xp, visits) AS (VALUES
  ('Andara Prameswari', 'andara@student.ac.id',   '0812-3401-8871', 1240, 2840, 820,  42),
  ('Rizky Ramadhan',    'rizky.r@student.ac.id',  '0813-2209-4410', 2310, 5420, 1450, 78),
  ('Sinta Maharani',    'sinta.m@student.ac.id',  '0821-7788-1122', 980,  2610, 680,  39),
  ('Bagus Aditya',      'bagus.aditya@gmail.com', '0857-9912-3304', 620,  1780, 460,  25),
  ('Maya Putri',        'maya.putri@gmail.com',   '0819-4455-6677', 540,  1420, 340,  21),
  ('Dimas Prasetyo',    'dimas.p@gmail.com',      '0822-3344-5566', 210,  640,  180,  9)
),
ins AS (
  INSERT INTO users (name, email, phone, password_hash, role)
  SELECT name, email, phone, '$2a$10$Pe599zeqv9XoQ47yFI1Meuaey6kIiXe/91n9f29xPJdXfhcbxSYT.', 'member' FROM demo
  ON CONFLICT (email) DO NOTHING
  RETURNING id, email
)
INSERT INTO members (user_id, member_code, points, xp, pass_xp, visits, level_id)
SELECT ins.id, 'ILM-' || LPAD(nextval('member_code_seq')::text, 3, '0'),
       d.points, d.xp, d.pass_xp, d.visits,
       (SELECT id FROM levels WHERE min_xp <= d.xp ORDER BY min_xp DESC LIMIT 1)
FROM ins JOIN demo d ON d.email = ins.email;

-- riwayat awal di ledger: sebagian XP "kemarin malam", sisanya (XP harian) hari ini
-- supaya leaderboard harian dan bulanan terisi berbeda
INSERT INTO point_ledger (member_id, type, points_delta, xp_delta, note, created_at)
SELECT x.user_id, 'adjust', v.pts, v.xp, 'Data awal demo', v.ts
FROM (
  SELECT m.user_id, m.points, m.xp, d.daily_xp
  FROM members m JOIN users u ON u.id = m.user_id
  JOIN (VALUES ('andara@student.ac.id', 320), ('rizky.r@student.ac.id', 410), ('sinta.m@student.ac.id', 280),
               ('bagus.aditya@gmail.com', 150), ('maya.putri@gmail.com', 190), ('dimas.p@gmail.com', 90)
       ) AS d(email, daily_xp) ON d.email = u.email
  WHERE NOT EXISTS (SELECT 1 FROM point_ledger l WHERE l.member_id = m.user_id)
) x
CROSS JOIN LATERAL (VALUES
  (x.points, x.xp - x.daily_xp, date_trunc('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta' - INTERVAL '1 minute'),
  (0,        x.daily_xp,        NOW())
) AS v(pts, xp, ts);

-- ---------- MENU ----------
INSERT INTO menu_items (name, category, price, description, image_url, popular_rank)
SELECT v.* FROM (VALUES
  ('Kopi Susu',      'coffee', 25000, 'Signature creamy + gula aren, favorit semua kalangan.', '/images/hero-kopisusu.jpg',       1),
  ('Vietnam Drip',   'coffee', 23000, 'Tetesan robusta + susu kental manis. Legit.',          '/images/menu-card-vietnam.jpg',    2),
  ('Butter Croissant','pastry',20000, 'Renyah berlapis dengan mentega pilihan.',              '/images/menu-card-butter.jpg',     3),
  ('Chocolate',      'non',    22000, 'Cokelat hangat atau dingin yang rich & creamy.',       '/images/menu-card-choco.jpg',      4),
  ('Coffee Latte',   'coffee', 23000, 'Espresso lembut + susu creamy yang milky.',            '/images/menu-card-latte.jpg',      5),
  ('Cappuccino',     'coffee', 23000, 'Espresso + susu steamed + foam tebal.',                '/images/menu-cappuccino.jpg',      6),
  ('V60',            'coffee', 25000, 'Manual brew pour-over. Bersih & aromatik.',            '/images/menu-v60.jpg',             7),
  ('Americano',      'coffee', 18000, 'Espresso + air panas. Pahit bersih, aroma bold.',      '/images/menu-coffee.jpg',          8),
  ('Tubruk',         'coffee', 20000, 'Kopi tubruk klasik diseduh langsung.',                 '/images/menu-card-tubruk.jpg',     9),
  ('Red Velvet',     'non',    22000, 'Manis lembut dengan aroma kakao khas.',                '/images/menu-card-redvelvet.jpg',  10),
  ('Green Tea',      'non',    22000, 'Matcha milky yang segar & menenangkan.',               '/images/menu-greentea.jpg',        11),
  ('Caramel',        'non',    22000, 'Susu + karamel dengan rasa manis seimbang.',           '/images/menu-caramel.jpg',         12),
  ('Hazelnut',       'non',    22000, 'Susu creamy dengan sentuhan hazelnut.',                '/images/menu-hazelnut.jpg',        13),
  ('Avocado',        'non',    25000, 'Jus alpukat + susu + cokelat.',                        '/images/menu-card-avo.jpg',        14),
  ('Jasmine Tea',    'non',    16000, 'Teh melati ringan & wangi, menyegarkan.',              '/images/menu-card-jasmine.jpg',    15),
  ('Lychee Tea',     'non',    20000, 'Teh buah leci, manis segar.',                          '/images/menu-card-lychee.jpg',     16),
  ('Croissant',      'pastry', 25000, 'Renyah di luar, lembut di dalam. Teman ngopi.',        '/images/menu-croissant.jpg',       17),
  ('Danish Pastry',  'pastry', 25000, 'Pastry Denmark manis dengan isian.',                   '/images/menu-card-danish.jpg',     18)
) AS v(name, category, price, description, image_url, popular_rank)
WHERE NOT EXISTS (SELECT 1 FROM menu_items m WHERE m.name = v.name);

-- menu contoh lama diganti menu frontend
UPDATE menu_items SET is_active = FALSE
WHERE name = 'Es Kopi Susu' AND EXISTS (SELECT 1 FROM menu_items WHERE name = 'Kopi Susu');

-- resep Kopi Susu (bahan dari seed.sql)
INSERT INTO recipes (menu_item_id, ingredient_id, qty_per_serving)
SELECT m.id, i.id, v.qty
FROM (VALUES ('Biji Kopi', 18), ('Susu UHT', 150), ('Gula Aren Cair', 20), ('Gelas Plastik', 1)) AS v(ing, qty)
JOIN ingredients i ON i.name = v.ing
JOIN menu_items m ON m.name = 'Kopi Susu'
ON CONFLICT DO NOTHING;

-- ---------- PROMO ----------
INSERT INTO promos (code, tag, title, description, bonus_points, xp_multiplier,
                    weekend_only, start_hour, end_hour, category, requires_code, start_date, end_date)
VALUES
  ('HAPPY15',   'Happy Hour',   'Happy Hour WFA Mahasiswa (15.00 - 17.00)',
   'Tunjukkan QR Member di kasir untuk bonus +25 Poin pada pembelian kopi pilihan.',
   25, 1, FALSE, 15, 17, 'coffee', FALSE, '2026-12-01', '2027-01-31'),
  ('WEEKEND2X', 'Double XP',    'Akhir Pekan Double Pass XP',
   'Transaksi hari Sabtu & Minggu memberikan 2x Pass XP untuk naik level Season 1 lebih cepat.',
   0, 2, TRUE, NULL, NULL, NULL, FALSE, '2026-12-01', '2027-02-28'),
  ('UPNJATIM',  'Event Kampus', 'Komunitas Study & Bootcamp Ilmora',
   'Pemesanan ruang study kelompok minimal 5 orang berhak atas voucher pastry gratis.',
   50, 1, FALSE, NULL, NULL, NULL, TRUE, '2026-12-05', '2027-02-15')
ON CONFLICT (code) DO NOTHING;

-- ---------- BATTLE PASS ----------
INSERT INTO battle_passes (name, description, start_date, end_date, max_level, xp_per_level)
SELECT 'Season 1: Seduh Kampus',
       'Program loyalty musiman 3 bulan (dapat disesuaikan Admin) dengan misi harian & mingguan.',
       '2026-12-01', '2027-02-28', 10, 250
WHERE NOT EXISTS (SELECT 1 FROM battle_passes);

INSERT INTO battle_pass_tiers (pass_id, level, required_xp, reward_type, reward_label, reward_value)
SELECT bp.id, v.level, v.required_xp, v.reward_type, v.reward_label, v.reward_value
FROM (VALUES
  (1,  250,  'points',  '+50 Poin Bonus',         50),
  (2,  500,  'voucher', 'Voucher Diskon 15%',     15),
  (3,  750,  'points',  '+100 Poin Bonus',        100),
  (5,  1250, 'voucher', 'Free Butter Croissant',  20000),
  (8,  2000, 'voucher', 'Free Kopi Susu Ilmora',  25000),
  (10, 2500, 'voucher', 'Voucher Diskon 50%',     50)
) AS v(level, required_xp, reward_type, reward_label, reward_value)
CROSS JOIN (SELECT id FROM battle_passes WHERE name = 'Season 1: Seduh Kampus' LIMIT 1) bp
ON CONFLICT (pass_id, level) DO NOTHING;

-- ---------- MISI ----------
UPDATE missions SET is_active = FALSE WHERE title IN ('Pelanggan Setia', 'Pecinta Kopi', 'Sultan Ilmora');

INSERT INTO missions (title, description, metric, cadence, target_value, reward_points, reward_xp)
SELECT v.* FROM (VALUES
  ('Pesan 1 Kopi Susu Ilmora',      'Lakukan minimal 1 transaksi kopi hari ini di kasir.',                  'tx_count',       'daily',  1,     30,  60),
  ('Belanja Minimal Rp 25.000',     'Selesaikan transaksi minimal Rp 25.000 dalam satu struk.',             'min_spend',      'daily',  25000, 40,  80),
  ('Kunjungi Ilmora 3x Minggu Ini', 'Scan QR Member di kasir sebanyak 3 kali dalam minggu berjalan.',       'tx_count',       'weekly', 3,     100, 180),
  ('Pasangan Coffee + Pastry',      'Nikmati 1 menu Coffee dan 1 Pastry dalam minggu berjalan.',            'category_combo', 'weekly', 2,     80,  150)
) AS v(title, description, metric, cadence, target_value, reward_points, reward_xp)
WHERE NOT EXISTS (SELECT 1 FROM missions m WHERE m.title = v.title);

-- ---------- ACHIEVEMENT ----------
INSERT INTO achievements (code, title, description, badge, condition) VALUES
  ('ach-1', 'Tegukan Pertama',       'Menyelesaikan transaksi member pertama di Ilmora Cafe.',        'Pemula',        '{"type":"transactions","gte":1}'),
  ('ach-2', 'Pencinta Kopi Susu',    'Mengumpulkan minimal 2.500 XP untuk mencapai Tier Gold.',       'Tier Gold',     '{"type":"xp","gte":2500}'),
  ('ach-3', 'Pelanggan Setia WFA',   'Mencatat lebih dari 50 kunjungan di Ilmora Cafe.',              '50+ Kunjungan', '{"type":"visits","gte":50}'),
  ('ach-4', 'Penakluk Season 1',     'Mencapai Level 10 pada Season Battle Pass aktif.',              'Pass Master',   '{"type":"pass_level","gte":10}')
ON CONFLICT (code) DO NOTHING;

-- ---------- REWARD ----------
UPDATE rewards SET is_active = FALSE
WHERE name IN ('Gratis Es Teh', 'Diskon Rp10.000', 'Es Kopi Susu Gratis', 'Tumbler Ilmora');

INSERT INTO rewards (name, points_cost, valid_days, stock)
SELECT v.* FROM (VALUES
  ('Free Espresso / Americano',            200, 14, NULL::int),
  ('Voucher Diskon 20%',                   250, 14, NULL::int),
  ('Free Butter Croissant',                350, 14, NULL::int),
  ('Voucher Diskon 50% (Maks. Rp 25rb)',   600, 30, NULL::int)
) AS v(name, points_cost, valid_days, stock)
WHERE NOT EXISTS (SELECT 1 FROM rewards r WHERE r.name = v.name);

-- ---------- ROULETTE ----------
UPDATE spin_prizes SET is_active = FALSE WHERE color_hex IS NULL;

INSERT INTO spin_prizes (label, prize_type, value, weight, color_hex, text_color)
SELECT v.* FROM (VALUES
  ('+50 Poin',       'points',  50,    25, '#286B80', '#FFFFFF'),
  ('Voucher 15%',    'voucher', 15,    20, '#5CAAC4', '#001F28'),
  ('Free Kopi Susu', 'voucher', 25000, 10, '#E8D2B5', '#2C1810'),
  ('+100 Poin',      'points',  100,   15, '#2C1810', '#FFFFFF'),
  ('Free Croissant', 'voucher', 20000, 10, '#005367', '#FFFFFF'),
  ('Coba Lagi',      'none',    0,     20, '#CBD5E1', '#1E293B')
) AS v(label, prize_type, value, weight, color_hex, text_color)
WHERE NOT EXISTS (SELECT 1 FROM spin_prizes WHERE color_hex IS NOT NULL);

COMMIT;
