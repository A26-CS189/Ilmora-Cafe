import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";

const router = Router();
const staff = [authenticate, requireRole("kasir", "admin")];
const adminOnly = [authenticate, requireRole("admin")];

const MOVES = ["in", "out", "adjust", "waste"];
const COLS = `id, name, unit, current_stock, min_stock, cost_per_unit, is_active,
  (current_stock <= min_stock) AS low_stock`;

const isNonNeg = (v) => Number.isFinite(Number(v)) && Number(v) >= 0;

// GET /api/ingredients            -> semua bahan aktif
// GET /api/ingredients?low=true   -> hanya yang stoknya menipis
router.get("/", ...staff, wrap(async (req, res) => {
  const low = req.query.low === "true" ? "AND current_stock <= min_stock" : "";
  const { rows } = await query(`SELECT ${COLS} FROM ingredients WHERE is_active ${low} ORDER BY name`);
  res.json(rows);
}));

// POST /api/ingredients  (admin)
router.post("/", ...adminOnly, wrap(async (req, res) => {
  const { name, unit, current_stock = 0, min_stock = 0, cost_per_unit = 0 } = req.body;
  if (!name || !unit) throw new HttpError(400, "name dan unit wajib (contoh unit: gram, ml, pcs)");
  if (![current_stock, min_stock, cost_per_unit].every(isNonNeg))
    throw new HttpError(400, "current_stock, min_stock, cost_per_unit harus angka >= 0");
  try {
    const row = await withTx(async (c) => {
      const ins = await c.query(
        `INSERT INTO ingredients (name, unit, current_stock, min_stock, cost_per_unit)
         VALUES ($1,$2,$3,$4,$5) RETURNING ${COLS}`,
        [name, unit, current_stock, min_stock, cost_per_unit]
      );
      if (Number(current_stock) > 0)
        await c.query(
          `INSERT INTO stock_movements (ingredient_id, type, qty, note, created_by)
           VALUES ($1,'adjust',$2,'Stok awal',$3)`,
          [ins.rows[0].id, current_stock, req.user.id]
        );
      return ins.rows[0];
    });
    res.status(201).json(row);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Nama bahan sudah ada");
    throw e;
  }
}));

// PUT /api/ingredients/:id  (admin) -> ubah data bahan (stok diubah lewat /:id/stock)
router.put("/:id", ...adminOnly, wrap(async (req, res) => {
  const b = req.body;
  if ([b.min_stock, b.cost_per_unit].some((v) => v !== undefined && !isNonNeg(v)))
    throw new HttpError(400, "min_stock dan cost_per_unit harus angka >= 0");
  try {
    const { rows } = await query(
      `UPDATE ingredients SET
         name = COALESCE($2, name), unit = COALESCE($3, unit),
         min_stock = COALESCE($4, min_stock), cost_per_unit = COALESCE($5, cost_per_unit),
         is_active = COALESCE($6, is_active)
       WHERE id = $1 RETURNING ${COLS}`,
      [req.params.id, b.name ?? null, b.unit ?? null, b.min_stock ?? null,
       b.cost_per_unit ?? null, b.is_active ?? null]
    );
    if (!rows[0]) throw new HttpError(404, "Bahan tidak ditemukan");
    res.json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Nama bahan sudah ada");
    throw e;
  }
}));

// DELETE /api/ingredients/:id  (admin) -> nonaktifkan, riwayat tetap aman
router.delete("/:id", ...adminOnly, wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE ingredients SET is_active = FALSE WHERE id = $1", [req.params.id]);
  if (!rowCount) throw new HttpError(404, "Bahan tidak ditemukan");
  res.json({ ok: true });
}));

// POST /api/ingredients/:id/stock  (kasir/admin)
// body: { type: "in" | "out" | "waste" | "adjust", qty, note?, reference? }
//  in     = stok masuk (belanja)         -> stok + qty
//  out    = stok keluar manual           -> stok - qty
//  waste  = bahan rusak/terbuang         -> stok - qty
//  adjust = stock opname: qty = jumlah stok HASIL HITUNG, selisihnya dicatat otomatis
router.post("/:id/stock", ...staff, wrap(async (req, res) => {
  const { type, qty, note = null, reference = null } = req.body;
  const q = Number(qty);
  if (!MOVES.includes(type)) throw new HttpError(400, `type harus salah satu dari: ${MOVES.join(", ")}`);
  if (!Number.isFinite(q) || q < 0 || (type !== "adjust" && q === 0))
    throw new HttpError(400, "qty harus > 0 (untuk adjust: jumlah stok hasil hitung, >= 0)");

  const result = await withTx(async (c) => {
    const { rows } = await c.query(
      "SELECT id, name, current_stock FROM ingredients WHERE id = $1 AND is_active FOR UPDATE",
      [req.params.id]
    );
    const ing = rows[0];
    if (!ing) throw new HttpError(404, "Bahan tidak ditemukan");

    const cur = Number(ing.current_stock);
    const delta = Number((type === "in" ? q : type === "adjust" ? q - cur : -q).toFixed(3));
    if (cur + delta < 0) throw new HttpError(400, `Stok ${ing.name} tidak cukup (sisa ${cur})`);

    await c.query(
      `INSERT INTO stock_movements (ingredient_id, type, qty, reference, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [ing.id, type, delta, reference, note, req.user.id]
    );
    const upd = await c.query(
      `UPDATE ingredients SET current_stock = current_stock + $2 WHERE id = $1 RETURNING ${COLS}`,
      [ing.id, delta]
    );
    return upd.rows[0];
  });
  res.json(result);
}));

// GET /api/ingredients/:id/movements  (kasir/admin) -> 50 pergerakan stok terakhir
router.get("/:id/movements", ...staff, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT sm.id, sm.type, sm.qty, sm.reference, sm.note, u.name AS by_user, sm.created_at
     FROM stock_movements sm LEFT JOIN users u ON u.id = sm.created_by
     WHERE sm.ingredient_id = $1 ORDER BY sm.created_at DESC, sm.id DESC LIMIT 50`,
    [req.params.id]
  );
  res.json(rows);
}));

export default router;
