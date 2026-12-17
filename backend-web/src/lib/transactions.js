import { HttpError } from "./http.js";
import { applyPoints } from "./points.js";
import { checkAchievements } from "./achievements.js";
import { getConversion } from "./settings.js";

// QR member bisa berupa "ILMORA-MEMBER:ILM-001" atau kode polos
export const parseMemberCode = (raw) => {
  const m = String(raw || "").match(/(?:ILMORA-MEMBER:)?((?:ILM|AUR)-\d+)/i);
  return m ? m[1].toUpperCase() : String(raw || "").trim().toUpperCase();
};

// Catat transaksi kasir secara atomik. Panggil di dalam withTx().
// Aturan poin/XP mengikuti rasio konversi yang diatur admin (default: Rp1.000 = 1 poin = 2 XP).
export async function recordTransaction(c, cashier, { member_code, payment, promo_code, items, custom_amount }) {
  if (!items.length && !(custom_amount > 0))
    throw new HttpError(400, "Pilih minimal 1 menu atau masukkan nominal transaksi lebih dari Rp 0.", "VALIDATION_ERROR");

  // harga dan kategori selalu diambil dari database, bukan dari client
  let total = 0;
  const info = {};
  if (items.length) {
    const menu = await c.query(
      "SELECT id, price, category FROM menu_items WHERE id = ANY($1::bigint[]) AND is_active",
      [items.map((i) => i.menu_item_id)]
    );
    for (const m of menu.rows) info[m.id] = { price: Number(m.price), category: m.category };
    for (const it of items) {
      const m = info[it.menu_item_id];
      if (!m) throw new HttpError(400, `Menu ${it.menu_item_id} tidak valid`, "VALIDATION_ERROR");
      total += m.price * it.qty;
    }
  }
  if (custom_amount > 0) total = custom_amount; // nominal manual menggantikan total keranjang (sesuai frontend)

  let memberId = null;
  if (member_code) {
    const m = await c.query(
      `SELECT m.user_id, u.is_active FROM members m JOIN users u ON u.id = m.user_id
       WHERE m.member_code = $1 FOR UPDATE OF m`,
      [parseMemberCode(member_code)]
    );
    if (!m.rows[0]) throw new HttpError(404, "Member tidak ditemukan. Periksa ID Member atau aktifkan mode Non-Member.", "MEMBER_NOT_FOUND");
    if (!m.rows[0].is_active) throw new HttpError(400, "Akun member sedang dinonaktifkan.", "MEMBER_INACTIVE");
    memberId = m.rows[0].user_id;
  }

  let points = 0, xp = 0, bonus = 0;
  const applied = [];
  if (memberId) {
    const r = await getConversion(c);
    const units = Math.floor(total / Math.max(1, r.idrPerUnit));
    points = units * r.pointsPerUnit;
    xp = units * r.xpPerUnit;
    if (promo_code) {
      const p = await c.query(
        `SELECT code, bonus_points FROM promos
         WHERE is_active AND UPPER(code) = UPPER($1)
           AND (start_date IS NULL OR start_date <= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)
           AND (end_date IS NULL OR end_date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)`,
        [promo_code]
      );
      if (!p.rows[0]) throw new HttpError(400, "Kode promo tidak valid atau sudah kedaluwarsa.", "PROMO_INVALID");
      bonus = p.rows[0].bonus_points;
      applied.push(p.rows[0].code);
      points += bonus;
    }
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
    [rc.rows[0].receipt_no, memberId, cashier.id, total, payment, points, xp, bonus, applied]
  );
  const trxId = trx.rows[0].id;

  for (const it of items) {
    await c.query(
      `INSERT INTO transaction_items (transaction_id, menu_item_id, qty, unit_price) VALUES ($1,$2,$3,$4)`,
      [trxId, it.menu_item_id, it.qty, info[it.menu_item_id].price]
    );
    // stok bahan berkurang sesuai resep
    await c.query(
      `INSERT INTO stock_movements (ingredient_id, type, qty, reference, created_by)
       SELECT r.ingredient_id, 'out', -(r.qty_per_serving * $2), $3, $4 FROM recipes r WHERE r.menu_item_id = $1`,
      [it.menu_item_id, it.qty, trx.rows[0].receipt_no, cashier.id]
    );
    await c.query(
      `UPDATE ingredients i SET current_stock = GREATEST(0, i.current_stock - r.qty_per_serving * $2)
       FROM recipes r WHERE r.menu_item_id = $1 AND r.ingredient_id = i.id`,
      [it.menu_item_id, it.qty]
    );
  }

  let unlocked = [];
  let member = null;
  if (memberId) {
    await c.query("UPDATE members SET visits = visits + 1 WHERE user_id = $1", [memberId]);
    if (points > 0 || xp > 0)
      await applyPoints(c, memberId, {
        type: "earn", points, xp, transactionId: trxId,
        note: applied.length ? `Transaksi + promo ${applied.join(", ")}` : "Poin dari transaksi",
      });
    unlocked = await checkAchievements(c, memberId);
    member = (await c.query(
      `SELECT m.member_code, u.name, lv.name AS tier, m.points, m.xp, m.pass_xp, m.visits
       FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN levels lv ON lv.id = m.level_id
       WHERE m.user_id = $1`, [memberId]
    )).rows[0];
  }
  return { ...trx.rows[0], is_guest: !memberId, promos_applied: applied, member_after: member, achievements_unlocked: unlocked };
}
