// Fallback deterministik saat AI_ENABLED=false atau backend-ai mati
// (kontrak docs/api-contract.md §3B/§3D: graceful fallback wajib).
// Fungsi murni tanpa akses DB agar mudah diuji.

/**
 * Rekomendasi menu populer dari katalog (popularity = total qty terjual).
 * Menu yang sudah pernah dibeli member dikecualikan, sama seperti
 * perilaku recommender backend-ai.
 */
export function popularFallback(menuCatalog, transactionHistory = [], topN = 5) {
  const bought = new Set(transactionHistory.map((t) => String(t.menu_id)));
  const items = [...menuCatalog]
    .filter((m) => !bought.has(String(m.menu_id)))
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, topN)
    .map((m) => ({
      menu_id: String(m.menu_id),
      name: m.name || "",
      score: null,
      reason: "Menu terlaris di Ilmora Cafe",
    }));
  return { strategy: "popular_fallback", items };
}

/**
 * Alert stok dari database saja: bahan di bawah min_stock ditandai.
 * Tanpa backend-ai tidak ada prediksi kebutuhan, jadi forecasts kosong
 * dan estimated_days_remaining tidak dihitung.
 */
export function forecastFallback(currentStocks = []) {
  const critical_alerts = currentStocks
    .filter((s) => s.min_stock != null && Number(s.stock) <= Number(s.min_stock))
    .map((s) => ({
      ingredient_id: String(s.ingredient_id),
      name: s.name || "",
      estimated_days_remaining: null,
      severity: Number(s.stock) <= Number(s.min_stock) / 2 ? "critical" : "warning",
    }));
  return {
    forecasts: [],
    critical_alerts,
    manager_summary:
      "backend-ai tidak aktif; menampilkan alert stok minimum dari database saja.",
  };
}

export function chatFallback() {
  return {
    reply:
      "Maaf, asisten AI sedang tidak aktif. Silakan tanya kasir kami atau lihat menu dan promo yang tersedia.",
    sources: [],
  };
}
