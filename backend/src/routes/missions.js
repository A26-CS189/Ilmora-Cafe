import { Router } from "express";
import { pool, query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";

const router = Router();

// Jenis target misi yang didukung
const METRICS = ["transaction_count", "spend_total"];

const COLS = `id, title, description, metric, target_value, reward_points, reward_xp,
  start_date::text AS start_date, end_date::text AS end_date`;

// Progres dihitung langsung dari tabel transaksi (selalu akurat)
async function progressOf(db, memberId, m) {
  if (!METRICS.includes(m.metric)) return 0;
  const agg = m.metric === "spend_total" ? "COALESCE(SUM(total), 0)" : "COUNT(*)";
  const { rows } = await db.query(
    `SELECT ${agg}::int AS v FROM transactions
     WHERE member_id = $1
       AND ($2::date IS NULL OR created_at >= $2::date)
       AND ($3::date IS NULL OR created_at < $3::date + 1)`,
    [memberId, m.start_date, m.end_date]
  );
  return rows[0].v;
}

// GET /api/missions  (member) -> misi aktif + progres
router.get("/", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows: missions } = await query(
    `SELECT ${COLS} FROM missions
     WHERE is_active
       AND (start_date IS NULL OR start_date <= CURRENT_DATE)
       AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     ORDER BY id`
  );
  const { rows: claimed } = await query(
    "SELECT mission_id FROM member_missions WHERE member_id = $1 AND status = 'claimed'",
    [req.user.id]
  );
  const claimedSet = new Set(claimed.map((c) => String(c.mission_id)));

  const out = [];
  for (const m of missions) {
    const progress = await progressOf(pool, req.user.id, m);
    const status = claimedSet.has(String(m.id))
      ? "claimed"
      : progress >= m.target_value
      ? "completed"
      : "in_progress";
    out.push({ ...m, progress, status });
  }
  res.json(out);
}));

// POST /api/missions/:id/claim  (member) -> klaim hadiah misi
router.post("/:id/claim", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const { rows } = await c.query(`SELECT ${COLS} FROM missions WHERE id = $1 AND is_active`, [
      req.params.id,
    ]);
    const m = rows[0];
    if (!m) throw new HttpError(404, "Misi tidak ditemukan");

    // kunci baris member supaya klaim ganda tidak lolos
    await c.query("SELECT 1 FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);

    const progress = await progressOf(c, req.user.id, m);
    if (progress < m.target_value)
      throw new HttpError(400, `Misi belum selesai (${progress}/${m.target_value})`);

    const ins = await c.query(
      `INSERT INTO member_missions (member_id, mission_id, progress, status, completed_at)
       VALUES ($1, $2, $3, 'claimed', NOW())
       ON CONFLICT (member_id, mission_id)
       DO UPDATE SET status = 'claimed', progress = EXCLUDED.progress, completed_at = NOW()
       WHERE member_missions.status <> 'claimed'
       RETURNING mission_id`,
      [req.user.id, m.id, progress]
    );
    if (!ins.rows[0]) throw new HttpError(409, "Hadiah misi sudah diklaim");

    await applyPoints(c, req.user.id, {
      type: "mission",
      points: m.reward_points,
      xp: m.reward_xp,
      note: `Misi: ${m.title}`,
    });
    return { mission: m.title, points_awarded: m.reward_points, xp_awarded: m.reward_xp };
  });
  res.json(result);
}));

// ---------- ADMIN ----------
const validMetric = (v) => METRICS.includes(v);

// POST /api/missions
router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const {
    title, description = null, metric, target_value,
    reward_points = 0, reward_xp = 0, start_date = null, end_date = null,
  } = req.body;
  if (!title || !validMetric(metric) || !(target_value > 0))
    throw new HttpError(400, `title, metric (${METRICS.join(" / ")}), target_value > 0 wajib`);
  const { rows } = await query(
    `INSERT INTO missions (title, description, metric, target_value, reward_points, reward_xp, start_date, end_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${COLS}`,
    [title, description, metric, target_value, reward_points, reward_xp, start_date, end_date]
  );
  res.status(201).json(rows[0]);
}));

// PUT /api/missions/:id  (kirim hanya field yang mau diubah)
router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  if (b.metric !== undefined && !validMetric(b.metric))
    throw new HttpError(400, `metric harus salah satu dari: ${METRICS.join(", ")}`);
  const { rows } = await query(
    `UPDATE missions SET
       title = COALESCE($2, title), description = COALESCE($3, description),
       metric = COALESCE($4, metric), target_value = COALESCE($5, target_value),
       reward_points = COALESCE($6, reward_points), reward_xp = COALESCE($7, reward_xp),
       start_date = COALESCE($8, start_date), end_date = COALESCE($9, end_date),
       is_active = COALESCE($10, is_active)
     WHERE id = $1 RETURNING ${COLS}, is_active`,
    [req.params.id, b.title ?? null, b.description ?? null, b.metric ?? null,
     b.target_value ?? null, b.reward_points ?? null, b.reward_xp ?? null,
     b.start_date ?? null, b.end_date ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Misi tidak ditemukan");
  res.json(rows[0]);
}));

// DELETE /api/missions/:id  -> nonaktifkan (riwayat klaim tetap aman)
router.delete("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE missions SET is_active = FALSE WHERE id = $1", [
    req.params.id,
  ]);
  if (!rowCount) throw new HttpError(404, "Misi tidak ditemukan");
  res.json({ ok: true });
}));

export default router;
