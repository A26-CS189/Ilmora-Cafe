import { Router } from "express";
import { query } from "../db.js";
import { requireApiKey } from "../middleware/auth.js";

const router = Router();
router.use(requireApiKey);

const page = (req) => ({
  limit: Math.min(Number(req.query.limit) || 100, 1000),
  offset: Number(req.query.offset) || 0,
});

// GET /api/ds/transactions?from=2026-12-01&to=2026-12-31&limit=100&offset=0
router.get("/transactions", async (req, res, next) => {
  try {
    const { limit, offset } = page(req);
    const { rows } = await query(
      `SELECT * FROM v_ds_transactions
       WHERE ($1::date IS NULL OR created_at >= $1::date)
         AND ($2::date IS NULL OR created_at < $2::date + 1)
       ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
      [req.query.from || null, req.query.to || null, limit, offset]
    );
    res.json({ count: rows.length, limit, offset, data: rows });
  } catch (e) {
    next(e);
  }
});

// GET /api/ds/members/summary
router.get("/members/summary", async (req, res, next) => {
  try {
    const { limit, offset } = page(req);
    const { rows } = await query(
      "SELECT * FROM v_ds_member_summary ORDER BY member_id LIMIT $1 OFFSET $2",
      [limit, offset]
    );
    res.json({ count: rows.length, limit, offset, data: rows });
  } catch (e) {
    next(e);
  }
});

// GET /api/ds/ingredients/usage?from=&to=
router.get("/ingredients/usage", async (req, res, next) => {
  try {
    const { limit, offset } = page(req);
    const { rows } = await query(
      `SELECT * FROM v_ds_ingredient_usage_daily
       WHERE ($1::date IS NULL OR day >= $1::date)
         AND ($2::date IS NULL OR day <= $2::date)
       ORDER BY day DESC LIMIT $3 OFFSET $4`,
      [req.query.from || null, req.query.to || null, limit, offset]
    );
    res.json({ count: rows.length, limit, offset, data: rows });
  } catch (e) {
    next(e);
  }
});

export default router;
