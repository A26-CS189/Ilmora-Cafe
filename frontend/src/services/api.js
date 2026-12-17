// Klien API backend Express (backend/) untuk fitur AI: rekomendasi,
// forecasting, dan chat.
//
// Catatan sesi: token JWT backend disimpan di kunci localStorage TERPISAH
// dari sesi lokal loyaltyStore (customerSession/session). Login lokal
// frontend TIDAK otomatis menghasilkan token backend; pengguna perlu login
// backend (email/password akun backend) agar endpoint AI bisa dipanggil.

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const TOKEN_KEY = "ilmora_backend_token";
const USER_KEY = "ilmora_backend_user";
const TIMEOUT_MS = 8000;

export function getBackendToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getBackendUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function hasBackendToken() {
  return Boolean(getBackendToken());
}

export function clearBackendSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // localStorage tidak tersedia; abaikan.
  }
}

function serverErrorMessage(payload, status) {
  const msg =
    payload?.error?.message ||
    (typeof payload?.error === "string" ? payload.error : null) ||
    payload?.message;
  if (msg) return msg;
  if (status === 401) return "Sesi backend tidak valid atau sudah kedaluwarsa. Silakan login backend lagi.";
  if (status === 403) return "Akun backend ini tidak punya hak akses untuk fitur tersebut.";
  return `Backend menjawab dengan status ${status}.`;
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getBackendToken();
    if (!token) {
      throw new Error("Belum login backend. Masuk dengan akun backend terlebih dahulu.");
    }
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(
        `Backend tidak menjawab dalam ${TIMEOUT_MS / 1000} detik (${API_BASE_URL}). Periksa apakah backend berjalan.`
      );
    }
    throw new Error(
      `Tidak dapat terhubung ke backend di ${API_BASE_URL}. Periksa apakah backend berjalan dan VITE_API_BASE_URL benar.`
    );
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401) clearBackendSession();
    throw new Error(serverErrorMessage(payload, res.status));
  }
  return payload;
}

// POST /api/auth/login -> { token, user } (tidak dibungkus { success, data })
export async function loginBackend(email, password) {
  const payload = await request("/api/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  const token = payload?.token || payload?.data?.token;
  const user = payload?.user || payload?.data?.user || null;
  if (!token) {
    throw new Error("Login backend berhasil dihubungi, tetapi token tidak ditemukan pada respons.");
  }
  try {
    localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Token tetap dipakai untuk sesi halaman ini lewat pengembalian fungsi.
  }
  return user;
}

// GET /api/recommendations?top_n=5 (role member)
// -> data: { strategy, items: [{ menu_id, name?, score, reason }] }
export async function getRecommendations(topN = 5) {
  const payload = await request(`/api/recommendations?top_n=${encodeURIComponent(topN)}`);
  const data = payload?.data ?? payload;
  if (!data || !Array.isArray(data.items)) {
    throw new Error("Respons rekomendasi backend tidak sesuai format (data.items tidak ditemukan).");
  }
  return data;
}

// GET /api/admin/forecast?horizon_days=7 (role admin)
// -> data: { forecasts: [...], critical_alerts: [...], manager_summary? }
export async function getForecast(horizonDays = 7) {
  const payload = await request(
    `/api/admin/forecast?horizon_days=${encodeURIComponent(horizonDays)}`
  );
  const data = payload?.data ?? payload;
  if (!data || (!Array.isArray(data.forecasts) && !Array.isArray(data.critical_alerts))) {
    throw new Error("Respons forecast backend tidak sesuai format (data.forecasts/critical_alerts tidak ditemukan).");
  }
  return {
    forecasts: Array.isArray(data.forecasts) ? data.forecasts : [],
    critical_alerts: Array.isArray(data.critical_alerts) ? data.critical_alerts : [],
    manager_summary: data.manager_summary || null,
  };
}

// POST /api/chat { message } (member/kasir/admin) -> data: { reply, sources? }
export async function postChat(message) {
  const payload = await request("/api/chat", {
    method: "POST",
    body: { message },
  });
  const data = payload?.data ?? payload;
  if (!data || typeof data.reply !== "string") {
    throw new Error("Respons chat backend tidak sesuai format (data.reply tidak ditemukan).");
  }
  return data;
}

export { API_BASE_URL };
