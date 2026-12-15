import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap, withTx } from "../lib/http.js";

const router = Router();
const staff = [authenticate, requireRole("kasir", "admin")];
const adminOnly = [authenticate, requireRole("admin")];

async function getRecipe(db, menuId) {
  const menu = await db.query("SELECT id, name, price FROM menu_items WHERE id = $1", [menuId]);
  if (!menu.rows[0]) throw new HttpError(404, "Menu tidak ditemukan");
  const { rows } = await db.query(
    `SELECT r.ingredient_id, i.name AS ingredient, i.unit, r.qty_per_serving,
            (r.qty_per_serving * i.cost_per_unit) AS cost
     FROM recipes r JOIN ingredients i ON i.id = r.ingredient_id
     WHERE r.menu_item_id = $1 ORDER BY i.name`,
    [menuId]
  );
  const cost = rows.reduce((s, x) => s + Number(x.cost), 0);
  const price = Number(menu.rows[0].price);
  return {
    menu_item_id: menu.rows[0].id,
    menu: menu.rows[0].name,
    price,
    cost_per_serving: Number(cost.toFixed(2)),
    margin: Number((price - cost).toFixed(2)),
    items: rows,
  };
}

// GET /api/recipes  -> ringkasan semua menu: jumlah bahan & HPP per porsi
router.get("/", ...staff, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT mi.id AS menu_item_id, mi.name AS menu, mi.price,
            COUNT(r.ingredient_id)::int AS ingredient_count,
            COALESCE(SUM(r.qty_per_serving * i.cost_per_unit), 0) AS cost_per_serving
     FROM menu_items mi
     LEFT JOIN recipes r ON r.menu_item_id = mi.id
     LEFT JOIN ingredients i ON i.id = r.ingredient_id
     WHERE mi.is_active GROUP BY mi.id ORDER BY mi.name`
  );
  res.json(rows);
}));

// GET /api/recipes/:menuId  -> resep satu menu
router.get("/:menuId", ...staff, wrap(async (req, res) => {
  res.json(await getRecipe({ query }, req.params.menuId));
}));

// PUT /api/recipes/:menuId  (admin) -> ganti seluruh resep menu
// body: { items: [{ ingredient_id, qty_per_serving }] }   (items kosong = hapus resep)
router.put("/:menuId", ...adminOnly, wrap(async (req, res) => {
  const items = req.body.items;
  if (!Array.isArray(items)) throw new HttpError(400, "items (array) wajib");
  const ids = items.map((i) => String(i.ingredient_id));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "ingredient_id tidak boleh dobel");
  if (!items.every((i) => Number(i.qty_per_serving) > 0))
    throw new HttpError(400, "qty_per_serving harus > 0");

  const result = await withTx(async (c) => {
    const menu = await c.query("SELECT 1 FROM menu_items WHERE id = $1", [req.params.menuId]);
    if (!menu.rows[0]) throw new HttpError(404, "Menu tidak ditemukan");
    if (ids.length) {
      const found = await c.query("SELECT id FROM ingredients WHERE id = ANY($1::bigint[])", [ids]);
      if (found.rows.length !== ids.length) throw new HttpError(400, "Ada ingredient_id yang tidak ditemukan");
    }
    await c.query("DELETE FROM recipes WHERE menu_item_id = $1", [req.params.menuId]);
    for (const it of items)
      await c.query(
        "INSERT INTO recipes (menu_item_id, ingredient_id, qty_per_serving) VALUES ($1,$2,$3)",
        [req.params.menuId, it.ingredient_id, it.qty_per_serving]
      );
    return getRecipe(c, req.params.menuId);
  });
  res.json(result);
}));

export default router;
