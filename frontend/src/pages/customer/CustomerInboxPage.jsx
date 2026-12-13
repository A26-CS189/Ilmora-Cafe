import React, { useMemo } from "react";
import { Megaphone } from "lucide-react";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { fmtDate } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerInboxPage() {
  const { promos } = useLoyalty();
  const today = new Date().toISOString().slice(0, 10);

  const activePromos = useMemo(
    () => promos.filter((p) => p.isActive !== false && p.expiresAt >= today),
    [promos, today]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
          Info Kafe &amp; Kotak Masuk Promo
        </h1>
        <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
          Pengumuman resmi menu baru, jadwal event komunitas, dan kode promo langsung dari Ilmora Cafe.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Siaran Promo Aktif ({activePromos.length})</CardTitle>
          <CardDescription>Sebutkan kode promo atau tunjukkan QR Member saat memesan di kasir.</CardDescription>
        </CardHeader>
        <CardContent>
          {activePromos.length === 0 ? (
            <StateBox
              state="empty"
              title="Belum ada promo aktif saat ini"
              description="Pengumuman promo dan menu terbaru dari Admin akan langsung tampil di halaman ini."
            />
          ) : (
            <div className="space-y-3">
              {activePromos.map((p) => (
                <div key={p.id} className="rounded-2xl border border-primary/15 bg-canvas p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">
                        <Megaphone className="w-3 h-3" aria-hidden="true" />
                        {p.tag}
                      </Badge>
                      <Badge variant="cream">Kode: {p.code}</Badge>
                    </div>
                    <span className="text-xs text-mutedslate">Berlaku s.d. {fmtDate(p.expiresAt)}</span>
                  </div>
                  <h2 className="font-jakarta font-bold text-base text-espresso">{p.title}</h2>
                  <p className="text-xs sm:text-sm text-mutedslate">{p.desc}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
