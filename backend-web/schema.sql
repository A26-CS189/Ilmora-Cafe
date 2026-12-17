-- =====================================================================
-- Ilmora Cafe - Skema PostgreSQL (draf v1)
-- Jalankan: psql -U postgres -d ilmora_cafe -f schema.sql
-- =====================================================================

BEGIN;

-- ---------- ENUM ----------
CREATE TYPE user_role        AS ENUM ('member', 'kasir', 'admin');
CREATE TYPE ledger_type      AS ENUM ('earn', 'redeem', 'bonus', 'mission', 'spin', 'adjust');
CREATE TYPE mission_status   AS ENUM ('in_progress', 'completed', 'claimed');
CREATE TYPE redeem_status    AS ENUM ('pending', 'approved', 'rejected', 'used');
CREATE TYPE stock_move_type  AS ENUM ('in', 'out', 'adjust', 'waste', 'production');
CREATE TYPE payment_method   AS ENUM ('cash', 'qris', 'debit', 'other');

-- ---------- AUTH & MEMBER ----------
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  phone         VARCHAR(20),
  password_hash TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'member',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE levels (
  id        SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      VARCHAR(50) NOT NULL UNIQUE,
  min_xp    INTEGER NOT NULL UNIQUE CHECK (min_xp >= 0),
  benefits  TEXT
);

CREATE TABLE members (
  user_id      BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  member_code  VARCHAR(20) NOT NULL UNIQUE,          -- isi QR member ID
  points       INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  xp           INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level_id     SMALLINT REFERENCES levels(id),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_members_level ON members(level_id);

-- ---------- MENU & TRANSAKSI ----------
CREATE TABLE menu_items (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  category    VARCHAR(50)  NOT NULL,
  price       NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_menu_category ON menu_items(category);

CREATE TABLE transactions (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id      BIGINT REFERENCES members(user_id),   -- NULL = non-member
  cashier_id     BIGINT NOT NULL REFERENCES users(id),
  total          NUMERIC(12,2) NOT NULL CHECK (total >= 0),
  payment        payment_method NOT NULL DEFAULT 'cash',
  points_earned  INTEGER NOT NULL DEFAULT 0,
  xp_earned      INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_trx_member_date ON transactions(member_id, created_at DESC);
CREATE INDEX idx_trx_created     ON transactions(created_at);

CREATE TABLE transaction_items (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id  BIGINT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  menu_item_id    BIGINT NOT NULL REFERENCES menu_items(id),
  qty             INTEGER NOT NULL CHECK (qty > 0),
  unit_price      NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX idx_trx_items_trx  ON transaction_items(transaction_id);
CREATE INDEX idx_trx_items_menu ON transaction_items(menu_item_id);

-- ---------- POIN / XP (ledger = sumber kebenaran) ----------
CREATE TABLE point_ledger (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id       BIGINT NOT NULL REFERENCES members(user_id),
  type            ledger_type NOT NULL,
  points_delta    INTEGER NOT NULL DEFAULT 0,
  xp_delta        INTEGER NOT NULL DEFAULT 0,
  transaction_id  BIGINT REFERENCES transactions(id),
  note            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_member_date ON point_ledger(member_id, created_at DESC);
CREATE INDEX idx_ledger_created     ON point_ledger(created_at);

-- ---------- MISI & ACHIEVEMENT ----------
CREATE TABLE missions (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title         VARCHAR(150) NOT NULL,
  description   TEXT,
  metric        VARCHAR(50) NOT NULL,        -- contoh: 'transaction_count', 'spend_total'
  target_value  INTEGER NOT NULL CHECK (target_value > 0),
  reward_points INTEGER NOT NULL DEFAULT 0,
  reward_xp     INTEGER NOT NULL DEFAULT 0,
  start_date    DATE,
  end_date      DATE,
  is_ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE member_missions (
  member_id     BIGINT NOT NULL REFERENCES members(user_id) ON DELETE CASCADE,
  mission_id    BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  progress      INTEGER NOT NULL DEFAULT 0,
  status        mission_status NOT NULL DEFAULT 'in_progress',
  completed_at  TIMESTAMPTZ,
  PRIMARY KEY (member_id, mission_id)
);

CREATE TABLE achievements (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code         VARCHAR(50) NOT NULL UNIQUE,
  title        VARCHAR(120) NOT NULL,
  description  TEXT,
  icon         VARCHAR(100),
  condition    JSONB                      -- aturan buka achievement
);

CREATE TABLE member_achievements (
  member_id       BIGINT NOT NULL REFERENCES members(user_id) ON DELETE CASCADE,
  achievement_id  BIGINT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (member_id, achievement_id)
);

-- ---------- REWARD & ROULETTE ----------
CREATE TABLE rewards (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  description  TEXT,
  points_cost  INTEGER NOT NULL CHECK (points_cost > 0),
  stock        INTEGER CHECK (stock >= 0),          -- NULL = tak terbatas
  is_active    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE redemptions (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id    BIGINT NOT NULL REFERENCES members(user_id),
  reward_id    BIGINT NOT NULL REFERENCES rewards(id),
  points_spent INTEGER NOT NULL CHECK (points_spent > 0),
  status       redeem_status NOT NULL DEFAULT 'pending',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_redemptions_member ON redemptions(member_id, created_at DESC);

CREATE TABLE spin_prizes (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label       VARCHAR(100) NOT NULL,
  prize_type  VARCHAR(30)  NOT NULL,        -- 'points', 'xp', 'voucher', 'none'
  value       INTEGER NOT NULL DEFAULT 0,
  weight      INTEGER NOT NULL DEFAULT 1 CHECK (weight > 0),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE spin_logs (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id  BIGINT NOT NULL REFERENCES members(user_id),
  prize_id   BIGINT NOT NULL REFERENCES spin_prizes(id),
  spun_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_spin_member_date ON spin_logs(member_id, spun_at DESC);

-- ---------- BAHAN & RESEP ----------
CREATE TABLE ingredients (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           VARCHAR(120) NOT NULL UNIQUE,
  unit           VARCHAR(20)  NOT NULL,                 -- gram, ml, pcs
  current_stock  NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  min_stock      NUMERIC(14,3) NOT NULL DEFAULT 0,
  cost_per_unit  NUMERIC(12,4) NOT NULL DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE recipes (
  menu_item_id    BIGINT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  ingredient_id   BIGINT NOT NULL REFERENCES ingredients(id),
  qty_per_serving NUMERIC(14,3) NOT NULL CHECK (qty_per_serving > 0),
  PRIMARY KEY (menu_item_id, ingredient_id)
);

CREATE TABLE stock_movements (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ingredient_id  BIGINT NOT NULL REFERENCES ingredients(id),
  type           stock_move_type NOT NULL,
  qty            NUMERIC(14,3) NOT NULL,                -- positif = masuk, negatif = keluar
  reference      VARCHAR(100),                          -- no. nota / id batch
  note           TEXT,
  created_by     BIGINT REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_stock_ing_date ON stock_movements(ingredient_id, created_at DESC);

-- ---------- MANUFAKTUR / PRODUKSI ----------
CREATE TABLE production_batches (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  menu_item_id  BIGINT NOT NULL REFERENCES menu_items(id),
  qty_produced  INTEGER NOT NULL CHECK (qty_produced > 0),
  qty_rejected  INTEGER NOT NULL DEFAULT 0 CHECK (qty_rejected >= 0),
  produced_by   BIGINT REFERENCES users(id),
  produced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note          TEXT
);
CREATE INDEX idx_batches_menu_date ON production_batches(menu_item_id, produced_at DESC);

CREATE TABLE production_batch_items (
  batch_id       BIGINT NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  ingredient_id  BIGINT NOT NULL REFERENCES ingredients(id),
  qty_used       NUMERIC(14,3) NOT NULL CHECK (qty_used >= 0),
  PRIMARY KEY (batch_id, ingredient_id)
);

-- =====================================================================
-- VIEW UNTUK API LEADERBOARD & TIM DS / AI (read-only)
-- =====================================================================

-- Leaderboard bulanan (berdasarkan XP bulan berjalan)
CREATE VIEW v_leaderboard_monthly AS
SELECT
  date_trunc('month', l.created_at)::date AS month,
  m.user_id AS member_id,
  u.name,
  SUM(l.xp_delta) AS xp_month,
  RANK() OVER (
    PARTITION BY date_trunc('month', l.created_at)
    ORDER BY SUM(l.xp_delta) DESC
  ) AS rank
FROM point_ledger l
JOIN members m ON m.user_id = l.member_id
JOIN users   u ON u.id = m.user_id
WHERE l.xp_delta > 0
GROUP BY date_trunc('month', l.created_at), m.user_id, u.name;

-- Data transaksi datar (siap dipakai DS)
CREATE VIEW v_ds_transactions AS
SELECT
  t.id AS transaction_id,
  t.member_id,
  t.created_at,
  t.total,
  t.payment,
  ti.menu_item_id,
  mi.name AS menu_name,
  mi.category,
  ti.qty,
  ti.unit_price
FROM transactions t
JOIN transaction_items ti ON ti.transaction_id = t.id
JOIN menu_items mi ON mi.id = ti.menu_item_id;

-- Ringkasan perilaku member (RFM dasar)
CREATE VIEW v_ds_member_summary AS
SELECT
  m.user_id AS member_id,
  m.points,
  m.xp,
  lv.name AS level_name,
  m.joined_at,
  COUNT(t.id)                 AS trx_count,
  COALESCE(SUM(t.total), 0)   AS total_spent,
  MAX(t.created_at)           AS last_transaction_at,
  CURRENT_DATE - MAX(t.created_at)::date AS days_since_last_trx
FROM members m
LEFT JOIN levels lv ON lv.id = m.level_id
LEFT JOIN transactions t ON t.member_id = m.user_id
GROUP BY m.user_id, m.points, m.xp, lv.name, m.joined_at;

-- Pemakaian bahan per hari (untuk analisis stok / forecasting)
CREATE VIEW v_ds_ingredient_usage_daily AS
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

-- ---------- SEED DASAR ----------
INSERT INTO levels (name, min_xp, benefits) VALUES
  ('Bronze',   0,    'Level awal member'),
  ('Silver',   500,  'Bonus poin 5%'),
  ('Gold',     1500, 'Bonus poin 10%'),
  ('Platinum', 3500, 'Bonus poin 15% + reward eksklusif');

COMMIT;
