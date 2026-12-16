import { Router } from "express";
import { randomInt } from "crypto";
import { query } from "../db.js";
import { memberOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";
import { checkAchievements } from "../lib/achievements.js";
import { getSpinCost } from "../lib/settings.js";

const router = Router();
const SPIN_VOUCHER_DAYS = 14; // masa berlaku voucher hasil roulette (sesuai frontend)
const PRIZE_COLS = "id, label, prize_type, value, weight, color_hex, text_color, is_active";
const ACTIVE = "is_active AND deleted_at IS NULL";

// GET /api/roulette/prizes (publik) -> irisan roda; urutan = indeks animasi frontend
router.get("/prizes", wrap(async (_req, res) => {
  const { rows } = await query(`SELECT ${PRIZE_COLS} FROM spin_prizes WHERE ${ACTIVE} ORDER BY id`);
  res.json({ spin_cost: await getSpinCost({ query }), prizes: rows });
}));

// GET /api/roulette/history  (member)
router.get("/history", ...memberOnly, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT sl.id, sp.id AS prize_id, sp.label, sp.prize_type, sp.value, sp.color_hex, sl.spun_at
     FROM spin_logs sl JOIN spin_prizes sp ON sp.id = sl.prize_id
     WHERE sl.member_id = $1 ORDER BY sl.spun_at DESC, sl.id DESC LIMIT 30`, [req.user.id]);
  res.json(rows);
}));

// POST /api/roulette/spin  (member)
// Server-authoritative: saldo dikunci (FOR UPDATE), poin dipotong, hadiah dipilih berbobot di server,
// lalu indeks pemenang dikirim ke animasi frontend.
router.post("/spin", ...memberOnly, wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const cost = await getSpinCost(c);
    const mem = (await c.query("SELECT points FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id])).rows[0];
    if (!mem) throw new HttpError(404, "Data member tidak ditemukan", "MEMBER_NOT_FOUND");
    if (mem.points < cost)
      throw new HttpError(400, `Saldo poin tidak mencukupi untuk memutar roulette (butuh ${cost} poin).`, "INSUFFICIENT_POINTS");

    const prizes = (await c.query(`SELECT ${PRIZE_COLS} FROM spin_prizes WHERE ${ACTIVE} ORDER BY id`)).rows;
    if (!prizes.length) throw new HttpError(503, "Hadiah roulette belum diatur oleh Admin.", "NOT_CONFIGURED");

    const total = prizes.reduce((s, p) => s + p.weight, 0);
    let roll = randomInt(total);
    const winningIndex = prizes.findIndex((p) => (roll -= p.weight) < 0);
    const prize = prizes[winningIndex];

    await applyPoints(c, req.user.id, { type: "spin", points: -cost, note: "Biaya putar roulette" });
    await c.query("INSERT INTO spin_logs (member_id, prize_id) VALUES ($1,$2)", [req.user.id, prize.id]);

    let voucher = null;
    const note = `Roulette: ${prize.label}`;
    if (prize.prize_type === "points" && prize.value > 0) await applyPoints(c, req.user.id, { type: "spin", points: prize.value, note });
    else if (prize.prize_type === "xp" && prize.value > 0) await applyPoints(c, req.user.id, { type: "spin", xp: prize.value, note });
    else if (prize.prize_type === "voucher")
      voucher = await issueVoucher(c, { memberId: req.user.id, label: prize.label, value: prize.value, source: "roulette", days: SPIN_VOUCHER_DAYS });

    const after = (await c.query("SELECT points FROM members WHERE user_id = $1", [req.user.id])).rows[0];
    return { winning_index: winningIndex, cost, prize, voucher, points_after: after.points,
      achievements_unlocked: await checkAchievements(c, req.user.id) };
  });
  res.json(result);
}));

export default router;
