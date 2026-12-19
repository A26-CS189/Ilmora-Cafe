import { Router } from "express";
import { query } from "../db.js";
import { staffOnly } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";
import { validate } from "../lib/validate.js";
import * as S from "../lib/schemas.js";
import { MEMBER_COLS, MEMBER_FROM } from "../lib/members.js";
import { recordTransaction, parseMemberCode, POS_TRANSACTION_FILTER } from "../lib/transactions.js";
import { parseVoucherCode } from "../lib/vouchers.js";

const router = Router();
router.use(...staffOnly);

const VOUCHER_STATUS = `CASE WHEN v.used_at IS NOT NULL THEN 'used' WHEN v.expires_at < NOW() THEN 'expired' ELSE 'active' END`;
const VOUCHER_SELECT = `SELECT v.id, v.code, v.label, v.value, v.source, v.expires_at, v.used_at, ${VOUCHER_STATUS} AS status,
  m.member_code, u.name AS member_name, r.name AS redeemed_by
  FROM vouchers v JOIN members m ON m.user_id = v.member_id JOIN users u ON u.id = v.member_id
  LEFT JOIN users r ON r.id = v.redeemed_by`;

// GET /api/kasir/members?q=  -> daftar/pencarian member (kode, nama, atau nomor telepon)
router.get("/members", wrap(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const { rows } = await query(
    `SELECT ${MEMBER_COLS} FROM ${MEMBER_FROM}
     WHERE u.is_active AND ($1 = '' OR m.member_code ILIKE '%' || $1 || '%' OR u.name ILIKE '%' || $1 || '%'
            OR regexp_replace(COALESCE(u.phone, ''), '\\D', '', 'g') LIKE '%' || NULLIF(regexp_replace($1, '\\D', '', 'g'), '') || '%')
     ORDER BY m.member_code LIMIT 500`, [q]);
  res.json(rows);
}));

// GET /api/kasir/members/lookup?q=<kode | hasil scan QR | nama | telepon>  -> satu member terbaik
router.get("/members/lookup", wrap(async (req, res) => {
  const raw = String(req.query.q || "").trim();
  if (!raw) throw new HttpError(400, "Parameter q wajib diisi", "VALIDATION_ERROR");
  const code = parseMemberCode(raw);
  const { rows } = await query(
    `SELECT ${MEMBER_COLS} FROM ${MEMBER_FROM}
     WHERE u.is_active AND (m.member_code = $1 OR u.name ILIKE '%' || $2 || '%'
            OR regexp_replace(COALESCE(u.phone, ''), '\\D', '', 'g') = NULLIF(regexp_replace($2, '\\D', '', 'g'), ''))
     ORDER BY (m.member_code = $1) DESC, m.member_code LIMIT 1`, [code, raw]);
  if (!rows[0]) throw new HttpError(404, "Member tidak ditemukan", "MEMBER_NOT_FOUND");
  res.json(rows[0]);
}));

// POST /api/kasir/transactions -> simulasi transaksi (poin & XP otomatis, progres misi, stok bahan)
router.post("/transactions", validate(S.transaction), wrap(async (req, res) => {
  const result = await withTx((c) => recordTransaction(c, req.user, req.body));
  res.status(201).json(result);
}));

// GET /api/kasir/transactions?from=&to=&limit=&source=pos
router.get("/transactions", wrap(async (req, res) => {
  const limit = Math.max(1, Math.min(Math.trunc(Number(req.query.limit)) || 100, 1000));
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * limit)) {
    throw new HttpError(400, "Halaman riwayat harus berupa angka positif.", "VALIDATION_ERROR");
  }
  const { rows } = await query(
    `SELECT t.id, t.receipt_no, m.member_code, COALESCE(u.name, 'Pelanggan Non-Member') AS member_name,
            (t.member_id IS NULL) AS is_guest,
            COALESCE((SELECT string_agg(ti.qty || 'x ' || mi.name, ', ' ORDER BY ti.id)
              FROM transaction_items ti JOIN menu_items mi ON mi.id = ti.menu_item_id
              WHERE ti.transaction_id = t.id), 'Transaksi Nominal Kasir') AS items_summary,
            t.total AS amount, t.payment, t.points_earned, t.xp_earned, t.promo_codes,
            c.name AS cashier_name, t.created_at
     FROM transactions t
     LEFT JOIN members m ON m.user_id = t.member_id
     LEFT JOIN users u ON u.id = t.member_id
     JOIN users c ON c.id = t.cashier_id
     WHERE ($1::date IS NULL OR t.created_at >= $1::date) AND ($2::date IS NULL OR t.created_at < $2::date + 1)
       AND (NOT $4::boolean OR (${POS_TRANSACTION_FILTER}))
     ORDER BY t.created_at DESC, t.id DESC LIMIT $3 OFFSET $5`,
    [req.query.from || null, req.query.to || null, limit, req.query.source === "pos", (page - 1) * limit]);
  res.json(rows);
}));

// GET /api/kasir/vouchers -> voucher terbaru (untuk pratinjau di kasir)
router.get("/vouchers", wrap(async (_req, res) => {
  res.json((await query(`${VOUCHER_SELECT} ORDER BY v.created_at DESC, v.id DESC LIMIT 300`)).rows);
}));

// GET /api/kasir/vouchers/:code -> cek satu voucher
router.get("/vouchers/:code", wrap(async (req, res) => {
  const { rows } = await query(`${VOUCHER_SELECT} WHERE v.code = $1`, [parseVoucherCode(req.params.code)]);
  if (!rows[0]) throw new HttpError(404, "Kode voucher tidak ditemukan.", "NOT_FOUND");
  res.json(rows[0]);
}));

// POST /api/kasir/vouchers/redeem  body: { code | "ILMORA-VOUCHER:<KODE>", member_code? }
router.post("/vouchers/redeem", validate(S.voucherRedeem), wrap(async (req, res) => {
  const code = parseVoucherCode(req.body.code);
  const result = await withTx(async (c) => {
    const v = (await c.query(
      `SELECT v.id, v.code, v.label, v.used_at, v.expires_at, m.member_code, u.name AS member_name
       FROM vouchers v JOIN members m ON m.user_id = v.member_id JOIN users u ON u.id = v.member_id
       WHERE v.code = $1 FOR UPDATE OF v`, [code])).rows[0];
    if (!v) throw new HttpError(404, "Kode voucher tidak ditemukan.", "NOT_FOUND");
    if (v.used_at) throw new HttpError(409, "Voucher ini sudah pernah dipakai.", "VOUCHER_USED");
    if (new Date(v.expires_at) < new Date()) throw new HttpError(410, "Voucher sudah kedaluwarsa.", "VOUCHER_EXPIRED");
    if (req.body.member_code && parseMemberCode(req.body.member_code) !== v.member_code)
      throw new HttpError(400, "Voucher ini bukan milik member tersebut.", "VOUCHER_NOT_OWNED");
    const upd = (await c.query(
      "UPDATE vouchers SET used_at = NOW(), redeemed_by = $2 WHERE id = $1 RETURNING used_at", [v.id, req.user.id])).rows[0];
    return { code: v.code, label: v.label, member_code: v.member_code, member_name: v.member_name,
      used_at: upd.used_at, redeemed_by: req.user.name };
  });
  res.json(result);
}));

export default router;
