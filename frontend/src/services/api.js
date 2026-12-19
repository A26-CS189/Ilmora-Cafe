// Klien HTTP terpadu untuk backend-web (kontrak: docs/api-contract.md).
// Semua respons berformat { success, data, meta } atau { success:false, error:{ code, message, details } }.
// Kosong di produksi = relatif ke origin yang sama (proxy /api server demo).
// trim + buang suffix /api: nilai env "/api " tidak boleh menggandakan path
// menjadi "/api /api/menu" (penyebab katalog publik kosong 19 Des 2026).
const BASE = String(
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:3000" : "")
)
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");
export const API_BASE_URL = BASE;

const TOKEN_KEY = "ilmora_token";
const LEGACY_BACKEND_TOKEN_KEY = "ilmora_backend_token";
const TIMEOUT_MS = 10000;

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_BACKEND_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_BACKEND_TOKEN_KEY);
    }
  } catch {
    /* abaikan */
  }
};

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

// api("/api/menu")  |  api("/api/auth/login", { method: "POST", body: {...} })
export async function api(path, { method = "GET", body, silent401 = false, timeoutMs = TIMEOUT_MS } = {}) {
  const token = getToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new ApiError(0, "TIMEOUT", `Backend tidak menjawab dalam ${timeoutMs / 1000} detik (${BASE}).`);
    }
    throw new ApiError(0, "NETWORK_ERROR", "Server tidak dapat dihubungi. Pastikan backend sedang berjalan.");
  } finally {
    clearTimeout(timer);
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    if (res.status === 401 && token && !silent401) onUnauthorized?.();
    throw new ApiError(
      res.status,
      json?.error?.code,
      json?.error?.message || `Permintaan gagal (${res.status}).`,
      json?.error?.details
    );
  }
  return json.data;
}

export async function getRecommendations(topN = 5) {
  const data = await api(`/api/recommendations?top_n=${encodeURIComponent(topN)}`);
  if (!data || !Array.isArray(data.items)) {
    throw new Error("Respons rekomendasi backend tidak sesuai format (data.items tidak ditemukan).");
  }
  return data;
}

export async function getForecast(horizonDays = 7) {
  const data = await api(`/api/admin/forecast?horizon_days=${encodeURIComponent(horizonDays)}`, { timeoutMs: 20000 });
  if (!Array.isArray(data?.items)) throw new Error("Server tidak mengirim data bahan untuk forecasting.");
  return {
    critical_alerts: Array.isArray(data.critical_alerts) ? data.critical_alerts : [],
    manager_summary: data?.manager_summary || data?.ai?.manager_summary || null,
    items: data.items,
  };
}

export async function postChat(message) {
  const data = await api("/api/chat", {
    method: "POST",
    body: { message },
  });
  if (!data || typeof data.reply !== "string") {
    throw new Error("Respons chat backend tidak sesuai format (data.reply tidak ditemukan).");
  }
  return data;
}
