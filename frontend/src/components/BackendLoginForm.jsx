import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button, Input } from "./ui/primitives";
import { clearBackendSession, getBackendUser, hasBackendToken, loginBackend } from "../services/api";

// Status akun untuk halaman rekomendasi, chat, dan forecasting.
// Bila sesi utama sudah masuk, tampilkan nama akunnya saja; kotak status
// tanpa nama tidak ditampilkan agar tidak membingungkan pengguna.
const roleLabel = { member: "Member", kasir: "Kasir", admin: "Admin" };
function nameFromToken() {
  try {
    const token = localStorage.getItem("ilmora_token") || localStorage.getItem("ilmora_backend_token");
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload?.name || null;
  } catch {
    return null;
  }
}
export function BackendLoginForm({ roleHint = "member", onAuthenticated }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(() => hasBackendToken());
  const [user, setUser] = useState(() => getBackendUser());

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const loggedInUser = await loginBackend(email.trim(), password);
      setUser(loggedInUser);
      setConnected(true);
      setPassword("");
      onAuthenticated?.();
    } catch (err) {
      setError(err?.message || "Gagal masuk. Periksa email dan kata sandimu.");
    } finally {
      setBusy(false);
    }
  }

  function handleDisconnect() {
    clearBackendSession();
    setConnected(false);
    setUser(null);
    onAuthenticated?.();
  }

  if (connected) {
    const displayName = user?.name || user?.email || nameFromToken();
    if (!displayName) return null;
    const role = roleLabel[user?.role || roleHint] || roleHint;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/15 bg-canvas px-3.5 py-2.5 text-xs text-espresso">
        <span>
          Masuk sebagai <strong>{displayName}</strong> ({role})
        </span>
        <Button type="button" variant="outline" size="sm" onClick={handleDisconnect}>
          Keluar
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-primary/15 bg-canvas px-3.5 py-3 space-y-2.5"
    >
      <p className="flex items-center gap-1.5 text-xs font-jakarta font-bold text-primary-dark">
        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
        Masuk sebagai {roleLabel[roleHint] || roleHint}
      </p>
      <p className="text-[11px] text-mutedslate">
        Masuk dengan email dan kata sandi akunmu untuk melanjutkan.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <label className="sr-only" htmlFor={`backend-email-${roleHint}`}>
          Email
        </label>
        <Input
          id={`backend-email-${roleHint}`}
          type="email"
          autoComplete="username"
          placeholder="nama@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="h-10"
        />
        <label className="sr-only" htmlFor={`backend-password-${roleHint}`}>
          Kata sandi
        </label>
        <Input
          id={`backend-password-${roleHint}`}
          type="password"
          autoComplete="current-password"
          placeholder="Kata sandi"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="h-10"
        />
        <Button type="submit" size="sm" disabled={busy} className="shrink-0 h-10">
          {busy ? "Memproses…" : "Masuk"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-foreground">
          {error}
        </p>
      )}
    </form>
  );
}
