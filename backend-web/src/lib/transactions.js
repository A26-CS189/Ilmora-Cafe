import { HttpError } from "./http.js";
import { applyPoints } from "./points.js";
import { checkAchievements } from "./achievements.js";
import { getConversion } from "./settings.js";
import { parseVoucherCode } from "./vouchers.js";

// Untuk query yang memakai alias transaksi t dan pengguna kasir c.
export const POS_TRANSACTION_FILTER = "c.email <> 'seed-ds@ilmora.local' AND t.created_at <= NOW()";

// QR member bisa berupa "ILMORA-MEMBER:ILM-001" atau kode polos
export const parseMemberCode = (raw) => {
  const m = String(raw || "").match(/(?:ILMORA-MEMBER:)?((?:ILM|AUR)-\d+)/i);
  return m ? m[1].toUpperCase() : String(raw || "").trim().toUpperCase();
};


// Hitung potongan voucher dari label/nilai voucher yang terbit.
// Persen: label memuat % atau value<=100. Rupiah: label "Diskon RpX" atau value>100.
// Menu gratis: harga 1 porsi menu yang namanya disebut di label dan ada di keranjang.
// Angka rupiah di label voucher bisa memakai singkatan: "25rb", "25 ribu",
// "1,5jt". Tanpa pengali ini batas "Maks. Rp 25rb" terbaca 25 rupiah.
const parseLabelRupiah = (num, suffix) => {
  const base = Number(String(num).replace(/\./g, "").replace(",", "."));
  const mult = /^(rb|ribu|k)$/.test(suffix || "") ? 1000
    : /^(jt|juta)$/.test(suffix || "") ? 1000000 : 1;
  return base * mult;
};

export function voucherDiscount(voucher, subtotal, cartItems) {
  const label = String(voucher.label || "");
  const low = label.toLowerCase();
  if (/\b(gratis|free)\b/.test(low)) {
    const normalizeMenu = (name) => name.trim().replace(/\s+ilmora$/, "").replace(/\s+/g, " ").replace(/^es kopi susu$/, "kopi susu");
    const eligible = low.replace(/\b(gratis|free)\b/g, "").split("/").map(normalizeMenu);
    const hit = cartItems.find((item) => eligible.includes(normalizeMenu(String(item.name || "").toLowerCase())));
    if (hit) return Math.min(Number(hit.price), subtotal);
    throw new HttpError(400, `Voucher ${label} berlaku untuk menu tertentu yang belum ada di keranjang. Tambahkan menu tersebut dulu.`, "VOUCHER_MENU_REQUIRED");
  }
  const pct = low.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (pct) {
    let d = Math.floor(subtotal * Number(pct[1].replace(",", ".")) / 100);
    const cap = low.match(/maks[^0-9]*([0-9][0-9.,]*)\s*(rb|ribu|k|jt|juta)?/);
    if (cap) d = Math.min(d, parseLabelRupiah(cap[1], cap[2]));
    return Math.min(d, subtotal);
  }
  const rp = low.match(/rp\s*([0-9][0-9.,]*)\s*(rb|ribu|k|jt|juta)?/);
  if (rp) return Math.min(parseLabelRupiah(rp[1], rp[2]), subtotal);
  const value = voucher.value == null ? null : Number(voucher.value);
  if (value != null && value > 100) return Math.min(value, subtotal);
  if (value != null && value > 0) return Math.min(Math.floor(subtotal * value / 100), subtotal);
  return 0;
}

// Catat transaksi kasir secara atomik. Panggil di dalam withTx().
// Aturan poin/XP mengikuti rasio konversi yang diatur admin (default: Rp1.000 = 1 poin = 2 XP).
export async function recordTransaction(c, cashier, { member_code, payment, promo_code, voucher_code, items, custom_amount }) {
  if (!items.length && !(custom_amount > 0))
    throw new HttpError(400, "Pilih minimal 1 menu atau masukkan nominal transaksi lebih dari Rp 0.", "VALIDATION_ERROR");
  if (promo_code && !member_code)
    throw new HttpError(400, "Kode promo hanya bisa dipakai untuk transaksi member.", "PROMO_MEMBER_REQUIRED");

  // harga dan kategori selalu diambil dari database, bukan dari client
  let total = 0;
  const info = {};
  if (items.length) {
    const menu = await c.query(
      "SELECT id, name, price, category FROM menu_items WHERE id = ANY($1::bigint[]) AND is_active",
      [items.map((i) => i.menu_item_id)]
    );
    for (const m of menu.rows) info[m.id] = { name: m.name, price: Number(m.price), category: m.category };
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

  const subtotal = total;
  let discount = 0;
  let appliedVoucher = null;
  if (voucher_code) {
    if (!memberId) throw new HttpError(400, "Voucher hanya bisa dipakai untuk transaksi member.", "VOUCHER_MEMBER_REQUIRED");
    const code = parseVoucherCode(voucher_code);
    const v = (await c.query(
      `SELECT id, code, label, value, member_id, used_at, expires_at FROM vouchers WHERE code = $1 FOR UPDATE`, [code]
    )).rows[0];
    if (!v) throw new HttpError(404, "Kode voucher tidak ditemukan.", "NOT_FOUND");
    if (String(v.member_id) !== String(memberId)) throw new HttpError(400, "Voucher ini bukan milik member tersebut.", "VOUCHER_NOT_OWNED");
    if (v.used_at) throw new HttpError(409, "Voucher ini sudah pernah dipakai.", "VOUCHER_USED");
    if (new Date(v.expires_at) < new Date()) throw new HttpError(410, "Voucher sudah kedaluwarsa.", "VOUCHER_EXPIRED");
    const cartItems = items.map((it) => ({ name: info[it.menu_item_id]?.name, price: info[it.menu_item_id]?.price }));
    discount = voucherDiscount(v, subtotal, cartItems);
    if (discount <= 0) throw new HttpError(400, `Voucher ${v.label} tidak memberi potongan untuk transaksi ini.`, "VOUCHER_NO_DISCOUNT");
    total = Math.max(0, subtotal - discount);
    appliedVoucher = { code: v.code, label: v.label, discount };
    await c.query("UPDATE vouchers SET used_at = NOW(), redeemed_by = $2 WHERE id = $1", [v.id, cashier.id]);
  }

  let points = 0, xp = 0, passXp = 0, bonus = 0;
  let applied = [];
  if (memberId) {
    const r = await getConversion(c);
    const units = Math.floor(total / Math.max(1, r.idrPerUnit));
    points = units * r.pointsPerUnit;
    xp = units * r.xpPerUnit;
    const code = promo_code?.toUpperCase() || null;
    const categories = [...new Set(Object.values(info).map((menu) => menu.category))];
    const { rows: promos } = await c.query(
      `SELECT code, bonus_points, xp_multiplier FROM promos
       CROSS JOIN (SELECT NOW() AT TIME ZONE 'Asia/Jakarta' AS local_time) AS clock
       WHERE is_active AND (NOT requires_code OR UPPER(code) = $1)
         AND (start_date IS NULL OR start_date <= local_time::date)
         AND (end_date IS NULL OR end_date >= local_time::date)
         AND (NOT weekend_only OR EXTRACT(ISODOW FROM local_time) IN (6, 7))
         AND (start_hour IS NULL OR EXTRACT(HOUR FROM local_time) >= start_hour)
         AND (end_hour IS NULL OR EXTRACT(HOUR FROM local_time) < end_hour)
         AND (category IS NULL OR category = ANY($2::text[]))
       ORDER BY id`,
      [code, categories]
    );
    if (code && !promos.some((promo) => promo.code.toUpperCase() === code)) {
      throw new HttpError(400, "Kode promo tidak berlaku. Periksa kode, periode, jam, dan menu yang disyaratkan.", "PROMO_INVALID");
    }
    applied = promos.map((promo) => promo.code);
    bonus = promos.reduce((sum, promo) => sum + promo.bonus_points, 0);
    points += bonus;
    passXp = Math.floor(xp * Math.max(1, ...promos.map((promo) => Number(promo.xp_multiplier))));
  }

  // nomor struk harian: TRX-YYMMDD-NN (WIB)
  const rc = await c.query(
    `INSERT INTO receipt_counters (day, n)
     VALUES ((NOW() AT TIME ZONE 'Asia/Jakarta')::date, 1)
     ON CONFLICT (day) DO UPDATE SET n = receipt_counters.n + 1
     RETURNING 'TRX-' || to_char(day, 'YYMMDD') || '-' || LPAD(n::text, GREATEST(2, LENGTH(n::text)), '0') AS receipt_no`
  );
  const trx = await c.query(
    `INSERT INTO transactions
       (receipt_no, member_id, cashier_id, total, payment, points_earned, xp_earned, bonus_points, promo_codes, subtotal, discount, voucher_code)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING id, receipt_no, total, subtotal, discount, voucher_code, points_earned, xp_earned, bonus_points, created_at`,
    [rc.rows[0].receipt_no, memberId, cashier.id, total, payment, points, xp, bonus, applied, subtotal, discount, appliedVoucher?.code || null]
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
        type: "earn", points, xp, passXp, transactionId: trxId,
        note: applied.length ? `Transaksi + promo ${applied.join(", ")}` : "Poin dari transaksi",
      });
    unlocked = await checkAchievements(c, memberId);
    member = (await c.query(
      `SELECT m.member_code, u.name, lv.name AS tier, m.points, m.xp, m.pass_xp, m.visits
       FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN levels lv ON lv.id = m.level_id
       WHERE m.user_id = $1`, [memberId]
    )).rows[0];
  }
  return { ...trx.rows[0], total: Number(trx.rows[0].total), subtotal, discount, voucher: appliedVoucher, is_guest: !memberId, pass_xp_earned: passXp, promos_applied: applied, member_after: member, achievements_unlocked: unlocked };
}
