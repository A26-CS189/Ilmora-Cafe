import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { issueVoucher } from "../lib/vouchers.js";

const router = Router();

// GET /api/rewards  -> katalog hadiah aktif
router.get("/", authenticate, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, name, description, points_cost, valid_days, stock FROM rewards
     WHERE is_active ORDER BY points_cost, id`
  );
  res.json(rows);
}));

// GET /api/rewards/my-redemptions  (member)
router.get("/my-redemptions", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT rd.id, rw.name AS reward, rd.points_spent, rd.status, rd.created_at
     FROM redemptions rd JOIN rewards rw ON rw.id = rd.reward_id
     WHERE rd.member_id = $1 ORDER BY rd.created_at DESC LIMIT 50`,
    [req.user.id]
  );
  res.json(rows);
}));

// POST /api/rewards/:id/redeem  (member) -> tukar poin, member menerima VOUCHER
router.post("/:id/redeem", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const mem = await c.query("SELECT points FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);
    if (!mem.rows[0]) throw new HttpError(404, "Data member tidak ditemukan");

    const r = await c.query(
      "SELECT id, name, points_cost, valid_days, stock FROM rewards WHERE id = $1 AND is_active FOR UPDATE",
      [req.params.id]
    );
    const reward = r.rows[0];
    if (!reward) throw new HttpError(404, "Hadiah tidak ditemukan");
    if (reward.stock !== null && reward.stock <= 0) throw new HttpError(409, "Stok hadiah habis");
    if (mem.rows[0].points < reward.points_cost)
      throw new HttpError(400, `Poin tidak cukup (punya ${mem.rows[0].points}, butuh ${reward.points_cost})`);

    if (reward.stock !== null)
      await c.query("UPDATE rewards SET stock = stock - 1 WHERE id = $1", [reward.id]);

    await applyPoints(c, req.user.id, {
      type: "redeem", points: -reward.points_cost, note: `Tukar: ${reward.name}`,
    });
    const rd = await c.query(
      `INSERT INTO redemptions (member_id, reward_id, points_spent, status)
       VALUES ($1, $2, $3, 'approved') RETURNING id, status, points_spent, created_at`,
      [req.user.id, reward.id, reward.points_cost]
    );
    const voucher = await issueVoucher(c, {
      memberId: req.user.id, label: reward.name, source: "redeem", days: reward.valid_days,
    });
    return { ...rd.rows[0], reward: reward.name, voucher };
  });
  res.status(201).json(result);
}));

// ---------- ADMIN ----------
router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { name, description = null, points_cost, valid_days = 14, stock = null } = req.body;
  if (!name || !(points_cost > 0)) throw new HttpError(400, "name dan points_cost (> 0) wajib");
  const { rows } = await query(
    `INSERT INTO rewards (name, description, points_cost, valid_days, stock)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name, description, points_cost, valid_days, stock]
  );
  res.status(201).json(rows[0]);
}));

router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE rewards SET
       name = COALESCE($2, name), description = COALESCE($3, description),
       points_cost = COALESCE($4, points_cost), valid_days = COALESCE($5, valid_days),
       stock = COALESCE($6, stock), is_active = COALESCE($7, is_active)
     WHERE id = $1 RETURNING *`,
    [req.params.id, b.name ?? null, b.description ?? null, b.points_cost ?? null,
     b.valid_days ?? null, b.stock ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Hadiah tidak ditemukan");
  res.json(rows[0]);
}));

export default router;
