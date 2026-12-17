import React, { useState } from "react";
import { Info, MessageCircle, Send } from "lucide-react";
import { BackendLoginForm } from "../../components/BackendLoginForm";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../../components/ui/primitives";
import { hasBackendToken, postChat } from "../../services/api";

const FALLBACK_REPLY =
  "Maaf, asisten AI belum dapat dihubungi. Silakan tanya kasir kami atau lihat menu dan promo yang tersedia.";

export function CustomerChatPage() {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Halo! Tanyakan menu, promo, atau info Ilmora Cafe di sini.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(() => hasBackendToken());

  async function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setMessages((prev) => [...prev, { role: "user", text }]);

    if (!hasBackendToken()) {
      setConnected(false);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `${FALLBACK_REPLY} (Belum login backend, jadi pesan belum dikirim ke API.)`,
        },
      ]);
      return;
    }

    setBusy(true);
    try {
      const data = await postChat(text);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply,
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      ]);
    } catch (err) {
      setConnected(hasBackendToken());
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `${FALLBACK_REPLY} (${err?.message || "API chat gagal dihubungi."})`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
          Chat Asisten Ilmora
        </h1>
        <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
          Tanya menu dan info kafe lewat asisten AI.
        </p>
      </div>

      <div className="rounded-2xl border border-primary/20 bg-primary-soft/70 px-4 py-3 flex items-start gap-3 text-xs text-espresso">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-2.5 flex-1">
          <div>
            <p className="font-jakarta font-bold text-primary-dark">
              {connected ? "Sumber: API backend (POST /api/chat)" : "Chat AI belum terhubung ke backend"}
            </p>
            <p className="text-mutedslate mt-0.5">
              {connected
                ? "Pesan dikirim ke backend; bila backend-ai nonaktif, backend mengembalikan jawaban fallback-nya sendiri."
                : "Login backend sebagai member agar pesan benar-benar dikirim ke API chat. Tanpa itu, jawaban yang tampil adalah pesan fallback lokal."}
            </p>
          </div>
          <BackendLoginForm
            roleHint="member"
            onAuthenticated={() => setConnected(hasBackendToken())}
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="w-4 h-4 text-primary" aria-hidden="true" />
            Percakapan
          </CardTitle>
          <CardDescription>Riwayat chat hanya tersimpan selama halaman ini dibuka.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2.5" aria-live="polite">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                  m.role === "user"
                    ? "ml-auto bg-primary text-white"
                    : "bg-canvas border border-primary/15 text-espresso"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.sources?.length > 0 && (
                  <p className="mt-1.5 text-[11px] opacity-75">
                    Sumber: {m.sources.map((s) => (typeof s === "string" ? s : s.title || s.name || JSON.stringify(s))).join(", ")}
                  </p>
                )}
              </div>
            ))}
            {busy && <p className="text-xs text-mutedslate">Asisten sedang menjawab…</p>}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <label className="sr-only" htmlFor="chat-input">
              Pesan untuk asisten
            </label>
            <Input
              id="chat-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Contoh: menu kopi yang tidak terlalu manis apa?"
              className="h-11"
            />
            <Button type="submit" disabled={busy || !draft.trim()} className="shrink-0 h-11">
              <Send className="w-4 h-4" aria-hidden="true" />
              Kirim
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
