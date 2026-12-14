import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";

const router = Router();

const ITEMS_SUMMARY = `(SELECT string_agg(ti.qty || 'x ' || mi.name, ', ' ORDER BY ti.id)
  FROM transaction_items ti JOIN menu_items mi ON mi.id = ti.menu_item_id
  WHERE ti.transaction_id = t.id)`;

// GET /api/members/me  -> profil member, tier, poin, XP
router.get("/me", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT u.name, u.email, u.phone, m.member_code, m.points, m.xp, m.pass_xp, m.visits,
            lv.name AS level, m.joined_at
     FROM members m JOIN users u ON u.id = m.user_id
     LEFT JOIN levels lv ON lv.id = m.level_id
     WHERE m.user_id = $1`,
    [req.user.id]
  );
  res.json(rows[0]);
}));

// GET /api/members/me/transactions
router.get("/me/transactions", authenticate, requireRole("member"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT t.id, t.receipt_no, ${ITEMS_SUMMARY} AS items_summary, t.total, t.payment,
            t.points_earned, t.xp_earned, t.created_at
     FROM transactions t WHERE t.member_id = $1 ORDER BY t.created_at DESC, t.id DESC LIMIT 50`,
    [req.user.id]
  );
  res.json(rows);
}));

// GET /api/members/leaderboard  -> top 10 XP bulan ini
router.get("/leaderboard", authenticate, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT l.rank, l.name, l.xp_month, lv.name AS level
     FROM v_leaderboard_monthly l
     JOIN members m ON m.user_id = l.member_id
     LEFT JOIN levels lv ON lv.id = m.level_id
     WHERE l.month = date_trunc('month', CURRENT_DATE)::date
     ORDER BY l.rank, l.name LIMIT 10`
  );
  res.json(rows);
}));

// GET /api/members/lookup/:code  -> kasir scan QR member
router.get("/lookup/:code", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT m.member_code, u.name, m.points, m.xp, m.visits, lv.name AS level, u.is_active
     FROM members m JOIN users u ON u.id = m.user_id
     LEFT JOIN levels lv ON lv.id = m.level_id
     WHERE m.member_code = $1`,
    [req.params.code.toUpperCase()]
  );
  if (!rows[0]) throw new HttpError(404, "Member tidak ditemukan");
  res.json(rows[0]);
}));

export default router;
