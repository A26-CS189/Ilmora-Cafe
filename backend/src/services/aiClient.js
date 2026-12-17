// Klien HTTP backend-web -> backend-ai (kontrak docs/api-contract.md §4).
//
// backend-ai bersifat stateless: data (riwayat transaksi, katalog menu,
// pemakaian bahan, stok) diambil backend-web dari PostgreSQL lalu dikirim
// di badan request. Selama AI_ENABLED=false, atau backend-ai tidak
// terjangkau/timeout/error, fungsi di sini mengembalikan null dan pemanggil
// menjalankan fallback deterministik (graceful fallback wajib, kontrak §3B).

export function createAiClient({
  enabled = process.env.AI_ENABLED === "true",
  baseUrl = process.env.AI_SERVICE_URL || "http://localhost:8000",
  timeoutMs = Number(process.env.AI_TIMEOUT_MS || 5000),
  fetchImpl = fetch,
} = {}) {
  const root = String(baseUrl).replace(/\/+$/, "");

  async function post(path, payload) {
    if (!enabled) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${root}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = await res.json();
      // backend-ai membungkus respons { success, data } seperti kontrak §1;
      // terima juga bentuk data langsung agar tahan perubahan kecil.
      return body?.data ?? body ?? null;
    } catch {
      return null; // backend-ai mati/timeout -> fallback di pemanggil
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    enabled,
    // POST /ai/recommendations { member_id, transaction_history, menu_catalog, top_n }
    recommendations: (payload) => post("/ai/recommendations", payload),
    // POST /ai/forecast/ingredients { usage_history, current_stocks, horizon_days }
    forecastIngredients: (payload) => post("/ai/forecast/ingredients", payload),
    // POST /ai/chat { message, context }
    chat: (payload) => post("/ai/chat", payload),
  };
}

export const aiClient = createAiClient();
