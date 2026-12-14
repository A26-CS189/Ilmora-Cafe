import { Router } from "express";
import { randomInt } from "crypto";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";
import { checkAchievements } from "../lib/achievements.js";

const router = Router();

// Aturan roulette (ubah sesuai kesepakatan tim)
const DAILY_SPIN_LIMIT = 1;      // jatah spin per hari per member
const SPIN_VOUCHER_DAYS = 7;     // masa berlaku voucher hasil roulette

const SPUN_TODAY = `SELECT COUNT(*)::int AS n FROM spin_logs
  WHERE member_id = $1
    AND (spun_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date`;

// GET /api/spin/prizes  -> irisan roda (label + warna)
router.get("/prizes", wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, label, prize_type, value, weight, color_hex, text_color
     FROM spin_prizes WHERE is_active ORDER BY id`
  );
  res.json(rows);
}));

// GET /api/spin/status  (member)
router.get("/status", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(SPUN_TODAY, [req.user.id]);
  res.json({ daily_limit: DAILY_SPIN_LIMIT, spins_left: Math.max(0, DAILY_SPIN_LIMIT - rows[0].n) });
}));

// GET /api/spin/history  (member)
router.get("/history", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT sl.id, sp.label, sp.prize_type, sp.value, sl.spun_at
     FROM spin_logs sl JOIN spin_prizes sp ON sp.id = sl.prize_id
     WHERE sl.member_id = $1 ORDER BY sl.spun_at DESC LIMIT 20`,
    [req.user.id]
  );
  res.json(rows);
}));

// POST /api/spin  (member) -> putar roda; hasil ditentukan di server
router.post("/", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    await c.query("SELECT 1 FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);

    const used = (await c.query(SPUN_TODAY, [req.user.id])).rows[0].n;
    if (used >= DAILY_SPIN_LIMIT)
      throw new HttpError(429, "Jatah spin hari ini sudah habis, coba lagi besok");

    const { rows: prizes } = await c.query(
      "SELECT id, label, prize_type, value, weight FROM spin_prizes WHERE is_active ORDER BY id"
    );
    if (!prizes.length) throw new HttpError(503, "Hadiah spin belum diatur");

    const total = prizes.reduce((s, p) => s + p.weight, 0);
    let roll = randomInt(total);
    const prize = prizes.find((p) => (roll -= p.weight) < 0);

    await c.query("INSERT INTO spin_logs (member_id, prize_id) VALUES ($1, $2)", [req.user.id, prize.id]);

    let voucher = null;
    const note = `Lucky Spin: ${prize.label}`;
    if (prize.prize_type === "points" && prize.value > 0)
      await applyPoints(c, req.user.id, { type: "spin", points: prize.value, note });
    else if (prize.prize_type === "xp" && prize.value > 0)
      await applyPoints(c, req.user.id, { type: "spin", xp: prize.value, note });
    else if (prize.prize_type === "voucher")
      voucher = await issueVoucher(c, {
        memberId: req.user.id, label: prize.label, value: prize.value, source: "roulette", days: SPIN_VOUCHER_DAYS,
      });

    const unlocked = await checkAchievements(c, req.user.id);
    return {
      prize: { id: prize.id, label: prize.label, type: prize.prize_type, value: prize.value },
      voucher,
      spins_left: DAILY_SPIN_LIMIT - used - 1,
      achievements_unlocked: unlocked,
    };
  });
  res.json(result);
}));

// ---------- ADMIN ----------
const TYPES = ["points", "xp", "voucher", "none"];

router.post("/prizes", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { label, prize_type, value = 0, weight = 1, color_hex = "#286B80", text_color = "#FFFFFF" } = req.body;
  if (!label || !TYPES.includes(prize_type) || !(weight > 0))
    throw new HttpError(400, `label, prize_type (${TYPES.join(" / ")}), weight > 0 wajib`);
  const { rows } = await query(
    `INSERT INTO spin_prizes (label, prize_type, value, weight, color_hex, text_color)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [label, prize_type, value, weight, color_hex, text_color]
  );
  res.status(201).json(rows[0]);
}));

router.put("/prizes/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  if (b.prize_type !== undefined && !TYPES.includes(b.prize_type))
    throw new HttpError(400, `prize_type harus salah satu dari: ${TYPES.join(", ")}`);
  const { rows } = await query(
    `UPDATE spin_prizes SET
       label = COALESCE($2, label), prize_type = COALESCE($3, prize_type),
       value = COALESCE($4, value), weight = COALESCE($5, weight),
       color_hex = COALESCE($6, color_hex), text_color = COALESCE($7, text_color),
       is_active = COALESCE($8, is_active)
     WHERE id = $1 RETURNING *`,
    [req.params.id, b.label ?? null, b.prize_type ?? null, b.value ?? null, b.weight ?? null,
     b.color_hex ?? null, b.text_color ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Hadiah spin tidak ditemukan");
  res.json(rows[0]);
}));

export default router;
