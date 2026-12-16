// Klien HTTP untuk backend-web (kontrak: docs/api-contract.md).
// Semua respons berformat { success, data, meta } atau { success:false, error:{ code, message, details } }.
const BASE = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const TOKEN_KEY = "ilmora_token";

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* abaikan */ }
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
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

// api("/api/menu")  |  api("/api/auth/login", { method: "POST", body: {...} })
export async function api(path, { method = "GET", body, silent401 = false } = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Server tidak dapat dihubungi. Pastikan backend sedang berjalan.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    if (res.status === 401 && token && !silent401) onUnauthorized?.();
    throw new ApiError(res.status, json?.error?.code, json?.error?.message || `Permintaan gagal (${res.status}).`, json?.error?.details);
  }
  return json.data;
}
