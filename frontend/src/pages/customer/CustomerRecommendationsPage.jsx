import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Coins, Info, Sparkles } from "lucide-react";
import { BackendLoginForm } from "../../components/BackendLoginForm";
import { getRecommendations, hasBackendToken } from "../../services/api";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/primitives";
import { fmtIDR } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerRecommendationsPage() {
  const { menus, currentMember } = useLoyalty();
  const [cat, setCat] = useState("all");
  // status: "no-token" | "loading" | "ok" | "error"
  const [api, setApi] = useState({ status: "no-token", items: [], strategy: null, error: "" });

  const loadRecommendations = useCallback(async () => {
    if (!hasBackendToken()) {
      setApi({ status: "no-token", items: [], strategy: null, error: "" });
      return;
    }
    setApi((prev) => ({ ...prev, status: "loading", error: "" }));
    try {
      const data = await getRecommendations(5);
      setApi({ status: "ok", items: data.items, strategy: data.strategy || null, error: "" });
    } catch (err) {
      setApi({
        status: "error",
        items: [],
        strategy: null,
        error: err?.message || "Gagal memuat rekomendasi dari backend.",
      });
    }
  }, []);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  const seedByName = useMemo(
    () => new Map(menus.map((m) => [String(m.name).trim().toLowerCase(), m])),
    [menus]
  );
  const apiItems = api.items.map((item) => ({
    ...item,
    seed: item.name ? seedByName.get(String(item.name).trim().toLowerCase()) : undefined,
  }));
  const usingApi = api.status === "ok" && apiItems.length > 0;

  const popularTop4 = useMemo(
    () => [...menus].sort((a, b) => (a.popularRank || 99) - (b.popularRank || 99)).slice(0, 4),
    [menus]
  );

  const filteredCatalog = useMemo(() => {
    if (cat === "all") return menus;
    return menus.filter((m) => m.cat === cat);
  }, [menus, cat]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
          Rekomendasi &amp; Katalog Menu Ilmora Cafe
        </h1>
        <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
          Lihat menu pilihan dan estimasi perolehan Poin untuk pembelian di kasir.
        </p>
      </div>

      {/* Sumber rekomendasi dinyatakan terbuka: API backend atau fallback populer seed */}
      <div className="rounded-2xl border border-primary/20 bg-primary-soft/70 px-4 py-3 flex items-start gap-3 text-xs text-espresso">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-2.5 flex-1">
          <div>
            <p className="font-jakarta font-bold text-primary-dark">
              {usingApi
                ? `Sumber: API backend${api.strategy ? ` (strategi: ${api.strategy})` : ""}`
                : api.status === "loading"
                ? "Memuat rekomendasi dari API backend…"
                : "Mode Rekomendasi Populer (Fallback Data Lokal)"}
            </p>
            <p className="text-mutedslate mt-0.5">
              {usingApi
                ? `Rekomendasi untuk ${currentMember?.name || "Member"} dimuat dari GET /api/recommendations.`
                : api.status === "error"
                ? `API backend gagal dihubungi (${api.error}) Menampilkan menu terpopuler dari data lokal sebagai fallback.`
                : api.status === "loading"
                ? "Menghubungi backend; bila gagal, menu terpopuler lokal ditampilkan sebagai fallback."
                : `Belum login backend, jadi yang ditampilkan 4 menu terpopuler lokal untuk ${currentMember?.name || "Member"}. Login backend di bawah untuk rekomendasi personal dari API.`}
            </p>
          </div>
          <BackendLoginForm roleHint="member" onAuthenticated={loadRecommendations} />
        </div>
      </div>

      {/* Rekomendasi: hasil API bila berhasil, selain itu populer seed */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
            Rekomendasi Pilihan Hari Ini
          </CardTitle>
          <CardDescription>
            {usingApi
              ? "Hasil rekomendasi dari API backend."
              : "Menu paling diminati pengunjung Ilmora Cafe (data lokal)."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {usingApi ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {apiItems.map((item, idx) => (
                <div
                  key={item.menu_id || item.seed?.id || idx}
                  className="rounded-2xl border border-primary/20 bg-canvas overflow-hidden flex flex-col"
                >
                  {item.seed?.img && (
                    <img
                      src={item.seed.img}
                      alt={item.name || item.seed.name}
                      width={320}
                      height={180}
                      className="w-full h-36 object-cover bg-cream/30"
                    />
                  )}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <Badge variant="primary" className="mb-1.5 text-[10px]">
                        Rekomendasi API #{idx + 1}
                        {typeof item.score === "number"
                          ? ` · Skor ${item.score.toFixed(2)}`
                          : ""}
                      </Badge>
                      <p className="font-jakarta font-bold text-sm text-espresso">
                        {item.name || item.seed?.name || `Menu ${item.menu_id}`}
                      </p>
                      {item.reason && (
                        <p className="text-xs text-mutedslate mt-0.5">{item.reason}</p>
                      )}
                    </div>
                    {item.seed && (
                      <div className="flex items-center justify-between pt-2 border-t border-primary/10">
                        <span className="font-jakarta font-extrabold text-sm text-primary tabular-nums">
                          {fmtIDR(item.seed.price)}
                        </span>
                        <Badge variant="cream" className="text-[10px] tabular-nums">
                          <Coins className="w-3 h-3" aria-hidden="true" />
                          +{item.seed.poin} Poin
                        </Badge>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {popularTop4.map((menu) => (
                <div key={menu.id} className="rounded-2xl border border-primary/20 bg-canvas overflow-hidden flex flex-col">
                  <img
                    src={menu.img}
                    alt={menu.name}
                    width={320}
                    height={180}
                    className="w-full h-36 object-cover bg-cream/30"
                  />
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <Badge variant="primary" className="mb-1.5 text-[10px]">Terpopuler #{menu.popularRank}</Badge>
                      <p className="font-jakarta font-bold text-sm text-espresso">{menu.name}</p>
                      <p className="text-xs text-mutedslate mt-0.5">{menu.desc}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-primary/10">
                      <span className="font-jakarta font-extrabold text-sm text-primary tabular-nums">{fmtIDR(menu.price)}</span>
                      <Badge variant="cream" className="text-[10px] tabular-nums">
                        <Coins className="w-3 h-3" aria-hidden="true" />
                        +{menu.poin} Poin
                      </Badge>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Katalog Lengkap 18 Menu */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Katalog Menu Lengkap ({menus.length} Item)</CardTitle>
              <CardDescription>Pemesanan dilakukan langsung di meja kasir Ilmora Cafe.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: "Semua" },
                { id: "coffee", label: "Coffee" },
                { id: "non", label: "Non-Coffee" },
                { id: "pastry", label: "Pastry" }
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-jakarta font-semibold transition-colors ${
                    cat === c.id ? "bg-primary text-white" : "bg-primary-soft text-primary-dark"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredCatalog.map((menu) => (
              <div key={menu.id} className="rounded-2xl border border-primary/10 bg-canvas p-3 flex items-center gap-3">
                <img
                  src={menu.img}
                  alt={menu.name}
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-cream/30"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-jakarta font-bold text-sm text-espresso truncate">{menu.name}</p>
                  <p className="text-xs text-mutedslate line-clamp-1">{menu.desc}</p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <span className="font-jakarta font-bold text-xs text-primary tabular-nums">{fmtIDR(menu.price)}</span>
                    <span className="text-[11px] font-semibold text-espresso bg-cream px-2 py-0.5 rounded-full tabular-nums">
                      +{menu.poin} Poin
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
