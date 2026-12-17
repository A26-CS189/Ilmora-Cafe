import { Router } from "express";
import { query } from "../db.js";
import { memberOnly } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";
import { validate } from "../lib/validate.js";
import * as S from "../lib/schemas.js";
import { MEMBER_COLS, MEMBER_FROM, memberById } from "../lib/members.js";

const router = Router();
router.use(...memberOnly);

const ITEMS_SUMMARY = `COALESCE((SELECT string_agg(ti.qty || 'x ' || mi.name, ', ' ORDER BY ti.id)
  FROM transaction_items ti JOIN menu_items mi ON mi.id = ti.menu_item_id
  WHERE ti.transaction_id = t.id), 'Transaksi Nominal Kasir')`;

// GET /api/me/dashboard -> profil, saldo poin, XP, tier, progres Battle Pass, promo
router.get("/dashboard", wrap(async (req, res) => {
  const profile = await memberById({ query }, req.user.id);
  if (!profile) throw new HttpError(404, "Data member tidak ditemukan", "MEMBER_NOT_FOUND");
  const bp = (await query(
    `SELECT id, name, max_level, xp_per_level FROM battle_passes WHERE is_active ORDER BY id DESC LIMIT 1`)).rows[0];
  const level = bp ? Math.min(bp.max_level, Math.floor(profile.pass_xp / bp.xp_per_level)) : 0;
  const promos = (await query(
    `SELECT id, code, tag, title, description, bonus_points, start_date::text AS start_date, end_date::text AS end_date
     FROM promos WHERE is_active AND (end_date IS NULL OR end_date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)
     ORDER BY id DESC`)).rows;
  const vouchers = (await query(
    `SELECT COUNT(*)::int AS n FROM vouchers WHERE member_id = $1 AND used_at IS NULL AND expires_at > NOW()`, [req.user.id])).rows[0];
  res.json({
    profile,
    battle_pass: bp && { ...bp, pass_xp: profile.pass_xp, level,
      xp_to_next_level: level >= bp.max_level ? 0 : bp.xp_per_level - (profile.pass_xp % bp.xp_per_level) },
    active_vouchers: vouchers.n,
    promos,
  });
}));

// GET /api/me/transactions?page=1&limit=20
router.get("/transactions", wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const total = (await query("SELECT COUNT(*)::int AS n FROM transactions WHERE member_id = $1", [req.user.id])).rows[0].n;
  const { rows } = await query(
    `SELECT t.id, t.receipt_no, ${ITEMS_SUMMARY} AS items_summary, t.total AS amount, t.payment,
            t.points_earned, t.xp_earned, t.bonus_points, c.name AS cashier_name, t.created_at
     FROM transactions t JOIN users c ON c.id = t.cashier_id
     WHERE t.member_id = $1 ORDER BY t.created_at DESC, t.id DESC LIMIT $2 OFFSET $3`,
    [req.user.id, limit, (page - 1) * limit]
  );
  res.locals.meta = { page, limit, total };
  res.json(rows);
}));

// GET /api/me/vouchers -> voucher aktif, terpakai, dan kedaluwarsa (+ payload QR)
router.get("/vouchers", wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT v.id, v.code, 'ILMORA-VOUCHER:' || v.code AS qr_payload, v.label, v.value, v.source, v.expires_at, v.used_at,
            CASE WHEN v.used_at IS NOT NULL THEN 'used' WHEN v.expires_at < NOW() THEN 'expired' ELSE 'active' END AS status,
            r.name AS redeemed_by
     FROM vouchers v LEFT JOIN users r ON r.id = v.redeemed_by
     WHERE v.member_id = $1 ORDER BY v.created_at DESC, v.id DESC`, [req.user.id]);
  res.json(rows);
}));

// GET /api/me/achievements
router.get("/achievements", wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.code, a.title, a.description, a.badge,
            (ma.member_id IS NOT NULL) AS unlocked, ma.unlocked_at
     FROM achievements a
     LEFT JOIN member_achievements ma ON ma.achievement_id = a.id AND ma.member_id = $1
     ORDER BY a.id`, [req.user.id]);
  res.json(rows);
}));

// PATCH /api/me/profile  body: { name, phone }
router.patch("/profile", validate(S.profile), wrap(async (req, res) => {
  await query("UPDATE users SET name = $2, phone = $3 WHERE id = $1",
    [req.user.id, req.body.name, req.body.phone || null]);
  res.json(await memberById({ query }, req.user.id));
}));

export default router;
