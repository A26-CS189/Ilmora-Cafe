import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";

const router = Router();
const COLS = "id, name, category, price, description, image_url, popular_rank, is_active";

// GET /api/menu  (publik)  ?category=coffee|pastry|non
router.get("/", wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT ${COLS} FROM menu_items
     WHERE is_active AND ($1::text IS NULL OR category = $1)
     ORDER BY popular_rank NULLS LAST, name`,
    [req.query.category || null]
  );
  res.json(rows);
}));

// POST /api/menu  (admin)
router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { name, category, price, description = null, image_url = null, popular_rank = null } = req.body;
  if (!name || !category || price == null)
    throw new HttpError(400, "name, category, price wajib");
  const { rows } = await query(
    `INSERT INTO menu_items (name, category, price, description, image_url, popular_rank)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${COLS}`,
    [name, category, price, description, image_url, popular_rank]
  );
  res.status(201).json(rows[0]);
}));

// PUT /api/menu/:id  (admin)
router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE menu_items SET
       name = COALESCE($2, name), category = COALESCE($3, category), price = COALESCE($4, price),
       description = COALESCE($5, description), image_url = COALESCE($6, image_url),
       popular_rank = COALESCE($7, popular_rank), is_active = COALESCE($8, is_active)
     WHERE id = $1 RETURNING ${COLS}`,
    [req.params.id, b.name ?? null, b.category ?? null, b.price ?? null, b.description ?? null,
     b.image_url ?? null, b.popular_rank ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Menu tidak ditemukan");
  res.json(rows[0]);
}));

// DELETE /api/menu/:id  (admin) -> nonaktifkan
router.delete("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE menu_items SET is_active = FALSE WHERE id = $1", [req.params.id]);
  if (!rowCount) throw new HttpError(404, "Menu tidak ditemukan");
  res.json({ ok: true });
}));

export default router;
