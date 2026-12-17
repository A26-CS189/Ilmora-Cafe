import React, { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button, Input } from "./ui/primitives";
import { clearBackendSession, getBackendUser, hasBackendToken, loginBackend } from "../services/api";

// Form login backend kecil untuk demo fitur AI. Sesi lokal frontend
// (loyaltyStore) terpisah dari token JWT backend, jadi login ini memang
// langkah tambahan yang dinyatakan terbuka ke pengguna.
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
      setError(err?.message || "Login backend gagal.");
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
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/15 bg-canvas px-3.5 py-2.5 text-xs text-espresso">
        <span>
          Terhubung ke backend
          {user?.email ? (
            <>
              {" "}sebagai <strong>{user.email}</strong>
              {user.role ? ` (role: ${user.role})` : ""}
            </>
          ) : (
            " (token tersimpan)"
          )}
          .
        </span>
        <Button type="button" variant="outline" size="sm" onClick={handleDisconnect}>
          Putuskan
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
        Login backend untuk data AI (akun {roleHint})
      </p>
      <p className="text-[11px] text-mutedslate">
        Sesi login lokal aplikasi ini terpisah dari backend. Masuk dengan email
        dan password akun backend agar rekomendasi/forecast/chat AI dimuat dari API.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <label className="sr-only" htmlFor={`backend-email-${roleHint}`}>
          Email backend
        </label>
        <Input
          id={`backend-email-${roleHint}`}
          type="email"
          autoComplete="username"
          placeholder="email@contoh.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="h-10"
        />
        <label className="sr-only" htmlFor={`backend-password-${roleHint}`}>
          Password backend
        </label>
        <Input
          id={`backend-password-${roleHint}`}
          type="password"
          autoComplete="current-password"
          placeholder="Password backend"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="h-10"
        />
        <Button type="submit" size="sm" disabled={busy} className="shrink-0 h-10">
          {busy ? "Menghubungkan…" : "Login Backend"}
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
