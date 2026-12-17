import { Router } from "express";
import { query } from "../db.js";
import { wrap } from "../lib/http.js";
import { getConversion, getSpinCost } from "../lib/settings.js";

const router = Router();

// GET /api/menu (publik)  ?category=coffee|pastry|non
router.get("/menu", wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, category, price, description, image_url, popular_rank
     FROM menu_items WHERE is_active AND ($1::text IS NULL OR category = $1)
     ORDER BY popular_rank NULLS LAST, name`, [req.query.category || null]);
  res.json(rows);
}));

// GET /api/promos (publik) -> promo & pengumuman aktif yang belum berakhir
router.get("/promos", wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, code, tag, title, description, bonus_points, start_date::text AS start_date,
            end_date::text AS end_date, is_active
     FROM promos WHERE is_active AND (end_date IS NULL OR end_date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)
     ORDER BY id DESC`);
  res.json(rows);
}));

// GET /api/settings (publik) -> rasio konversi poin/XP dan biaya roulette
router.get("/settings", wrap(async (_req, res) => {
  res.json({ conversion: await getConversion({ query }), roulette_spin_cost: await getSpinCost({ query }) });
}));

export default router;
