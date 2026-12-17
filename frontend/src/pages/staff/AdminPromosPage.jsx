import React, { useState } from "react";
import { Megaphone, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, StateBox, Textarea } from "../../components/ui/primitives";
import { fmtDate } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function AdminPromosPage() {
  const { promos, savePromo, deletePromo } = useLoyalty();
  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    tag: "Promo Spesial",
    code: "",
    title: "",
    desc: "",
    bonusPoints: "0",
    startDate: today,
    expiresAt: ""
  });
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await savePromo({
      ...form,
      bonusPoints: Number(form.bonusPoints) || 0,
      isActive: true
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setForm({
      tag: "Promo Spesial",
      code: "",
      title: "",
      desc: "",
      bonusPoints: "0",
      startDate: today,
      expiresAt: ""
    });
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Buat Promo &amp; Siaran Informasi</CardTitle>
          <CardDescription>
            Informasi yang diterbitkan tampil terpusat di Inbox Member sebagai pengganti broadcast manual satu per satu.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            {error && (
              <div
                role="alert"
                className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
              >
                <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="promo-tag" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Kategori Info
                </label>
                <Input
                  id="promo-tag"
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                  placeholder="Happy Hour / Menu Baru"
                />
              </div>
              <div>
                <label htmlFor="promo-code" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Kode Promo
                </label>
                <Input
                  id="promo-code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="ILMORA20"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="promo-title" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                Judul Pengumuman / Promo
              </label>
              <Input
                id="promo-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Diskon WFA Pagi untuk Mahasiswa"
                required
              />
            </div>

            <div>
              <label htmlFor="promo-desc" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                Isi Pesan Broadcast
              </label>
              <Textarea
                id="promo-desc"
                rows={3}
                value={form.desc}
                onChange={(e) => setForm({ ...form, desc: e.target.value })}
                placeholder="Jelaskan mekanisme promo, menu baru, atau jadwal event kafe..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="promo-pts" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Bonus Poin
                </label>
                <Input
                  id="promo-pts"
                  type="number"
                  value={form.bonusPoints}
                  onChange={(e) => setForm({ ...form, bonusPoints: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="promo-start" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Mulai
                </label>
                <Input
                  id="promo-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <label htmlFor="promo-exp" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Kedaluwarsa
                </label>
                <Input
                  id="promo-exp"
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  required
                />
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Terbitkan ke Inbox Member
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Daftar Pengumuman &amp; Promo Aktif ({promos.length})</CardTitle>
          <CardDescription>Pratinjau konten yang tampil di halaman Inbox Promo aplikasi member.</CardDescription>
        </CardHeader>
        <CardContent>
          {promos.length === 0 ? (
            <StateBox
              state="empty"
              title="Belum ada promo atau pengumuman"
              description="Tambahkan info promo atau menu baru melalui formulir di samping."
            />
          ) : (
            <div className="space-y-3">
              {promos.map((p) => {
                const isExpired = p.expiresAt < today;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-primary/15 bg-canvas p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="primary">
                          <Megaphone className="w-3 h-3" aria-hidden="true" />
                          {p.tag}
                        </Badge>
                        <Badge variant="cream">{p.code}</Badge>
                        <Badge variant={isExpired ? "danger" : "success"}>
                          {isExpired ? "Kedaluwarsa" : "Aktif"}
                        </Badge>
                      </div>
                      <h3 className="font-jakarta font-bold text-sm sm:text-base text-espresso">
                        {p.title}
                      </h3>
                      <p className="text-xs text-mutedslate">{p.desc}</p>
                      <p className="text-[11px] text-mutedslate pt-1">
                        Periode: {fmtDate(p.startDate)} s.d. {fmtDate(p.expiresAt)}
                        {p.bonusPoints > 0 ? ` · Bonus +${p.bonusPoints} Poin` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus promo ${p.title}`}
                      onClick={() => deletePromo(p.id)}
                      className="text-danger hover:bg-danger-soft/50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
