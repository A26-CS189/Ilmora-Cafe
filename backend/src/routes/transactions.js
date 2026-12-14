import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { applyPoints } from "../lib/points.js";
import { checkAchievements } from "../lib/achievements.js";

const router = Router();

// Aturan poin (sesuai frontend: Rp25.000 -> 25 poin, 50 XP)
const RUPIAH_PER_POINT = 1000;
const XP_PER_POINT = 2;
const PAYMENTS = ["cash", "qris", "debit", "other"];

// Promo yang berlaku sekarang (zona waktu WIB). Kode promo hanya untuk yang requires_code.
const PROMO_SQL = `
  WITH j AS (SELECT NOW() AT TIME ZONE 'Asia/Jakarta' AS now_j)
  SELECT p.* FROM promos p, j
  WHERE p.is_active
    AND (p.start_date IS NULL OR p.start_date <= j.now_j::date)
    AND (p.end_date   IS NULL OR p.end_date   >= j.now_j::date)
    AND (NOT p.weekend_only OR EXTRACT(ISODOW FROM j.now_j) IN (6, 7))
    AND (p.start_hour IS NULL OR EXTRACT(HOUR FROM j.now_j) >= p.start_hour)
    AND (p.end_hour   IS NULL OR EXTRACT(HOUR FROM j.now_j) <  p.end_hour)
    AND (NOT p.requires_code OR UPPER(p.code) = UPPER($1::text))`;

// POST /api/transactions   (kasir/admin)
// body: { member_code?, payment?, promo_code?, items: [{ menu_item_id, qty }] }
router.post("/", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const { member_code, payment = "cash", promo_code = null, items } = req.body;
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, "items wajib diisi");
  if (!PAYMENTS.includes(payment)) throw new HttpError(400, `payment harus salah satu dari: ${PAYMENTS.join(", ")}`);

  const result = await withTx(async (c) => {
    // harga dan kategori diambil dari DB, bukan dari client
    const ids = items.map((i) => i.menu_item_id);
    const menu = await c.query(
      "SELECT id, price, category FROM menu_items WHERE id = ANY($1::bigint[]) AND is_active",
      [ids]
    );
    const info = Object.fromEntries(menu.rows.map((m) => [m.id, { price: Number(m.price), category: m.category }]));

    let total = 0;
    const cats = new Set();
    for (const it of items) {
      const m = info[it.menu_item_id];
      if (!m) throw new HttpError(400, `Menu ${it.menu_item_id} tidak valid`);
      if (!Number.isInteger(it.qty) || it.qty <= 0) throw new HttpError(400, "qty harus bilangan bulat > 0");
      total += m.price * it.qty;
      cats.add(m.category);
    }

    let memberId = null;
    if (member_code) {
      const m = await c.query(
        "SELECT user_id FROM members WHERE member_code = $1 FOR UPDATE",
        [member_code.toUpperCase()]
      );
      if (!m.rows[0]) throw new HttpError(404, "Member tidak ditemukan");
      memberId = m.rows[0].user_id;
    }

    // hitung poin, XP, dan promo (hanya untuk member)
    let points = 0, xp = 0, bonus = 0;
    let applied = [];
    if (memberId) {
      const promos = (await c.query(PROMO_SQL, [promo_code])).rows.filter(
        (p) => !p.category || cats.has(p.category)
      );
      applied = promos.map((p) => p.code);
      bonus = promos.reduce((s, p) => s + p.bonus_points, 0);
      const mult = promos.reduce((mx, p) => Math.max(mx, Number(p.xp_multiplier)), 1);
      const basePoints = Math.floor(total / RUPIAH_PER_POINT);
      points = basePoints + bonus;
      xp = Math.round(basePoints * XP_PER_POINT * mult);
    }

    // nomor struk harian: TRX-YYMMDD-NN (WIB)
    const rc = await c.query(
      `INSERT INTO receipt_counters (day, n)
       VALUES ((NOW() AT TIME ZONE 'Asia/Jakarta')::date, 1)
       ON CONFLICT (day) DO UPDATE SET n = receipt_counters.n + 1
       RETURNING 'TRX-' || to_char(day, 'YYMMDD') || '-' || LPAD(n::text, 2, '0') AS receipt_no`
    );

    const trx = await c.query(
      `INSERT INTO transactions
         (receipt_no, member_id, cashier_id, total, payment, points_earned, xp_earned, bonus_points, promo_codes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id, receipt_no, total, points_earned, xp_earned, bonus_points, created_at`,
      [rc.rows[0].receipt_no, memberId, req.user.id, total, payment, points, xp, bonus, applied]
    );
    const trxId = trx.rows[0].id;

    for (const it of items) {
      await c.query(
        `INSERT INTO transaction_items (transaction_id, menu_item_id, qty, unit_price)
         VALUES ($1,$2,$3,$4)`,
        [trxId, it.menu_item_id, it.qty, info[it.menu_item_id].price]
      );
      // kurangi stok bahan sesuai resep
      await c.query(
        `INSERT INTO stock_movements (ingredient_id, type, qty, reference, created_by)
         SELECT r.ingredient_id, 'out', -(r.qty_per_serving * $2), $3, $4
         FROM recipes r WHERE r.menu_item_id = $1`,
        [it.menu_item_id, it.qty, trx.rows[0].receipt_no, req.user.id]
      );
      await c.query(
        `UPDATE ingredients i
         SET current_stock = GREATEST(0, i.current_stock - r.qty_per_serving * $2)
         FROM recipes r WHERE r.menu_item_id = $1 AND r.ingredient_id = i.id`,
        [it.menu_item_id, it.qty]
      );
    }

    let unlocked = [];
    if (memberId) {
      await c.query("UPDATE members SET visits = visits + 1 WHERE user_id = $1", [memberId]);
      if (points > 0 || xp > 0)
        await applyPoints(c, memberId, {
          type: "earn", points, xp, transactionId: trxId,
          note: applied.length ? `Transaksi + promo ${applied.join(", ")}` : "Poin dari transaksi",
        });
      unlocked = await checkAchievements(c, memberId);
    }

    return { ...trx.rows[0], promos_applied: applied, achievements_unlocked: unlocked };
  });
  res.status(201).json(result);
}));

// GET /api/transactions?from=&to=&limit=  (kasir/admin) -> daftar struk
router.get("/", authenticate, requireRole("kasir", "admin"), wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const { rows } = await query(
    `SELECT t.id, t.receipt_no, t.member_id, m.member_code,
            COALESCE(u.name, 'Pelanggan Non-Member') AS member_name,
            (t.member_id IS NULL) AS is_guest,
            (SELECT string_agg(ti.qty || 'x ' || mi.name, ', ' ORDER BY ti.id)
             FROM transaction_items ti JOIN menu_items mi ON mi.id = ti.menu_item_id
             WHERE ti.transaction_id = t.id) AS items_summary,
            t.total AS amount, t.points_earned, t.xp_earned, t.promo_codes,
            c.name AS cashier_name, t.created_at
     FROM transactions t
     LEFT JOIN members m ON m.user_id = t.member_id
     LEFT JOIN users u ON u.id = t.member_id
     JOIN users c ON c.id = t.cashier_id
     WHERE ($1::date IS NULL OR t.created_at >= $1::date)
       AND ($2::date IS NULL OR t.created_at < $2::date + 1)
     ORDER BY t.created_at DESC, t.id DESC LIMIT $3`,
    [req.query.from || null, req.query.to || null, limit]
  );
  res.json(rows);
}));

export default router;
