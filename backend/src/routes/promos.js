import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";

const router = Router();

const COLS = `id, code, tag, title, description, bonus_points, xp_multiplier, weekend_only,
  start_hour, end_hour, category, requires_code,
  start_date::text AS start_date, end_date::text AS end_date, is_active`;

// GET /api/promos  (publik) -> promo aktif yang belum berakhir
router.get("/", wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT ${COLS} FROM promos
     WHERE is_active AND (end_date IS NULL OR end_date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)
     ORDER BY id`
  );
  res.json(rows);
}));

// ---------- ADMIN ----------
router.post("/", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  if (!b.code || !b.title) throw new HttpError(400, "code dan title wajib");
  try {
    const { rows } = await query(
      `INSERT INTO promos (code, tag, title, description, bonus_points, xp_multiplier, weekend_only,
                           start_hour, end_hour, category, requires_code, start_date, end_date)
       VALUES ($1,$2,$3,$4,COALESCE($5,0),COALESCE($6,1),COALESCE($7,FALSE),$8,$9,$10,COALESCE($11,FALSE),$12,$13)
       RETURNING ${COLS}`,
      [b.code.toUpperCase(), b.tag ?? null, b.title, b.description ?? null, b.bonus_points ?? null,
       b.xp_multiplier ?? null, b.weekend_only ?? null, b.start_hour ?? null, b.end_hour ?? null,
       b.category ?? null, b.requires_code ?? null, b.start_date ?? null, b.end_date ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Kode promo sudah ada");
    throw e;
  }
}));

router.put("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const b = req.body;
  const { rows } = await query(
    `UPDATE promos SET
       tag = COALESCE($2, tag), title = COALESCE($3, title), description = COALESCE($4, description),
       bonus_points = COALESCE($5, bonus_points), xp_multiplier = COALESCE($6, xp_multiplier),
       weekend_only = COALESCE($7, weekend_only), start_hour = COALESCE($8, start_hour),
       end_hour = COALESCE($9, end_hour), category = COALESCE($10, category),
       requires_code = COALESCE($11, requires_code), start_date = COALESCE($12, start_date),
       end_date = COALESCE($13, end_date), is_active = COALESCE($14, is_active)
     WHERE id = $1 RETURNING ${COLS}`,
    [req.params.id, b.tag ?? null, b.title ?? null, b.description ?? null, b.bonus_points ?? null,
     b.xp_multiplier ?? null, b.weekend_only ?? null, b.start_hour ?? null, b.end_hour ?? null,
     b.category ?? null, b.requires_code ?? null, b.start_date ?? null, b.end_date ?? null, b.is_active ?? null]
  );
  if (!rows[0]) throw new HttpError(404, "Promo tidak ditemukan");
  res.json(rows[0]);
}));

router.delete("/:id", authenticate, requireRole("admin"), wrap(async (req, res) => {
  const { rowCount } = await query("UPDATE promos SET is_active = FALSE WHERE id = $1", [req.params.id]);
  if (!rowCount) throw new HttpError(404, "Promo tidak ditemukan");
  res.json({ ok: true });
}));

export default router;
