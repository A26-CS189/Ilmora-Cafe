import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";

const router = Router();
router.use(authenticate, requireRole("admin"));

// ---------- STAF ----------
// GET /api/admin/staff
router.get("/staff", wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at,
            (SELECT COUNT(*) FROM transactions t WHERE t.cashier_id = u.id)::int AS served_count
     FROM users u WHERE u.role IN ('kasir', 'admin') ORDER BY u.id`
  );
  res.json(rows);
}));

// POST /api/admin/staff  body: { name, email, password, role: "kasir" | "admin" }
router.post("/staff", wrap(async (req, res) => {
  const { name, email, password, role = "kasir" } = req.body;
  if (!name || !email || !password || password.length < 6 || !["kasir", "admin"].includes(role))
    throw new HttpError(400, "name, email, password (min 6 karakter), role (kasir/admin) wajib");
  try {
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, LOWER($2), $3, $4) RETURNING id, name, email, role, is_active`,
      [name, email, await bcrypt.hash(password, 10), role]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Email sudah terdaftar");
    throw e;
  }
}));

// PATCH /api/admin/staff/:id  body: { is_active?, role? }
router.patch("/staff/:id", wrap(async (req, res) => {
  const { is_active, role } = req.body;
  if (role !== undefined && !["kasir", "admin"].includes(role)) throw new HttpError(400, "role tidak valid");
  if (String(req.user.id) === String(req.params.id) && (is_active === false || (role && role !== "admin")))
    throw new HttpError(400, "Tidak bisa menonaktifkan atau menurunkan akun sendiri");
  const { rows } = await query(
    `UPDATE users SET is_active = COALESCE($2, is_active), role = COALESCE($3::user_role, role)
     WHERE id = $1 AND role IN ('kasir', 'admin') RETURNING id, name, email, role, is_active`,
    [req.params.id, is_active ?? null, role ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Staf tidak ditemukan");
  res.json(rows[0]);
}));

// ---------- MEMBER ----------
// GET /api/admin/members?q=nama atau kode
router.get("/members", wrap(async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const { rows } = await query(
    `SELECT u.id, m.member_code, u.name, u.email, u.phone, lv.name AS level, m.points, m.xp,
            m.pass_xp, m.visits, u.is_active, m.joined_at
     FROM members m JOIN users u ON u.id = m.user_id
     LEFT JOIN levels lv ON lv.id = m.level_id
     WHERE ($1::text IS NULL OR u.name ILIKE $1 OR m.member_code ILIKE $1 OR u.email ILIKE $1)
     ORDER BY m.member_code LIMIT 200`,
    [q]
  );
  res.json(rows);
}));

// PATCH /api/admin/members/:id  body: { is_active }
router.patch("/members/:id", wrap(async (req, res) => {
  if (typeof req.body.is_active !== "boolean") throw new HttpError(400, "is_active (true/false) wajib");
  const { rows } = await query(
    `UPDATE users SET is_active = $2 WHERE id = $1 AND role = 'member' RETURNING id, name, is_active`,
    [req.params.id, req.body.is_active]
  );
  if (!rows[0]) throw new HttpError(404, "Member tidak ditemukan");
  res.json(rows[0]);
}));

// ---------- DASHBOARD ----------
// GET /api/admin/dashboard
router.get("/dashboard", wrap(async (_req, res) => {
  const today = `(NOW() AT TIME ZONE 'Asia/Jakarta')::date`;
  const [totals, daily, top, tiers] = await Promise.all([
    query(`SELECT
        (SELECT COUNT(*) FROM members)::int AS members,
        (SELECT COUNT(*) FROM transactions WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = ${today})::int AS transactions_today,
        (SELECT COALESCE(SUM(total),0) FROM transactions WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = ${today})::int AS revenue_today,
        (SELECT COALESCE(SUM(total),0) FROM transactions WHERE created_at >= NOW() - INTERVAL '30 days')::int AS revenue_30d,
        (SELECT COALESCE(SUM(points),0) FROM members)::int AS points_outstanding,
        (SELECT COUNT(*) FROM vouchers WHERE used_at IS NULL AND expires_at > NOW())::int AS active_vouchers,
        (SELECT COUNT(*) FROM ingredients WHERE is_active AND current_stock <= min_stock)::int AS low_stock_ingredients`),
    query(`SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day,
                  COUNT(*)::int AS transactions, COALESCE(SUM(total),0)::int AS revenue
           FROM transactions WHERE created_at >= NOW() - INTERVAL '7 days'
           GROUP BY 1 ORDER BY 1`),
    query(`SELECT mi.name, SUM(ti.qty)::int AS qty
           FROM transaction_items ti
           JOIN transactions t ON t.id = ti.transaction_id
           JOIN menu_items mi ON mi.id = ti.menu_item_id
           WHERE t.created_at >= NOW() - INTERVAL '30 days'
           GROUP BY mi.name ORDER BY qty DESC LIMIT 5`),
    query(`SELECT lv.name AS level, COUNT(*)::int AS members
           FROM members m JOIN levels lv ON lv.id = m.level_id
           GROUP BY lv.name, lv.min_xp ORDER BY lv.min_xp`),
  ]);
  res.json({ ...totals.rows[0], last_7_days: daily.rows, top_menu_30d: top.rows, members_by_tier: tiers.rows });
}));

export default router;
