import { Router } from "express";
import { query } from "../db.js";
import { authenticate } from "../middleware/auth.js";
import { wrap } from "../lib/http.js";
import { callAI } from "../lib/ai.js";

const router = Router();

// POST /api/chat  { message }  (member/kasir/admin)
// Memanggil backend-ai /ai/chat bila aktif; fallback deterministik bila AI mati/nonaktif.
router.post("/", authenticate, wrap(async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "message wajib diisi" } });
  }

  const { rows: menus } = await query(
    `SELECT id::text AS menu_id, name, category, price, description, popular_rank FROM menu_items WHERE is_active ORDER BY popular_rank NULLS LAST, name LIMIT 30`
  );

  const { rows: promos } = await query(
    `SELECT code, tag, title, description, bonus_points, end_date::text AS end_date
     FROM promos WHERE is_active AND (end_date IS NULL OR end_date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date)
     ORDER BY id DESC LIMIT 10`
  );

  // Rekomendasi F-08 yang sama dengan halaman rekomendasi (fallback terpopuler).
  let recommendations = [];
  let recStrategy = "popular_fallback";
  try {
    const code = (await query("SELECT member_code FROM members WHERE user_id = $1", [req.user.id])).rows[0]?.member_code;
    const catalog = (await query(
      `SELECT id, name, category, price, description, image_url FROM menu_items WHERE is_active`)).rows;
    const history = (await query(
      `SELECT ti.menu_item_id, ti.qty, t.created_at FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id WHERE t.member_id = $1
       ORDER BY t.created_at DESC LIMIT 200`, [req.user.id])).rows;
    const rec = await callAI("/ai/recommendations", { member_id: code, transaction_history: history, menu_catalog: catalog, top_n: 5 });
    if (rec?.items?.length) {
      const byId = Object.fromEntries(catalog.map((m) => [String(m.id), m]));
      recommendations = rec.items.filter((i) => byId[String(i.menu_id)]).map((i) => ({
        name: byId[String(i.menu_id)].name, category: byId[String(i.menu_id)].category,
        price: Number(byId[String(i.menu_id)].price), description: byId[String(i.menu_id)].description,
        reason: i.reason || "Sesuai riwayat pesananmu", score: i.score,
      }));
      recStrategy = rec.strategy || "content_based";
    }
  } catch { /* fallback di bawah */ }
  if (!recommendations.length) {
    const { rows } = await query(
      `SELECT mi.name, mi.category, mi.price, mi.description, COALESCE(SUM(ti.qty), 0)::int AS sold
       FROM menu_items mi
       LEFT JOIN transaction_items ti ON ti.menu_item_id = mi.id
       LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.created_at >= NOW() - INTERVAL '30 days'
       WHERE mi.is_active GROUP BY mi.id ORDER BY sold DESC, mi.popular_rank NULLS LAST, mi.name LIMIT 5`);
    recommendations = rows.map((m) => ({ name: m.name, category: m.category, price: Number(m.price),
      description: m.description, reason: "Menu terpopuler di Ilmora Cafe" }));
  }

  const ai = await callAI("/ai/chat", {
    message,
    context: { menus, promos, recommendations, recommendation_strategy: recStrategy,
               cafe_info: { name: "Ilmora Cafe", demo_note: "Demo: riwayat transaksi yang dipakai adalah data sintetis." } },
  });

  res.json(
    ai?.reply
      ? ai
      : {
          reply: "Maaf, asisten AI sedang tidak aktif. Silakan tanya kasir kami atau lihat menu dan promo yang tersedia.",
          sources: [],
        }
  );
}));

export default router;
