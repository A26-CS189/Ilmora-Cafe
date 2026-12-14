import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";

const router = Router();

const STATUS = `CASE WHEN v.used_at IS NOT NULL THEN 'used'
                     WHEN v.expires_at < NOW() THEN 'expired' ELSE 'active' END`;

// GET /api/vouchers/my  (member) -> voucher milik sendiri
router.get("/my", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT v.id, v.code, v.label, v.value, v.source, v.expires_at, v.used_at, ${STATUS} AS status
     FROM vouchers v WHERE v.member_id = $1 ORDER BY v.created_at DESC, v.id DESC`,
    [req.user.id]
  );
  res.json(rows);
}));

// GET /api/vouchers?status=active|used|expired  (admin) -> semua voucher
router.get("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT * FROM (
       SELECT v.id, v.code, v.label, v.value, v.source, v.expires_at, v.used_at, ${STATUS} AS status,
              u.name AS member_name, m.member_code, r.name AS redeemed_by
       FROM vouchers v
       JOIN members m ON m.user_id = v.member_id
       JOIN users u ON u.id = v.member_id
       LEFT JOIN users r ON r.id = v.redeemed_by
     ) x WHERE ($1::text IS NULL OR x.status = $1)
     ORDER BY x.id DESC LIMIT 200`,
    [req.query.status || null]
  );
  res.json(rows);
}));

// GET /api/vouchers/:code  (kasir/admin) -> cek voucher sebelum dipakai
router.get("/:code", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT v.code, v.label, v.value, v.source, v.expires_at, v.used_at, ${STATUS} AS status,
            u.name AS member_name, m.member_code
     FROM vouchers v JOIN members m ON m.user_id = v.member_id JOIN users u ON u.id = v.member_id
     WHERE v.code = UPPER($1)`,
    [req.params.code]
  );
  if (!rows[0]) throw new HttpError(404, "Voucher tidak ditemukan");
  res.json(rows[0]);
}));

// POST /api/vouchers/:code/use  (kasir/admin)  body: { member_code? }
router.post("/:code/use", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const result = await withTx(async (c) => {
    const { rows } = await c.query(
      `SELECT v.id, v.code, v.label, v.used_at, v.expires_at, m.member_code
       FROM vouchers v JOIN members m ON m.user_id = v.member_id
       WHERE v.code = UPPER($1) FOR UPDATE OF v`,
      [req.params.code]
    );
    const v = rows[0];
    if (!v) throw new HttpError(404, "Voucher tidak ditemukan");
    if (v.used_at) throw new HttpError(409, "Voucher sudah dipakai");
    if (new Date(v.expires_at) < new Date()) throw new HttpError(410, "Voucher sudah kedaluwarsa");
    if (req.body.member_code && req.body.member_code.toUpperCase() !== v.member_code)
      throw new HttpError(400, "Voucher ini bukan milik member tersebut");

    const upd = await c.query(
      `UPDATE vouchers SET used_at = NOW(), redeemed_by = $2 WHERE id = $1
       RETURNING code, label, used_at`,
      [v.id, req.user.id]
    );
    return upd.rows[0];
  });
  res.json(result);
}));

export default router;
