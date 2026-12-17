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
    `SELECT id::text AS menu_id, name, category FROM menu_items WHERE is_active ORDER BY popular_rank NULLS LAST, name LIMIT 30`
  );

  const ai = await callAI("/ai/chat", {
    message,
    context: { menus, promos: [], cafe_info: { name: "Ilmora Cafe" } },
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
