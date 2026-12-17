import { pool } from "../db.js";

// rule_type -> kolom DB `metric`:
//   tx_count       jumlah transaksi
//   spend_total    total belanja akumulatif
//   min_spend      nilai struk terbesar ("belanja minimal Rp X dalam satu struk")
//   category_combo jumlah kategori berbeda (coffee, pastry) yang dibeli
export const MISSION_COLS = `id, title, description, metric AS rule_type, cadence, target_value,
  reward_points, reward_xp, combo_categories, is_active,
  start_date::text AS start_date, end_date::text AS end_date`;

// Jendela waktu: daily = hari ini (WIB), weekly = minggu ini (Senin-Minggu, WIB), special = periode misi
const WIN = `t.member_id = $1
  AND t.created_at >= COALESCE(GREATEST(
        CASE $2::text
          WHEN 'daily'  THEN date_trunc('day',  NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'
          WHEN 'weekly' THEN date_trunc('week', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'
        END,
        $3::date::timestamptz), '-infinity'::timestamptz)
  AND ($4::date IS NULL OR t.created_at < ($4::date + 1)::timestamptz)`;

const PROGRESS_SQL = {
  tx_count: `SELECT COUNT(*)::int AS v FROM transactions t WHERE ${WIN}`,
  spend_total: `SELECT COALESCE(SUM(t.total), 0)::int AS v FROM transactions t WHERE ${WIN}`,
  min_spend: `SELECT COALESCE(MAX(t.total), 0)::int AS v FROM transactions t WHERE ${WIN}`,
  category_combo: `SELECT COUNT(DISTINCT mi.category)::int AS v
    FROM transactions t
    JOIN transaction_items ti ON ti.transaction_id = t.id
    JOIN menu_items mi ON mi.id = ti.menu_item_id
    WHERE ${WIN} AND mi.category = ANY($5::text[])`,
};

export async function progressOf(db, memberId, m) {
  const sql = PROGRESS_SQL[m.rule_type];
  if (!sql) return 0;
  const params = [memberId, m.cadence, m.start_date, m.end_date];
  if (m.rule_type === "category_combo") params.push(m.combo_categories);
  return (await db.query(sql, params)).rows[0].v;
}

// kunci periode klaim: daily = tanggal, weekly = minggu ISO, special = 'all'
export async function periodKey(db, cadence) {
  const { rows } = await db.query(
    `SELECT CASE $1::text
       WHEN 'daily'  THEN to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
       WHEN 'weekly' THEN to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'IYYY-"W"IW')
       ELSE 'all' END AS k`,
    [cadence]
  );
  return rows[0].k;
}

// Misi aktif beserta progres dan status klaim milik satu member
export async function missionsForMember(memberId, db = pool) {
  const { rows } = await db.query(
    `SELECT ${MISSION_COLS} FROM missions
     WHERE is_active
       AND (start_date IS NULL OR start_date <= CURRENT_DATE)
       AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     ORDER BY CASE cadence WHEN 'daily' THEN 1 WHEN 'weekly' THEN 2 ELSE 3 END, id`
  );
  const out = [];
  for (const m of rows) {
    const progress = await progressOf(db, memberId, m);
    const key = await periodKey(db, m.cadence);
    const claimed = (await db.query(
      "SELECT 1 FROM mission_claims WHERE member_id = $1 AND mission_id = $2 AND period_key = $3",
      [memberId, m.id, key]
    )).rowCount > 0;
    out.push({
      ...m, progress,
      status: claimed ? "claimed" : progress >= m.target_value ? "completed" : "in_progress",
    });
  }
  return out;
}
