import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { aiClient } from "../services/aiClient.js";
import {
  popularFallback,
  forecastFallback,
  chatFallback,
} from "../services/aiFallback.js";

// Integrasi backend-web -> backend-ai (kontrak docs/api-contract.md §3B,
// §3D, §4). backend-web mengambil data dari PostgreSQL, mengirimnya ke
// backend-ai, dan menjalankan fallback deterministik bila AI_ENABLED=false
// atau backend-ai tidak terjangkau.

const router = Router();

async function menuCatalog() {
  const { rows } = await query(
    `SELECT mi.id, mi.name, mi.category,
            COALESCE(SUM(ti.qty), 0) AS popularity
     FROM menu_items mi
     LEFT JOIN transaction_items ti ON ti.menu_item_id = mi.id
     WHERE mi.is_active
     GROUP BY mi.id, mi.name, mi.category
     ORDER BY popularity DESC, mi.name`
  );
  return rows.map((r) => ({
    menu_id: String(r.id),
    name: r.name,
    category: r.category,
    // menu_items belum punya kolom tags; kategori dipakai sebagai tag
    // awal content-based sampai kolom tags (kontrak §2B) tersedia.
    tags: r.category ? [String(r.category).toLowerCase()] : [],
    popularity: Number(r.popularity) || 0,
  }));
}

// GET /api/recommendations?top_n=5  (member)
router.get("/recommendations", authenticate, requireRole("member"), async (req, res, next) => {
  try {
    const topN = Math.min(Math.max(Number(req.query.top_n) || 5, 1), 20);
    const { rows: memberRows } = await query(
      "SELECT member_code FROM members WHERE user_id = $1",
      [req.user.id]
    );
    // Kontrak §4: member_id memakai member_code (mis. ILM-001).
    const memberId = memberRows[0]?.member_code || String(req.user.id);

    const { rows: historyRows } = await query(
      `SELECT ti.menu_item_id AS menu_id, SUM(ti.qty)::int AS qty
       FROM transactions t
       JOIN transaction_items ti ON ti.transaction_id = t.id
       WHERE t.member_id = $1
       GROUP BY ti.menu_item_id`,
      [req.user.id]
    );
    const transactionHistory = historyRows.map((r) => ({
      menu_id: String(r.menu_id),
      qty: r.qty,
    }));
    const catalog = await menuCatalog();

    const ai = await aiClient.recommendations({
      member_id: memberId,
      transaction_history: transactionHistory,
      menu_catalog: catalog,
      top_n: topN,
    });
    const data = ai?.items ? ai : popularFallback(catalog, transactionHistory, topN);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
});

// GET /api/admin/forecast?horizon_days=7  (admin)
router.get("/admin/forecast", authenticate, requireRole("admin"), async (req, res, next) => {
  try {
    const horizonDays = Math.min(Math.max(Number(req.query.horizon_days) || 7, 1), 30);
    const { rows: usageRows } = await query(
      `SELECT day::text AS date, ingredient_id, qty_out AS qty
       FROM v_ds_ingredient_usage_daily
       WHERE qty_out > 0 AND day >= CURRENT_DATE - INTERVAL '122 days'
       ORDER BY day`
    );
    const { rows: stockRows } = await query(
      `SELECT id, name, unit, current_stock, min_stock
       FROM ingredients WHERE is_active ORDER BY name`
    );
    const currentStocks = stockRows.map((r) => ({
      ingredient_id: String(r.id),
      name: r.name,
      stock: Number(r.current_stock),
      unit: r.unit,
      min_stock: Number(r.min_stock),
    }));

    const ai = await aiClient.forecastIngredients({
      usage_history: usageRows.map((r) => ({
        date: r.date,
        ingredient_id: String(r.ingredient_id),
        qty: Number(r.qty),
      })),
      current_stocks: currentStocks,
      horizon_days: horizonDays,
    });
    const data = ai?.forecasts ? ai : forecastFallback(currentStocks);
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
});

// POST /api/chat  { message }  (member/kasir/admin)
router.post("/chat", authenticate, async (req, res, next) => {
  try {
    const message = String(req.body?.message || "").trim();
    if (!message)
      return res
        .status(400)
        .json({ success: false, error: { code: "VALIDATION", message: "message wajib" } });
    const catalog = await menuCatalog();
    const ai = await aiClient.chat({
      message,
      context: { menus: catalog, promos: [], cafe_info: { name: "Ilmora Cafe" } },
    });
    res.json({ success: true, data: ai?.reply ? ai : chatFallback() });
  } catch (e) {
    next(e);
  }
});

export default router;
