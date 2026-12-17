import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";

const router = Router();
const staff = [authenticate, requireRole("kasir", "admin")];

// POST /api/production  (kasir/admin) -> catat batch produksi
// body: { menu_item_id, qty_produced, qty_rejected?, note?, ingredients?: [{ ingredient_id, qty_used }] }
//  - tanpa "ingredients": bahan dihitung otomatis dari resep x (jadi + reject)
//  - dengan "ingredients": pakai angka manual (untuk produk tanpa resep)
router.post("/", ...staff, wrap(async (req, res) => {
  const { menu_item_id, qty_produced, qty_rejected = 0, note = null } = req.body;
  if (!menu_item_id || !Number.isInteger(qty_produced) || qty_produced <= 0 ||
      !Number.isInteger(qty_rejected) || qty_rejected < 0)
    throw new HttpError(400, "menu_item_id, qty_produced (> 0) dan qty_rejected (>= 0) wajib, bilangan bulat");

  const result = await withTx(async (c) => {
    const menu = await c.query("SELECT id, name FROM menu_items WHERE id = $1", [menu_item_id]);
    if (!menu.rows[0]) throw new HttpError(404, "Menu tidak ditemukan");

    let used;
    if (Array.isArray(req.body.ingredients) && req.body.ingredients.length) {
      used = req.body.ingredients.map((i) => ({ id: String(i.ingredient_id), qty: Number(i.qty_used) }));
      if (!used.every((u) => Number.isFinite(u.qty) && u.qty > 0))
        throw new HttpError(400, "qty_used harus > 0");
      if (new Set(used.map((u) => u.id)).size !== used.length)
        throw new HttpError(400, "ingredient_id tidak boleh dobel");
    } else {
      const r = await c.query(
        "SELECT ingredient_id, qty_per_serving FROM recipes WHERE menu_item_id = $1",
        [menu_item_id]
      );
      if (!r.rows.length)
        throw new HttpError(400, "Resep menu ini belum diatur. Atur resep dulu, atau kirim 'ingredients' manual");
      const total = qty_produced + qty_rejected;
      used = r.rows.map((x) => ({
        id: String(x.ingredient_id),
        qty: Number((Number(x.qty_per_serving) * total).toFixed(3)),
      }));
    }
    used.sort((a, b) => Number(a.id) - Number(b.id)); // urutan tetap agar tidak deadlock

    const batch = await c.query(
      `INSERT INTO production_batches (menu_item_id, qty_produced, qty_rejected, produced_by, note)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, produced_at`,
      [menu_item_id, qty_produced, qty_rejected, req.user.id, note]
    );
    const batchId = batch.rows[0].id;

    const items = [];
    for (const u of used) {
      const ing = await c.query(
        "SELECT id, name, unit, current_stock FROM ingredients WHERE id = $1 FOR UPDATE",
        [u.id]
      );
      if (!ing.rows[0]) throw new HttpError(404, `Bahan ${u.id} tidak ditemukan`);
      const cur = Number(ing.rows[0].current_stock);
      if (cur < u.qty)
        throw new HttpError(400, `Stok ${ing.rows[0].name} tidak cukup (butuh ${u.qty}, sisa ${cur} ${ing.rows[0].unit})`);

      await c.query(
        "INSERT INTO production_batch_items (batch_id, ingredient_id, qty_used) VALUES ($1,$2,$3)",
        [batchId, u.id, u.qty]
      );
      await c.query(
        `INSERT INTO stock_movements (ingredient_id, type, qty, reference, note, created_by)
         VALUES ($1,'production',$2,$3,$4,$5)`,
        [u.id, -u.qty, `BATCH-${batchId}`, `Produksi ${menu.rows[0].name}`, req.user.id]
      );
      const upd = await c.query(
        `UPDATE ingredients SET current_stock = current_stock - $2 WHERE id = $1
         RETURNING current_stock, (current_stock <= min_stock) AS low_stock`,
        [u.id, u.qty]
      );
      items.push({
        ingredient_id: ing.rows[0].id, ingredient: ing.rows[0].name, unit: ing.rows[0].unit,
        qty_used: u.qty, stock_left: Number(upd.rows[0].current_stock), low_stock: upd.rows[0].low_stock,
      });
    }
    return {
      id: batchId, menu: menu.rows[0].name, qty_produced, qty_rejected,
      produced_at: batch.rows[0].produced_at, items,
    };
  });
  res.status(201).json(result);
}));

// GET /api/production?from=2026-12-01&to=2026-12-31&limit=50  (kasir/admin)
router.get("/", ...staff, wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const { rows } = await query(
    `SELECT pb.id, mi.name AS menu, pb.qty_produced, pb.qty_rejected,
            u.name AS produced_by, pb.produced_at, pb.note
     FROM production_batches pb
     JOIN menu_items mi ON mi.id = pb.menu_item_id
     LEFT JOIN users u ON u.id = pb.produced_by
     WHERE ($1::date IS NULL OR pb.produced_at >= $1::date)
       AND ($2::date IS NULL OR pb.produced_at < $2::date + 1)
     ORDER BY pb.produced_at DESC, pb.id DESC LIMIT $3`,
    [req.query.from || null, req.query.to || null, limit]
  );
  res.json(rows);
}));

// GET /api/production/:id  (kasir/admin) -> detail batch + bahan terpakai
router.get("/:id", ...staff, wrap(async (req, res) => {
  const b = await query(
    `SELECT pb.id, mi.name AS menu, pb.qty_produced, pb.qty_rejected,
            u.name AS produced_by, pb.produced_at, pb.note
     FROM production_batches pb
     JOIN menu_items mi ON mi.id = pb.menu_item_id
     LEFT JOIN users u ON u.id = pb.produced_by
     WHERE pb.id = $1`,
    [req.params.id]
  );
  if (!b.rows[0]) throw new HttpError(404, "Batch tidak ditemukan");
  const items = await query(
    `SELECT i.name AS ingredient, i.unit, pbi.qty_used
     FROM production_batch_items pbi JOIN ingredients i ON i.id = pbi.ingredient_id
     WHERE pbi.batch_id = $1 ORDER BY i.name`,
    [req.params.id]
  );
  res.json({ ...b.rows[0], items: items.rows });
}));

export default router;
