import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";

const router = Router();

const STATUSES = ["pending", "approved", "rejected", "used"];
// Alur status penukaran
const NEXT = { pending: ["approved", "rejected", "used"], approved: ["used", "rejected"] };

// GET /api/rewards  -> katalog hadiah aktif
router.get("/", authenticate, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, name, description, points_cost, stock FROM rewards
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

// GET /api/rewards/redemptions?status=pending  (kasir/admin)
router.get("/redemptions", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const status = req.query.status || null;
  if (status && !STATUSES.includes(status)) throw new HttpError(400, "status tidak valid");
  const { rows } = await query(
    `SELECT rd.id, rd.status, rd.points_spent, rd.created_at,
            rw.name AS reward, u.name AS member_name, m.member_code
     FROM redemptions rd
     JOIN rewards rw ON rw.id = rd.reward_id
     JOIN members m ON m.user_id = rd.member_id
     JOIN users u ON u.id = m.user_id
     WHERE ($1::text IS NULL OR rd.status::text = $1)
     ORDER BY rd.created_at DESC LIMIT 100`,
    [status]
  );
  res.json(rows);
}));

// PATCH /api/rewards/redemptions/:id  body: { status }  (kasir/admin)
router.patch("/redemptions/:id", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) throw new HttpError(400, "status tidak valid");

  const result = await withTx(async (c) => {
    const { rows } = await c.query("SELECT * FROM redemptions WHERE id = $1 FOR UPDATE", [req.params.id]);
    const rd = rows[0];
    if (!rd) throw new HttpError(404, "Penukaran tidak ditemukan");
    if (!NEXT[rd.status]?.includes(status))
      throw new HttpError(400, `Status ${rd.status} tidak bisa diubah ke ${status}`);

    if (status === "rejected") {
      // kembalikan poin dan stok
      await applyPoints(c, rd.member_id, {
        type: "adjust", points: rd.points_spent, note: "Refund: penukaran ditolak",
      });
      await c.query("UPDATE rewards SET stock = stock + 1 WHERE id = $1 AND stock IS NOT NULL", [rd.reward_id]);
    }
    const upd = await c.query(
      "UPDATE redemptions SET status = $2 WHERE id = $1 RETURNING id, status",
      [rd.id, status]
    );
    return upd.rows[0];
  });
  res.json(result);
}));

// POST /api/rewards/:id/redeem  (member) -> tukar poin dengan hadiah
router.post("/:id/redeem", authenticate, requireRole("member"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const mem = await c.query("SELECT points FROM members WHERE user_id = $1 FOR UPDATE", [req.user.id]);
    if (!mem.rows[0]) throw new HttpError(404, "Data member tidak ditemukan");

    const r = await c.query(
      "SELECT id, name, points_cost, stock FROM rewards WHERE id = $1 AND is_active FOR UPDATE",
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
      `INSERT INTO redemptions (member_id, reward_id, points_spent)
       VALUES ($1, $2, $3) RETURNING id, status, points_spent, created_at`,
      [req.user.id, reward.id, reward.points_cost]
    );
    return { ...rd.rows[0], reward: reward.name };
  });
  res.status(201).json(result);
}));

// ---------- ADMIN ----------
// POST /api/rewards
router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { name, description = null, points_cost, stock = null } = req.body;
  if (!name || !(points_cost > 0)) throw new HttpError(400, "name dan points_cost (> 0) wajib");
  const { rows } = await query(
    "INSERT INTO rewards (name, description, points_cost, stock) VALUES ($1,$2,$3,$4) RETURNING *",
    [name, description, points_cost, stock]
  );
  res.status(201).json(rows[0]);
}));

// PUT /api/rewards/:id
router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE rewards SET
       name = COALESCE($2, name), description = COALESCE($3, description),
       points_cost = COALESCE($4, points_cost), stock = COALESCE($5, stock),
       is_active = COALESCE($6, is_active)
     WHERE id = $1 RETURNING *`,
    [req.params.id, b.name ?? null, b.description ?? null, b.points_cost ?? null,
     b.stock ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Hadiah tidak ditemukan");
  res.json(rows[0]);
}));

export default router;
