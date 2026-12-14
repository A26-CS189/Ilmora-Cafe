import { Router } from "express";
import { pool, query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { checkAchievements } from "../lib/achievements.js";

const router = Router();

// tx_count       = jumlah transaksi
// spend_total    = total belanja akumulatif
// min_spend      = nilai struk terbesar (untuk "belanja minimal Rp X dalam satu struk")
// category_combo = jumlah kategori berbeda (dari combo_categories) yang dibeli, mis. coffee + pastry
const METRICS = ["tx_count", "spend_total", "min_spend", "category_combo"];
const CADENCES = ["daily", "weekly", "season"];

const COLS = `id, title, description, metric, cadence, target_value, reward_points, reward_xp,
  combo_categories, start_date::text AS start_date, end_date::text AS end_date`;

// Jendela waktu: harian = hari ini (WIB), mingguan = minggu ini (Senin-Minggu, WIB),
// season = seluruh periode misi. Dibatasi lagi oleh start_date / end_date misi.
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

async function progressOf(db, memberId, m) {
  const sql = PROGRESS_SQL[m.metric];
  if (!sql) return 0;
  const params = [memberId, m.cadence, m.start_date, m.end_date];
  if (m.metric === "category_combo") params.push(m.combo_categories);
  return (await db.query(sql, params)).rows[0].v;
}

// kunci periode klaim: harian = tanggal, mingguan = minggu ISO, season = 'all'
async function periodKey(db, cadence) {
  const { rows } = await db.query(
    `SELECT CASE $1::text
       WHEN 'daily'  THEN to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')
       WHEN 'weekly' THEN to_char(NOW() AT TIME ZONE 'Asia/Jakarta', 'IYYY-"W"IW')
       ELSE 'all' END AS k`,
    [cadence]
  );
  return rows[0].k;
}

// GET /api/missions?cadence=daily|weekly|season  (member) -> misi aktif + progres
router.get("/", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows: missions } = await query(
    `SELECT ${COLS} FROM missions
     WHERE is_active
       AND ($1::text IS NULL OR cadence = $1)
       AND (start_date IS NULL OR start_date <= CURRENT_DATE)
       AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     ORDER BY CASE cadence WHEN 'daily' THEN 1 WHEN 'weekly' THEN 2 ELSE 3 END, id`,
    [req.query.cadence || null]
  );
  const out = [];
  for (const m of missions) {
    const progress = await progressOf(pool, req.user.id, m);
    const key = await periodKey(pool, m.cadence);
    const claimed = (
      await query(
        "SELECT 1 FROM mission_claims WHERE member_id = $1 AND mission_id = $2 AND period_key = $3",
        [req.user.id, m.id, key]
      )
    ).rowCount > 0;
    out.push({
      ...m,
      progress,
      status: claimed ? "claimed" : progress >= m.target_value ? "completed" : "in_progress",
    });
  }
  res.json(out);
}));

// POST /api/missions/:id/claim  (member)
router.post("/:id/claim", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const { rows } = await c.query(`SELECT ${COLS} FROM missions WHERE id = $1 AND is_active`, [req.params.id]);
    const m = rows[0];
    if (!m) throw new HttpError(404, "Misi tidak ditemukan");

    await c.query("SELECT 1 FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);

    const progress = await progressOf(c, req.user.id, m);
    if (progress < m.target_value)
      throw new HttpError(400, `Misi belum selesai (${progress}/${m.target_value})`);

    const key = await periodKey(c, m.cadence);
    const ins = await c.query(
      `INSERT INTO mission_claims (member_id, mission_id, period_key) VALUES ($1,$2,$3)
       ON CONFLICT DO NOTHING RETURNING period_key`,
      [req.user.id, m.id, key]
    );
    if (!ins.rows[0]) throw new HttpError(409, "Hadiah misi periode ini sudah diklaim");

    await applyPoints(c, req.user.id, {
      type: "mission", points: m.reward_points, xp: m.reward_xp, note: `Misi: ${m.title}`,
    });
    const unlocked = await checkAchievements(c, req.user.id);
    return {
      mission: m.title, points_awarded: m.reward_points, xp_awarded: m.reward_xp,
      achievements_unlocked: unlocked,
    };
  });
  res.json(result);
}));

// ---------- ADMIN ----------
router.get("/all", authenticate, requireRole("admin"), wrap(async (_req, res) => {
  const { rows } = await query(`SELECT ${COLS}, is_active FROM missions ORDER BY id`);
  res.json(rows);
}));

router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const {
    title, description = null, metric, cadence = "season", target_value,
    reward_points = 0, reward_xp = 0, combo_categories = ["coffee", "pastry"],
    start_date = null, end_date = null,
  } = req.body;
  if (!title || !METRICS.includes(metric) || !CADENCES.includes(cadence) || !(target_value > 0))
    throw new HttpError(400, `title, metric (${METRICS.join("/")}), cadence (${CADENCES.join("/")}), target_value > 0 wajib`);
  const { rows } = await query(
    `INSERT INTO missions (title, description, metric, cadence, target_value, reward_points, reward_xp,
                           combo_categories, start_date, end_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${COLS}`,
    [title, description, metric, cadence, target_value, reward_points, reward_xp,
     combo_categories, start_date, end_date]
  );
  res.status(201).json(rows[0]);
}));

router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  if (b.metric !== undefined && !METRICS.includes(b.metric))
    throw new HttpError(400, `metric harus salah satu dari: ${METRICS.join(", ")}`);
  if (b.cadence !== undefined && !CADENCES.includes(b.cadence))
    throw new HttpError(400, `cadence harus salah satu dari: ${CADENCES.join(", ")}`);
  const { rows } = await query(
    `UPDATE missions SET
       title = COALESCE($2, title), description = COALESCE($3, description),
       metric = COALESCE($4, metric), cadence = COALESCE($5, cadence),
       target_value = COALESCE($6, target_value), reward_points = COALESCE($7, reward_points),
       reward_xp = COALESCE($8, reward_xp), is_active = COALESCE($9, is_active)
     WHERE id = $1 RETURNING ${COLS}, is_active`,
    [req.params.id, b.title ?? null, b.description ?? null, b.metric ?? null, b.cadence ?? null,
     b.target_value ?? null, b.reward_points ?? null, b.reward_xp ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Misi tidak ditemukan");
  res.json(rows[0]);
}));

router.delete("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE missions SET is_active = FALSE WHERE id = $1", [req.params.id]);
  if (!rowCount) throw new HttpError(404, "Misi tidak ditemukan");
  res.json({ ok: true });
}));

export default router;
