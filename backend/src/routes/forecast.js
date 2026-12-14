import { Router } from "express";
import { query } from "../db.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { wrap } from "../lib/http.js";

const router = Router();
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const r2 = (n) => Math.round(n * 100) / 100;

// GET /api/forecast/ingredients  (kasir/admin)
// Prediksi sederhana (baseline) dari riwayat pemakaian bahan 28 hari terakhir:
//  - rata-rata harian = pemakaian 14 hari terakhir / 14
//  - prediksi per hari = rata-rata pemakaian pada hari yang sama dalam 28 hari terakhir
// Dipakai sebagai cadangan sampai layanan AI (backend-ai) terhubung.
router.get("/ingredients", authenticate, requireRole("kasir", "admin"), wrap(async (_req, res) => {
  const usage = `sm.type IN ('out','waste','production') AND sm.created_at >= NOW() - INTERVAL '28 days'`;
  const [ings, last14, byDow] = await Promise.all([
    query(`SELECT id, name, unit, current_stock, min_stock FROM ingredients WHERE is_active ORDER BY name`),
    query(`SELECT sm.ingredient_id, SUM(ABS(sm.qty)) AS total FROM stock_movements sm
           WHERE sm.type IN ('out','waste','production') AND sm.created_at >= NOW() - INTERVAL '14 days'
           GROUP BY 1`),
    query(`SELECT sm.ingredient_id,
                  EXTRACT(ISODOW FROM sm.created_at AT TIME ZONE 'Asia/Jakarta')::int AS dow,
                  SUM(ABS(sm.qty)) AS total
           FROM stock_movements sm WHERE ${usage} GROUP BY 1, 2`),
  ]);

  const avg = Object.fromEntries(last14.rows.map((r) => [r.ingredient_id, Number(r.total) / 14]));
  const dow = {};
  for (const r of byDow.rows) (dow[r.ingredient_id] ??= {})[r.dow] = Number(r.total) / 4;

  res.json(
    ings.rows.map((i) => {
      const a = avg[i.id] ?? 0;
      const series = DAYS.map((day, k) => ({ day, forecast: r2(dow[i.id]?.[k + 1] ?? a) }));
      const stock = Number(i.current_stock);
      return {
        id: i.id, name: i.name, unit: i.unit,
        current_stock: stock, min_stock: Number(i.min_stock),
        low_stock: stock <= Number(i.min_stock),
        avg_daily_usage: r2(a),
        weekly_need_estimate: r2(series.reduce((s, d) => s + d.forecast, 0)),
        days_left: a > 0 ? r2(stock / a) : null,
        daily_series: series,
        method: "moving_average_baseline",
      };
    })
  );
}));

export default router;
