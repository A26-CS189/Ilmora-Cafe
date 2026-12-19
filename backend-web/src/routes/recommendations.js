import { Router } from "express";
import { query } from "../db.js";
import { memberOnly } from "../middleware/auth.js";
import { wrap } from "../lib/http.js";
import { callAI } from "../lib/ai.js";

const router = Router();

const categoryLabel = (category) => ({
  coffee: "kopi", non: "non-kopi", "non-coffee": "non-kopi", pastry: "pastry",
}[String(category || "").trim().toLowerCase()] || String(category || "menu").toLowerCase());

// Kontrak backend-ai memakai menu_id/tags/popularity, bukan nama kolom DB.
const aiCatalog = (catalog) => catalog.map((m) => ({
  menu_id: String(m.id), name: m.name, category: m.category,
  tags: [String(m.category || "").trim().toLowerCase()].filter(Boolean),
  popularity: m.popular_rank ? Math.max(0, 100 - Number(m.popular_rank)) : 0,
}));
const aiHistory = (history) => history.map((h) => ({
  menu_id: String(h.menu_item_id), qty: Number(h.qty) || 1,
}));
const readableReason = (item, menu) => {
  const raw = String(item?.reason || "").trim();
  if (raw.startsWith("tag sama:")) {
    const tags = raw.slice("tag sama:".length).split(",").map((t) => categoryLabel(t)).filter(Boolean);
    return `Mirip selera pembelianmu (${[...new Set(tags)].join(", ")}).`;
  }
  if (raw && !raw.startsWith("fallback:")) return raw;
  return `Pilihan ${categoryLabel(menu?.category)} yang paling diminati pengunjung Ilmora Cafe.`;
};


// GET /api/recommendations?top_n=4  (member)
// Memakai layanan AI (content-based) bila AI_ENABLED=true; jika mati/timeout -> fallback menu terpopuler.
router.get("/", ...memberOnly, wrap(async (req, res) => {
  const topN = Math.min(Number(req.query.top_n) || 4, 10);
  const code = (await query("SELECT member_code FROM members WHERE user_id = $1", [req.user.id])).rows[0]?.member_code;

  const catalog = (await query(
    `SELECT id, name, category, price, description, image_url, popular_rank FROM menu_items WHERE is_active`)).rows;
  const history = (await query(
    `SELECT ti.menu_item_id, ti.qty, t.created_at FROM transaction_items ti
     JOIN transactions t ON t.id = ti.transaction_id WHERE t.member_id = $1
     ORDER BY t.created_at DESC LIMIT 200`, [req.user.id])).rows;

  const ai = await callAI("/ai/recommendations", { member_id: code, transaction_history: aiHistory(history), menu_catalog: aiCatalog(catalog), top_n: topN });
  if (ai?.items?.length) {
    const byId = Object.fromEntries(catalog.map((m) => [String(m.id), m]));
    return res.json({ strategy: ai.strategy || "content_based",
      items: ai.items.filter((i) => byId[String(i.menu_id)]).map((i) => {
        const menu = byId[String(i.menu_id)];
        return { ...i, name: i.name || menu.name, reason: readableReason(i, menu), menu };
      }) });
  }

  // Fallback deterministik: menu terpopuler 30 hari terakhir (cold-start friendly)
  const { rows } = await query(
    `SELECT mi.id, mi.name, mi.category, mi.price, mi.description, mi.image_url, COALESCE(SUM(ti.qty), 0)::int AS sold
     FROM menu_items mi
     LEFT JOIN transaction_items ti ON ti.menu_item_id = mi.id
     LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.created_at >= NOW() - INTERVAL '30 days'
     WHERE mi.is_active GROUP BY mi.id ORDER BY sold DESC, mi.popular_rank NULLS LAST, mi.name LIMIT $1`, [topN]);
  res.json({ strategy: "popular_fallback",
    items: rows.map((m, i) => ({
      menu_id: m.id, name: m.name, score: Math.max(0.1, 1 - i * 0.1),
      reason: m.sold > 0
        ? `Paling diminati pengunjung: ${m.sold} porsi terjual pada data demo 30 hari terakhir.`
        : `Pilihan ${categoryLabel(m.category)} yang paling diminati pengunjung Ilmora Cafe.`,
      menu: m,
    })) });
}));

export default router;
