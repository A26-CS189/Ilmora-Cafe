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

router.get("/restocks", ...staff, wrap(async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 12);
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(offset)) {
    throw new HttpError(400, "Gunakan halaman positif dan batas 1–100 catatan.", "VALIDATION_ERROR");
  }
  const { rows } = await query(
    `SELECT sm.id, sm.ingredient_id, i.name, i.unit, sm.qty, sm.note, sm.reference, u.name AS by_user, sm.created_at
     FROM stock_movements sm
     JOIN ingredients i ON i.id = sm.ingredient_id
     LEFT JOIN users u ON u.id = sm.created_by
     WHERE sm.type = 'in' AND sm.created_at <= NOW()
       AND COALESCE(sm.reference, '') NOT LIKE 'seed-ds:%'
     ORDER BY sm.created_at DESC, sm.id DESC
     LIMIT $1 OFFSET $2`,
    [limit + 1, offset]
  );
  res.json({ items: rows.slice(0, limit), has_more: rows.length > limit });
}));

// GET /api/ingredients/closings  (kasir/admin) -> 30 riwayat tutup operasional terakhir
router.get("/closings", ...staff, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, operational_date::text AS date, closed_by_name AS closed_by, note,
            total_ingredients, discrepancy_count, discrepancies,
            EXTRACT(EPOCH FROM COALESCE(updated_at, created_at)) * 1000 AS closed_at_ms
     FROM operational_closings
     ORDER BY operational_date DESC, id DESC LIMIT 30`
  );
  res.json(rows);
}));

// POST /api/ingredients/closings  (kasir/admin) -> simpan opname tutup operasional & sinkronkan stok
router.post("/closings", ...staff, wrap(async (req, res) => {
  const { date, items = [], note = "", forceReopen = false } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
    throw new HttpError(400, "Tanggal operasional (YYYY-MM-DD) wajib valid");
  }
  if (!Array.isArray(items)) {
    throw new HttpError(400, "items (array) wajib");
  }

  const out = await withTx(async (c) => {
    const existing = await c.query(
      "SELECT id FROM operational_closings WHERE operational_date = $1 FOR UPDATE",
      [date]
    );
    if (existing.rows[0] && !forceReopen) {
      throw new HttpError(409, "Tanggal ini sudah ditutup sebelumnya.", "DUPLICATE_CLOSING");
    }

    const discrepancies = [];
    for (const item of items) {
      const ingRes = await c.query(
        "SELECT id, name, unit, current_stock FROM ingredients WHERE id = $1 AND is_active FOR UPDATE",
        [item.ingredientId]
      );
      const ing = ingRes.rows[0];
      if (!ing) continue;

      const actual = Number(item.actualStockBase);
      if (!Number.isFinite(actual) || actual < 0) {
        throw new HttpError(400, `Stok aktual untuk ${ing.name} harus angka >= 0`);
      }
      const cur = Number(ing.current_stock);
      const delta = Number((actual - cur).toFixed(3));
      if (delta !== 0 && !item.reason) {
        throw new HttpError(400, `Pilih alasan selisih untuk ${ing.name}.`);
      }

      if (delta !== 0) {
        await c.query(
          `INSERT INTO stock_movements (ingredient_id, type, qty, reference, note, created_by)
           VALUES ($1, 'adjust', $2, $3, $4, $5)`,
          [
            ing.id,
            delta,
            `closing:${date}`,
            String(item.reasonNote || "").trim() || item.reason || "Tutup operasional harian",
            req.user.id,
          ]
        );
        await c.query(
          "UPDATE ingredients SET current_stock = $2 WHERE id = $1",
          [ing.id, actual]
        );
        discrepancies.push({
          ingredientId: String(ing.id),
          ingredientName: ing.name,
          baseUnit: ing.unit,
          systemStockBase: cur,
          actualStockBase: actual,
          varianceBase: delta,
          reason: item.reason || "",
          reasonNote: item.reasonNote || "",
        });
      }
    }

    const saved = await c.query(
      `INSERT INTO operational_closings
         (operational_date, closed_by, closed_by_name, note, total_ingredients, discrepancy_count, discrepancies)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (operational_date) DO UPDATE SET
         closed_by = EXCLUDED.closed_by,
         closed_by_name = EXCLUDED.closed_by_name,
         note = EXCLUDED.note,
         total_ingredients = EXCLUDED.total_ingredients,
         discrepancy_count = EXCLUDED.discrepancy_count,
         discrepancies = EXCLUDED.discrepancies,
         updated_at = NOW()
       RETURNING id, operational_date::text AS date, closed_by_name AS closed_by, note,
                 total_ingredients, discrepancy_count, discrepancies,
                 EXTRACT(EPOCH FROM updated_at) * 1000 AS closed_at_ms`,
      [
        date,
        req.user.id,
        req.user.name || "Staf",
        String(note || "").trim(),
        items.length,
        discrepancies.length,
        JSON.stringify(discrepancies),
      ]
    );
    return saved.rows[0];
  });

  res.status(201).json(out);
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
