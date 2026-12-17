import { Router } from "express";
import { query } from "../db.js";
import { authenticate, memberOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";

const router = Router();

// GET /api/rewards  -> katalog reward aktif
router.get("/", authenticate, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, name, description, points_cost, valid_days, stock, is_active FROM rewards
     WHERE is_active AND deleted_at IS NULL ORDER BY points_cost, id`);
  res.json(rows);
}));

// POST /api/rewards/:id/redeem  (member) -> tukar poin menjadi Voucher QR (atomik + cek saldo)
router.post("/:id/redeem", ...memberOnly, wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const mem = (await c.query("SELECT points FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id])).rows[0];
    if (!mem) throw new HttpError(404, "Data member tidak ditemukan", "MEMBER_NOT_FOUND");
    const reward = (await c.query(
      `SELECT id, name, points_cost, valid_days, stock FROM rewards
       WHERE id = $1 AND is_active AND deleted_at IS NULL FOR UPDATE`, [req.params.id])).rows[0];
    if (!reward) throw new HttpError(404, "Reward tidak ditemukan", "NOT_FOUND");
    if (reward.stock !== null && reward.stock <= 0) throw new HttpError(409, "Stok reward habis.", "OUT_OF_STOCK");
    if (mem.points < reward.points_cost)
      throw new HttpError(400, `Poin tidak cukup (punya ${mem.points}, butuh ${reward.points_cost}).`, "INSUFFICIENT_POINTS");

    if (reward.stock !== null) await c.query("UPDATE rewards SET stock = stock - 1 WHERE id = $1", [reward.id]);
    await applyPoints(c, req.user.id, { type: "redeem", points: -reward.points_cost, note: `Tukar: ${reward.name}` });
    const rd = (await c.query(
      `INSERT INTO redemptions (member_id, reward_id, points_spent, status) VALUES ($1,$2,$3,'approved')
       RETURNING id, points_spent, created_at`, [req.user.id, reward.id, reward.points_cost])).rows[0];
    const voucher = await issueVoucher(c, { memberId: req.user.id, label: reward.name, source: "redeem", days: reward.valid_days });
    return { ...rd, reward: reward.name, voucher };
  });
  res.status(201).json(result);
}));

export default router;
