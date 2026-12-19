-- =====================================================================
-- migrate-002: menyelaraskan database dengan kebutuhan frontend
-- (tier, Battle Pass, voucher, promo, misi harian/mingguan, achievement,
--  kode member ILM-001, nomor struk, warna roulette, dll)
-- Aman dijalankan berulang kali.
-- =====================================================================
BEGIN;

-- ---------- 1. TIER MEMBER (Bronze / Silver / Gold / Platinum) ----------
UPDATE levels SET min_xp = 5000 WHERE name = 'Platinum' AND min_xp <> 5000;
UPDATE levels SET min_xp = 2500 WHERE name = 'Gold'     AND min_xp <> 2500;
UPDATE levels SET min_xp = 1000 WHERE name = 'Silver'   AND min_xp <> 1000;

-- ---------- 2. MEMBER: pass_xp, visits, kode ILM-001 ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'members' AND column_name = 'pass_xp') THEN
    ALTER TABLE members ADD COLUMN pass_xp INTEGER NOT NULL DEFAULT 0 CHECK (pass_xp >= 0);
    ALTER TABLE members ADD COLUMN visits  INTEGER NOT NULL DEFAULT 0 CHECK (visits >= 0);
    UPDATE members SET pass_xp = xp;
    UPDATE members m SET visits = (SELECT COUNT(*) FROM transactions t WHERE t.member_id = m.user_id);
  END IF;
END $$;

UPDATE members
SET level_id = (SELECT id FROM levels WHERE min_xp <= members.xp ORDER BY min_xp DESC LIMIT 1);

CREATE SEQUENCE IF NOT EXISTS member_code_seq;
SELECT setval('member_code_seq',
  GREATEST((SELECT COALESCE(MAX(SUBSTRING(member_code FROM 5)::int), 0)
            FROM members WHERE member_code ~ '^ILM-[0-9]+$'), 1),
  EXISTS (SELECT 1 FROM members WHERE member_code ~ '^ILM-[0-9]+$'));

UPDATE members m
SET member_code = 'ILM-' || LPAD(nextval('member_code_seq')::text, 3, '0')
FROM (SELECT user_id FROM members
      WHERE member_code !~ '^ILM-[0-9]+$' ORDER BY joined_at, user_id) s
WHERE m.user_id = s.user_id;

-- ---------- 3. MENU ----------
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS description  TEXT;
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS image_url    VARCHAR(255);
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS popular_rank INTEGER;

-- ---------- 4. TRANSAKSI: nomor struk, bonus promo ----------
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS receipt_no   VARCHAR(30) UNIQUE;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS bonus_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS promo_codes  TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS receipt_counters (
  day DATE PRIMARY KEY,
  n   INTEGER NOT NULL DEFAULT 0
);

WITH missing AS (
  SELECT id,
         (created_at AT TIME ZONE 'Asia/Jakarta')::date AS day,
         ROW_NUMBER() OVER (PARTITION BY (created_at AT TIME ZONE 'Asia/Jakarta')::date ORDER BY id) AS rn
  FROM transactions WHERE receipt_no IS NULL
), existing AS (
  SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS day,
         MAX(split_part(receipt_no, '-', 3)::bigint) AS last_n
  FROM transactions WHERE receipt_no ~ '^TRX-[0-9]{6}-[0-9]{1,10}$'
  GROUP BY 1
), numbered AS (
  SELECT m.id, m.day, (m.rn + GREATEST(COALESCE(e.last_n, 0), COALESCE(rc.n, 0)))::text AS suffix
  FROM missing m
  LEFT JOIN existing e ON e.day = m.day
  LEFT JOIN receipt_counters rc ON rc.day = m.day
)
UPDATE transactions t
SET receipt_no = 'TRX-' || to_char(n.day, 'YYMMDD') || '-' || LPAD(n.suffix, GREATEST(2, LENGTH(n.suffix)), '0')
FROM numbered n WHERE t.id = n.id;

INSERT INTO receipt_counters (day, n)
SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date, MAX(split_part(receipt_no, '-', 3)::integer)
FROM transactions WHERE receipt_no ~ '^TRX-[0-9]{6}-[0-9]{1,10}$' GROUP BY 1
ON CONFLICT (day) DO UPDATE SET n = GREATEST(receipt_counters.n, EXCLUDED.n);

-- ---------- 5. VOUCHER ----------
CREATE TABLE IF NOT EXISTS vouchers (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        VARCHAR(30) NOT NULL UNIQUE,
  label       VARCHAR(150) NOT NULL,
  value       INTEGER,
  member_id   BIGINT NOT NULL REFERENCES members(user_id),
  source      VARCHAR(20) NOT NULL CHECK (source IN ('redeem', 'roulette', 'battle_pass', 'promo')),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  redeemed_by BIGINT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vouchers_member ON vouchers(member_id, created_at DESC);

-- ---------- 6. PROMO ----------
CREATE TABLE IF NOT EXISTS promos (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(30) NOT NULL UNIQUE,
  tag           VARCHAR(40),
  title         VARCHAR(150) NOT NULL,
  description   TEXT,
  bonus_points  INTEGER NOT NULL DEFAULT 0 CHECK (bonus_points >= 0),
  xp_multiplier NUMERIC(3,1) NOT NULL DEFAULT 1 CHECK (xp_multiplier >= 1),
  weekend_only  BOOLEAN NOT NULL DEFAULT FALSE,
  start_hour    SMALLINT,          -- jam mulai (WIB), contoh 15
  end_hour      SMALLINT,          -- jam selesai (WIB, tidak termasuk), contoh 17
  category      VARCHAR(30),       -- hanya berlaku bila struk memuat kategori ini
  requires_code BOOLEAN NOT NULL DEFAULT TRUE,
  start_date    DATE,
  end_date      DATE,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- 7. BATTLE PASS ----------
CREATE TABLE IF NOT EXISTS battle_passes (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  description   TEXT,
  start_date    DATE,
  end_date      DATE,
  max_level     INTEGER NOT NULL DEFAULT 10,
  xp_per_level  INTEGER NOT NULL DEFAULT 250 CHECK (xp_per_level > 0),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS battle_pass_tiers (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pass_id       BIGINT NOT NULL REFERENCES battle_passes(id) ON DELETE CASCADE,
  level         INTEGER NOT NULL CHECK (level > 0),
  required_xp   INTEGER NOT NULL CHECK (required_xp >= 0),
  reward_type   VARCHAR(10) NOT NULL CHECK (reward_type IN ('points', 'voucher')),
  reward_label  VARCHAR(150) NOT NULL,
  reward_value  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (pass_id, level)
);

CREATE TABLE IF NOT EXISTS battle_pass_claims (
  member_id  BIGINT NOT NULL REFERENCES members(user_id) ON DELETE CASCADE,
  tier_id    BIGINT NOT NULL REFERENCES battle_pass_tiers(id) ON DELETE CASCADE,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (member_id, tier_id)
);

-- ---------- 8. MISI HARIAN / MINGGUAN ----------
ALTER TABLE missions ADD COLUMN IF NOT EXISTS cadence VARCHAR(10) NOT NULL DEFAULT 'season'
  CHECK (cadence IN ('daily', 'weekly', 'season'));
ALTER TABLE missions ADD COLUMN IF NOT EXISTS combo_categories TEXT[] NOT NULL DEFAULT '{coffee,pastry}';
UPDATE missions SET metric = 'tx_count' WHERE metric = 'transaction_count';

-- klaim per periode (harian = per hari, mingguan = per minggu, season = sekali)
CREATE TABLE IF NOT EXISTS mission_claims (
  member_id  BIGINT NOT NULL REFERENCES members(user_id) ON DELETE CASCADE,
  mission_id BIGINT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  period_key VARCHAR(20) NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (member_id, mission_id, period_key)
);

-- ---------- 9. REWARD, ROULETTE, ACHIEVEMENT ----------
ALTER TABLE rewards      ADD COLUMN IF NOT EXISTS valid_days INTEGER NOT NULL DEFAULT 14;
ALTER TABLE spin_prizes  ADD COLUMN IF NOT EXISTS color_hex  VARCHAR(9);
ALTER TABLE spin_prizes  ADD COLUMN IF NOT EXISTS text_color VARCHAR(9);
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS badge VARCHAR(50);

COMMIT;
