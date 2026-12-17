import { Router } from "express";
import { query } from "../db.js";
import { memberOnly } from "../middleware/auth.js";
import { wrap } from "../lib/http.js";
import { callAI } from "../lib/ai.js";

const router = Router();

// GET /api/recommendations?top_n=4  (member)
// Memakai layanan AI (content-based) bila AI_ENABLED=true; jika mati/timeout -> fallback menu terpopuler.
router.get("/", ...memberOnly, wrap(async (req, res) => {
  const topN = Math.min(Number(req.query.top_n) || 4, 10);
  const code = (await query("SELECT member_code FROM members WHERE user_id = $1", [req.user.id])).rows[0]?.member_code;

  const catalog = (await query(
    `SELECT id, name, category, price, description, image_url FROM menu_items WHERE is_active`)).rows;
  const history = (await query(
    `SELECT ti.menu_item_id, ti.qty, t.created_at FROM transaction_items ti
     JOIN transactions t ON t.id = ti.transaction_id WHERE t.member_id = $1
     ORDER BY t.created_at DESC LIMIT 200`, [req.user.id])).rows;

  const ai = await callAI("/ai/recommendations", { member_id: code, transaction_history: history, menu_catalog: catalog, top_n: topN });
  if (ai?.items?.length) {
    const byId = Object.fromEntries(catalog.map((m) => [String(m.id), m]));
    return res.json({ strategy: ai.strategy || "content_based",
      items: ai.items.filter((i) => byId[String(i.menu_id)]).map((i) => ({ ...i, menu: byId[String(i.menu_id)] })) });
  }

  // Fallback deterministik: menu terpopuler 30 hari terakhir (cold-start friendly)
  const { rows } = await query(
    `SELECT mi.id, mi.name, mi.category, mi.price, mi.description, mi.image_url, COALESCE(SUM(ti.qty), 0)::int AS sold
     FROM menu_items mi
     LEFT JOIN transaction_items ti ON ti.menu_item_id = mi.id
     LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.created_at >= NOW() - INTERVAL '30 days'
     WHERE mi.is_active GROUP BY mi.id ORDER BY sold DESC, mi.popular_rank NULLS LAST, mi.name LIMIT $1`, [topN]);
  res.json({ strategy: "popular_fallback",
    items: rows.map((m, i) => ({ menu_id: m.id, score: Math.max(0.1, 1 - i * 0.1), reason: "Menu terpopuler di Ilmora Cafe", menu: m })) });
}));

export default router;
