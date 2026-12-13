import React, { useMemo, useState } from "react";
import { Coins, Info, Sparkles } from "lucide-react";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/primitives";
import { fmtIDR } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerRecommendationsPage() {
  const { menus, currentMember } = useLoyalty();
  const [cat, setCat] = useState("all");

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

      {/* Honest Phase 1 Fallback Notice */}
      <div className="rounded-2xl border border-primary/20 bg-primary-soft/70 px-4 py-3 flex items-start gap-3 text-xs text-espresso">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-jakarta font-bold text-primary-dark">
            Mode Rekomendasi Populer (Fallback Fase 1)
          </p>
          <p className="text-mutedslate mt-0.5">
            Menampilkan 4 menu terpopuler untuk {currentMember?.name || "Member"}. Personalisasi berbasis Content-Based Filtering (FastAPI) akan dihubungkan pada Fase 2.
          </p>
        </div>
      </div>

      {/* Top 4 Rekomendasi */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
            Rekomendasi Pilihan Hari Ini
          </CardTitle>
          <CardDescription>Menu paling diminati pengunjung Ilmora Cafe.</CardDescription>
        </CardHeader>
        <CardContent>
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
