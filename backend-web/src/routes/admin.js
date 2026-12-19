import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { adminOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { validate, Joi } from "../lib/validate.js";
import * as S from "../lib/schemas.js";
import { applyPoints } from "../lib/points.js";
import { MEMBER_COLS, MEMBER_FROM } from "../lib/members.js";
import { MISSION_COLS } from "../lib/missions.js";
import { PASS_COLS } from "./battlepass.js";
import { setSetting, getConversion } from "../lib/settings.js";
import { callAI } from "../lib/ai.js";
import { POS_TRANSACTION_FILTER } from "../lib/transactions.js";

const router = Router();
router.use(...adminOnly);

const nn = (v) => v ?? null;
const isPast = async (d) => (await query("SELECT $1::date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date AS past", [d])).rows[0].past;
const notFound = (what) => new HttpError(404, `${what} tidak ditemukan`, "NOT_FOUND");

// ===================== STAF =====================
router.get("/staff", wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at,
            (SELECT COUNT(*) FROM transactions t WHERE t.cashier_id = u.id)::int AS served_count
     FROM users u WHERE u.role IN ('kasir','admin') ORDER BY u.id`);
  res.json(rows);
}));

router.post("/staff", validate(S.staffCreate), wrap(async (req, res) => {
  const b = req.body;
  try {
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
       RETURNING id, name, email, role, is_active, 0 AS served_count`,
      [b.name, b.email, await bcrypt.hash(b.password, 10), b.role]);
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Email sudah terdaftar.", "EMAIL_TAKEN");
    throw e;
  }
}));

router.patch("/staff/:id", validate(S.staffPatch), wrap(async (req, res) => {
  const { is_active, role } = req.body;
  if (String(req.user.id) === String(req.params.id) && (is_active === false || (role && role !== "admin")))
    throw new HttpError(400, "Anda tidak dapat menonaktifkan atau menurunkan akun Anda sendiri.", "VALIDATION_ERROR");
  const { rows } = await query(
    `UPDATE users SET is_active = COALESCE($2, is_active), role = COALESCE($3::user_role, role)
     WHERE id = $1 AND role IN ('kasir','admin') RETURNING id, name, email, role, is_active`,
    [req.params.id, nn(is_active), nn(role)]);
  if (!rows[0]) throw notFound("Staf");
  res.json(rows[0]);
}));

// ===================== MEMBER =====================
router.get("/members", wrap(async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const { rows } = await query(
    `SELECT ${MEMBER_COLS} FROM ${MEMBER_FROM}
     WHERE ($1::text IS NULL OR u.name ILIKE $1 OR m.member_code ILIKE $1 OR u.email ILIKE $1)
     ORDER BY m.member_code LIMIT 500`, [q]);
  res.json(rows);
}));

// PATCH /api/admin/members/:id  (:id = kode member atau id user)
// body: { delta_points?, delta_xp?, is_active? }  -> penyesuaian manual tercatat di ledger
router.patch("/members/:id", validate(S.adjustMember), wrap(async (req, res) => {
  const { delta_points, delta_xp, is_active } = req.body;
  const out = await withTx(async (c) => {
    const m = (await c.query(
      `SELECT m.user_id, m.points, m.xp FROM members m
       WHERE m.member_code = UPPER($1) OR m.user_id::text = $1 FOR UPDATE`, [req.params.id])).rows[0];
    if (!m) throw notFound("Member");
    if (delta_points || delta_xp)
      await applyPoints(c, m.user_id, { type: "adjust", points: delta_points || 0, xp: delta_xp || 0, note: "Penyesuaian manual oleh Admin" });
    if (typeof is_active === "boolean")
      await c.query("UPDATE users SET is_active = $2 WHERE id = $1", [m.user_id, is_active]);
    return (await c.query(`SELECT ${MEMBER_COLS} FROM ${MEMBER_FROM} WHERE m.user_id = $1`, [m.user_id])).rows[0];
  });
  res.json(out);
}));

// ===================== SEASON BATTLE PASS =====================
router.get("/battle-passes", wrap(async (_req, res) => {
  const passes = (await query(`SELECT ${PASS_COLS} FROM battle_passes ORDER BY is_active DESC, id DESC`)).rows;
  for (const p of passes)
    p.tiers = (await query(
      `SELECT id, level, required_xp, reward_type, reward_label, reward_value
       FROM battle_pass_tiers WHERE pass_id = $1 ORDER BY level`, [p.id])).rows;
  res.json(passes);
}));

router.post("/battle-passes", validate(S.passPatch.fork(["name", "start_date", "end_date"], (s) => s.required())), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `INSERT INTO battle_passes (name, description, start_date, end_date, max_level, xp_per_level, is_active)
     VALUES ($1,$2,$3,$4,COALESCE($5,10),COALESCE($6,250),COALESCE($7,TRUE)) RETURNING ${PASS_COLS}`,
    [b.name, nn(b.description), b.start_date, b.end_date, nn(b.max_level), nn(b.xp_per_level), nn(b.is_active)]);
  res.status(201).json(rows[0]);
}));

router.patch("/battle-passes/:id", validate(S.passPatch), wrap(async (req, res) => {
  const b = req.body;
  const cur = (await query("SELECT start_date, end_date FROM battle_passes WHERE id = $1", [req.params.id])).rows[0];
  if (!cur) throw notFound("Battle Pass");
  const start = b.start_date ?? cur.start_date, end = b.end_date ?? cur.end_date;
  if (start && end && new Date(end) < new Date(start))
    throw new HttpError(400, "Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.", "VALIDATION_ERROR");
  const { rows } = await query(
    `UPDATE battle_passes SET name = COALESCE($2,name), description = COALESCE($3,description),
       start_date = COALESCE($4,start_date), end_date = COALESCE($5,end_date),
       max_level = COALESCE($6,max_level), xp_per_level = COALESCE($7,xp_per_level), is_active = COALESCE($8,is_active)
     WHERE id = $1 RETURNING ${PASS_COLS}`,
    [req.params.id, nn(b.name), nn(b.description), nn(b.start_date), nn(b.end_date), nn(b.max_level), nn(b.xp_per_level), nn(b.is_active)]);
  res.json(rows[0]);
}));

router.post("/battle-passes/:id/tiers", validate(S.tierCreate), wrap(async (req, res) => {
  const b = req.body;
  try {
    // level yang sama diperbarui (upsert), sesuai perilaku form admin di frontend
    const { rows } = await query(
      `INSERT INTO battle_pass_tiers (pass_id, level, required_xp, reward_type, reward_label, reward_value)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (pass_id, level) DO UPDATE SET required_xp = EXCLUDED.required_xp,
         reward_type = EXCLUDED.reward_type, reward_label = EXCLUDED.reward_label, reward_value = EXCLUDED.reward_value
       RETURNING id, level, required_xp, reward_type, reward_label, reward_value`,
      [req.params.id, b.level, b.required_xp, b.reward_type, b.reward_label, b.reward_value]);
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23503") throw notFound("Battle Pass");
    throw e;
  }
}));

router.patch("/battle-passes/tiers/:tierId", validate(S.tierPatch), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE battle_pass_tiers SET level = COALESCE($2,level), required_xp = COALESCE($3,required_xp),
       reward_type = COALESCE($4,reward_type), reward_label = COALESCE($5,reward_label), reward_value = COALESCE($6,reward_value)
     WHERE id = $1 RETURNING id, level, required_xp, reward_type, reward_label, reward_value`,
    [req.params.tierId, nn(b.level), nn(b.required_xp), nn(b.reward_type), nn(b.reward_label), nn(b.reward_value)]);
  if (!rows[0]) throw notFound("Level reward");
  res.json(rows[0]);
}));

router.delete("/battle-passes/tiers/:tierId", wrap(async (req, res) => {
  const { rowCount } = await query("DELETE FROM battle_pass_tiers WHERE id = $1", [req.params.tierId]);
  if (!rowCount) throw notFound("Level reward");
  res.json({ ok: true });
}));

// ===================== MISI =====================
router.get("/missions", wrap(async (_req, res) => {
  res.json((await query(`SELECT ${MISSION_COLS} FROM missions ORDER BY CASE cadence WHEN 'daily' THEN 1 WHEN 'weekly' THEN 2 ELSE 3 END, id`)).rows);
}));

router.post("/missions", validate(S.missionCreate), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `INSERT INTO missions (title, description, metric, cadence, target_value, reward_points, reward_xp, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${MISSION_COLS}`,
    [b.title, nn(b.description), b.rule_type, b.cadence, b.target_value, b.reward_points, b.reward_xp, b.is_active]);
  res.status(201).json(rows[0]);
}));

router.patch("/missions/:id", validate(S.missionPatch), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE missions SET title = COALESCE($2,title), description = COALESCE($3,description),
       metric = COALESCE($4,metric), cadence = COALESCE($5,cadence), target_value = COALESCE($6,target_value),
       reward_points = COALESCE($7,reward_points), reward_xp = COALESCE($8,reward_xp), is_active = COALESCE($9,is_active)
     WHERE id = $1 RETURNING ${MISSION_COLS}`,
    [req.params.id, nn(b.title), nn(b.description), nn(b.rule_type), nn(b.cadence), nn(b.target_value),
     nn(b.reward_points), nn(b.reward_xp), nn(b.is_active)]);
  if (!rows[0]) throw notFound("Misi");
  res.json(rows[0]);
}));

router.delete("/missions/:id", wrap(async (req, res) => {
  const { rowCount } = await query("DELETE FROM missions WHERE id = $1", [req.params.id]);
  if (!rowCount) throw notFound("Misi");
  res.json({ ok: true });
}));

// ===================== REWARD =====================
const REWARD_COLS = "id, name, description, points_cost, valid_days, stock, is_active";
router.get("/rewards", wrap(async (_req, res) => {
  res.json((await query(`SELECT ${REWARD_COLS} FROM rewards WHERE deleted_at IS NULL ORDER BY points_cost, id`)).rows);
}));
router.post("/rewards", validate(S.rewardCreate), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `INSERT INTO rewards (name, description, points_cost, valid_days, stock, is_active)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${REWARD_COLS}`,
    [b.name, nn(b.description), b.points_cost, b.valid_days, nn(b.stock), b.is_active]);
  res.status(201).json(rows[0]);
}));
router.patch("/rewards/:id", validate(S.rewardPatch), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE rewards SET name = COALESCE($2,name), description = COALESCE($3,description),
       points_cost = COALESCE($4,points_cost), valid_days = COALESCE($5,valid_days),
       stock = CASE WHEN $6::boolean THEN $7::int ELSE stock END, is_active = COALESCE($8,is_active)
     WHERE id = $1 AND deleted_at IS NULL RETURNING ${REWARD_COLS}`,
    [req.params.id, nn(b.name), nn(b.description), nn(b.points_cost), nn(b.valid_days), "stock" in b, nn(b.stock), nn(b.is_active)]);
  if (!rows[0]) throw notFound("Reward");
  res.json(rows[0]);
}));
router.delete("/rewards/:id", wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE rewards SET deleted_at = NOW(), is_active = FALSE WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
  if (!rowCount) throw notFound("Reward");
  res.json({ ok: true });
}));

// ===================== HADIAH ROULETTE =====================
const PRIZE_COLS = "id, label, prize_type, value, weight, color_hex, text_color, is_active";
router.get("/roulette-prizes", wrap(async (_req, res) => {
  res.json((await query(`SELECT ${PRIZE_COLS} FROM spin_prizes WHERE deleted_at IS NULL ORDER BY id`)).rows);
}));
router.post("/roulette-prizes", validate(S.prizeCreate), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `INSERT INTO spin_prizes (label, prize_type, value, weight, color_hex, text_color, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${PRIZE_COLS}`,
    [b.label, b.prize_type, b.value, b.weight, b.color_hex, b.text_color, b.is_active]);
  res.status(201).json(rows[0]);
}));
router.patch("/roulette-prizes/:id", validate(S.prizePatch), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE spin_prizes SET label = COALESCE($2,label), prize_type = COALESCE($3,prize_type), value = COALESCE($4,value),
       weight = COALESCE($5,weight), color_hex = COALESCE($6,color_hex), text_color = COALESCE($7,text_color),
       is_active = COALESCE($8,is_active)
     WHERE id = $1 AND deleted_at IS NULL RETURNING ${PRIZE_COLS}`,
    [req.params.id, nn(b.label), nn(b.prize_type), nn(b.value), nn(b.weight), nn(b.color_hex), nn(b.text_color), nn(b.is_active)]);
  if (!rows[0]) throw notFound("Hadiah roulette");
  res.json(rows[0]);
}));
router.delete("/roulette-prizes/:id", wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE spin_prizes SET deleted_at = NOW(), is_active = FALSE WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
  if (!rowCount) throw notFound("Hadiah roulette");
  res.json({ ok: true });
}));

// ===================== PROMO & PENGUMUMAN =====================
const PROMO_COLS = "id, code, tag, title, description, bonus_points, start_date::text AS start_date, end_date::text AS end_date, is_active";
router.get("/promos", wrap(async (_req, res) => {
  res.json((await query(`SELECT ${PROMO_COLS} FROM promos ORDER BY id DESC`)).rows);
}));
router.post("/promos", validate(S.promoCreate), wrap(async (req, res) => {
  const b = req.body;
  if (await isPast(b.end_date)) throw new HttpError(400, "Tanggal kedaluwarsa sudah lewat dari hari ini.", "VALIDATION_ERROR");
  try {
    const { rows } = await query(
      `INSERT INTO promos (code, tag, title, description, bonus_points, start_date, end_date, is_active, requires_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING ${PROMO_COLS}`,
      [b.code, nn(b.tag), b.title, nn(b.description), b.bonus_points, b.start_date, b.end_date, b.is_active]);
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Kode promo sudah dipakai.", "CONFLICT");
    throw e;
  }
}));
router.patch("/promos/:id", validate(S.promoPatch), wrap(async (req, res) => {
  const b = req.body;
  const cur = (await query("SELECT start_date, end_date FROM promos WHERE id = $1", [req.params.id])).rows[0];
  if (!cur) throw notFound("Promo");
  const start = b.start_date ?? cur.start_date, end = b.end_date ?? cur.end_date;
  if (start && end && new Date(end) < new Date(start))
    throw new HttpError(400, "Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal mulai.", "VALIDATION_ERROR");
  if (b.end_date && (await isPast(b.end_date))) throw new HttpError(400, "Tanggal kedaluwarsa sudah lewat dari hari ini.", "VALIDATION_ERROR");
  const { rows } = await query(
    `UPDATE promos SET code = COALESCE($2,code), tag = COALESCE($3,tag), title = COALESCE($4,title),
       description = COALESCE($5,description), bonus_points = COALESCE($6,bonus_points),
       start_date = COALESCE($7,start_date), end_date = COALESCE($8,end_date), is_active = COALESCE($9,is_active)
     WHERE id = $1 RETURNING ${PROMO_COLS}`,
    [req.params.id, nn(b.code), nn(b.tag), nn(b.title), nn(b.description), nn(b.bonus_points), nn(b.start_date), nn(b.end_date), nn(b.is_active)]);
  res.json(rows[0]);
}));
router.delete("/promos/:id", wrap(async (req, res) => {
  const { rowCount } = await query("DELETE FROM promos WHERE id = $1", [req.params.id]);
  if (!rowCount) throw notFound("Promo");
  res.json({ ok: true });
}));

// ===================== PENGATURAN KONVERSI POIN/XP =====================
router.put("/settings/conversion", validate(S.conversion), wrap(async (req, res) => {
  const b = req.body;
  await setSetting({ query }, "conversion_ratio", { idrPerUnit: b.idr_per_unit, pointsPerUnit: b.points_per_unit, xpPerUnit: b.xp_per_unit });
  res.json(await getConversion({ query }));
}));

// ===================== ANALITIK ENGAGEMENT =====================
// redemption rate    = % member yang pernah menukar reward
// mission completion = % member yang pernah menyelesaikan (mengklaim) misi
router.get("/analytics", wrap(async (_req, res) => {
  const day = "(created_at AT TIME ZONE 'Asia/Jakarta')::date";
  const [t, days, top, tiers, pos] = await Promise.all([
    query(`SELECT
      (SELECT COUNT(*) FROM members)::int AS members,
      (SELECT COUNT(DISTINCT member_id) FROM redemptions)::int AS members_redeemed,
      (SELECT COUNT(DISTINCT member_id) FROM mission_claims)::int AS members_mission,
      (SELECT COUNT(*) FROM transactions WHERE ${day} = (NOW() AT TIME ZONE 'Asia/Jakarta')::date)::int AS transactions_today,
      (SELECT COALESCE(SUM(total),0) FROM transactions WHERE ${day} = (NOW() AT TIME ZONE 'Asia/Jakarta')::date)::int AS revenue_today,
      (SELECT COUNT(*) FROM transactions WHERE created_at >= NOW() - INTERVAL '30 days')::int AS transactions_30d,
      (SELECT COALESCE(SUM(total),0) FROM transactions WHERE created_at >= NOW() - INTERVAL '30 days')::int AS revenue_30d,
      (SELECT COALESCE(SUM(points),0) FROM members)::int AS points_outstanding,
      (SELECT COUNT(*) FROM vouchers WHERE used_at IS NULL AND expires_at > NOW())::int AS active_vouchers,
      (SELECT COUNT(*) FROM ingredients WHERE is_active AND current_stock <= min_stock)::int AS low_stock_ingredients`),
    query(`SELECT ${day}::text AS day, COUNT(*)::int AS transactions, COALESCE(SUM(total),0)::int AS revenue
           FROM transactions WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY 1 ORDER BY 1`),
    query(`SELECT mi.name, SUM(ti.qty)::int AS qty FROM transaction_items ti
           JOIN transactions t ON t.id = ti.transaction_id JOIN menu_items mi ON mi.id = ti.menu_item_id
           WHERE t.created_at >= NOW() - INTERVAL '30 days' GROUP BY mi.name ORDER BY qty DESC LIMIT 5`),
    query(`SELECT lv.name AS tier, COUNT(m.user_id)::int AS members FROM levels lv
           LEFT JOIN members m ON m.level_id = lv.id GROUP BY lv.name, lv.min_xp ORDER BY lv.min_xp`),
    query(`SELECT COUNT(*)::int AS transactions_pos_total, COALESCE(SUM(t.total), 0) AS revenue_pos_total
           FROM transactions t JOIN users c ON c.id = t.cashier_id WHERE ${POS_TRANSACTION_FILTER}`),
  ]);
  const r = t.rows[0], pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  res.json({ ...r, ...pos.rows[0], redemption_rate_pct: pct(r.members_redeemed, r.members),
    mission_completion_rate_pct: pct(r.members_mission, r.members),
    tier_distribution: tiers.rows, last_7_days: days.rows, top_menu_30d: top.rows });
}));

// ===================== FORECAST BAHAN BAKU =====================
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const r2 = (n) => Math.round(n * 100) / 100;
const GRAMS = { unit: "kg", factor: 1000 };
const DISPLAY = { g: GRAMS, gram: GRAMS, ml: { unit: "L", factor: 1000 } };

// Prediksi sederhana (baseline) dari riwayat pemakaian 28 hari; memakai backend-ai bila AI_ENABLED=true.
// Angka dikonversi ke satuan tampilan (gram -> kg, ml -> L); `factor` untuk konversi balik saat opname stok.
router.get("/forecast", wrap(async (_req, res) => {
  const use = "sm.type IN ('out','waste','production') AND sm.created_at <= NOW()";
  const [ings, last14, byDow, hist, calendar] = await Promise.all([
    query(`SELECT id, name, unit, current_stock, min_stock FROM ingredients WHERE is_active ORDER BY name`),
    query(`SELECT sm.ingredient_id, SUM(ABS(sm.qty)) AS total FROM stock_movements sm
           WHERE ${use} AND sm.created_at >= NOW() - INTERVAL '14 days' GROUP BY 1`),
    query(`SELECT sm.ingredient_id, EXTRACT(ISODOW FROM sm.created_at AT TIME ZONE 'Asia/Jakarta')::int AS dow,
                  SUM(ABS(sm.qty)) AS total FROM stock_movements sm
           WHERE ${use} AND sm.created_at >= NOW() - INTERVAL '28 days' GROUP BY 1, 2`),
    query(`SELECT (sm.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS date, sm.ingredient_id, SUM(ABS(sm.qty)) AS qty
           FROM stock_movements sm WHERE ${use} AND sm.created_at >= NOW() - INTERVAL '90 days' GROUP BY 1, 2 ORDER BY 1`),
    query(`SELECT day::text AS date, EXTRACT(ISODOW FROM day)::int AS dow
           FROM (SELECT (NOW() AT TIME ZONE 'Asia/Jakarta')::date + n AS day FROM generate_series(1, 7) AS n) dates
           ORDER BY day`),
  ]);
  const avg = Object.fromEntries(last14.rows.map((r) => [r.ingredient_id, Number(r.total) / 14]));
  const dow = {};
  for (const r of byDow.rows) (dow[r.ingredient_id] ??= {})[r.dow] = Number(r.total) / 4;

  const items = ings.rows.map((i) => {
    const d = DISPLAY[i.unit.trim().toLowerCase()] || { unit: i.unit, factor: 1 };
    const a = (avg[i.id] ?? 0) / d.factor, stock = Number(i.current_stock) / d.factor;
    const series = dow[i.id] ? calendar.rows.map(({ date, dow: weekday }) => ({
      date, day: DAYS[weekday - 1], forecast: r2((dow[i.id][weekday] ?? avg[i.id] ?? 0) / d.factor),
    })) : [];
    return {
      id: i.id, name: i.name, unit: d.unit, factor: d.factor,
      current_stock: stock, min_stock: Number(i.min_stock) / d.factor,
      avg_daily_usage: r2(a), weekly_need_estimate: r2(series.reduce((s, x) => s + x.forecast, 0)),
      days_left: a > 0 ? r2(stock / a) : null, low_stock: Number(i.current_stock) <= Number(i.min_stock),
      daily_series: series,
    };
  });
  const critical_alerts = items.filter((i) => i.days_left !== null && i.days_left <= 2).map((i) => ({
    ingredient_id: i.id, name: i.name, estimated_days_remaining: i.days_left,
    severity: i.days_left <= 1 ? "CRITICAL" : "WARNING" }));

  // AI hanya memperkaya ringkasan; tabel memakai baseline di atas.
  // Jangan blokir halaman belasan detik menunggu backtest di STB:
  // beri AI 3 detik, selebihnya tampilkan baseline (hasil AI yang
  // selesai belakangan masuk cache backend-ai untuk muatan berikutnya).
  const ai = await callAI("/ai/forecast/ingredients", {
    usage_history: hist.rows.map((h) => ({ date: h.date, ingredient_id: String(h.ingredient_id), qty: Number(h.qty) })),
    current_stocks: ings.rows.map((i) => ({ ingredient_id: String(i.id), name: i.name, stock: Number(i.current_stock), unit: i.unit })),
    horizon_days: 7,
  }, 3000);
  res.json({ source: ai ? "ai" : "baseline", items, critical_alerts, ai });
}));

export default router;
