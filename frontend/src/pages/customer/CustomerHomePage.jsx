import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronRight, Coins, Disc3, Gift, QrCode, Swords, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/primitives";
import { fmtDate, fmtIDR, fmtNumber, isVoucherExpired, TIER_THRESHOLDS, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

function nextTierProgress(xp, currentTier) {
  if (currentTier === "Platinum") return { next: null, pct: 100, needed: 0 };
  if (currentTier === "Gold") {
    return { next: "Platinum", pct: Math.min(100, Math.round(((xp - 2500) / 2500) * 100)), needed: Math.max(0, TIER_THRESHOLDS.Platinum - xp) };
  }
  if (currentTier === "Silver") {
    return { next: "Gold", pct: Math.min(100, Math.round(((xp - 1000) / 1500) * 100)), needed: Math.max(0, TIER_THRESHOLDS.Gold - xp) };
  }
  return { next: "Silver", pct: Math.min(100, Math.round((xp / 1000) * 100)), needed: Math.max(0, TIER_THRESHOLDS.Silver - xp) };
}

export function CustomerHomePage() {
  const { currentMember, battlePass, menus, promos, vouchers } = useLoyalty();
  const [qrOpen, setQrOpen] = useState(false);

  const member = currentMember;
  const tierProg = useMemo(() => nextTierProgress(member?.xp || 0, member?.tier || "Bronze"), [member]);

  const activeVouchersCount = useMemo(
    () =>
      vouchers.filter(
        (v) => v.memberId === member?.id && !v.used && !isVoucherExpired(v)
      ).length,
    [vouchers, member]
  );

  const passLevel = useMemo(() => {
    const perLvl = Math.max(1, Number(battlePass.xpPerLevel || 250));
    return Math.min(battlePass.maxLevel, Math.floor((member?.passXp || 0) / perLvl) + 1);
  }, [battlePass, member]);

  const featuredMenus = useMemo(() => menus.slice(0, 4), [menus]);
  const latestPromo = promos[0];

  if (!member) return null;

  return (
    <div className="space-y-6">
      {/* Hero Member Card */}
      <section className="rounded-3xl bg-espresso text-white p-5 sm:p-7 shadow-elevated grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cream" className="text-xs">
              {member.id}
            </Badge>
            <Badge variant={tierBadgeVariant(member.tier)} className="text-xs">
              Tier {member.tier}
            </Badge>
            <span className="text-xs text-cream/80">Bergabung {member.joinDate}</span>
          </div>

          <div>
            <h1 className="font-jakarta font-extrabold text-2xl sm:text-3xl tracking-tight">
              Halo, {member.name}
            </h1>
            <p className="text-xs sm:text-sm text-cream/85 mt-1">
              Tunjukkan QR Member saat memesan di kasir untuk mengumpulkan Poin dan Pass XP secara otomatis.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-white/10 border border-cream/20 p-3.5">
              <p className="text-[11px] font-jakarta font-semibold uppercase tracking-wide text-cream/80">
                Saldo Poin Aktif
              </p>
              <p className="font-jakarta font-extrabold text-2xl text-white tabular-nums mt-0.5">
                {fmtNumber(member.points)} <span className="text-sm font-semibold text-cream">Poin</span>
              </p>
              <p className="text-[11px] text-cream/80 mt-0.5">
                {activeVouchersCount} voucher aktif di dompet
              </p>
            </div>

            <div className="rounded-2xl bg-white/10 border border-cream/20 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-jakarta font-semibold text-cream/90">
                  Progress Tier ({fmtNumber(member.xp)} XP)
                </span>
                <span className="font-bold text-cream tabular-nums">{tierProg.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-secondary to-cream transition-all"
                  style={{ width: `${tierProg.pct}%` }}
                />
              </div>
              <p className="text-[11px] text-cream/80">
                {tierProg.next
                  ? `Butuh ${fmtNumber(tierProg.needed)} XP lagi ke Tier ${tierProg.next}`
                  : "Anda berada di tier tertinggi (Platinum)."}
              </p>
            </div>
          </div>
        </div>

        {/* QR Member Quick Box */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center bg-white text-espresso rounded-2xl p-4 shadow-card border border-cream/40">
          <QRCodeSVG value={`ILMORA-MEMBER:${member.id}`} size={132} />
          <p className="font-jakarta font-bold text-xs text-espresso mt-2.5">{member.id}</p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setQrOpen(true)}
            className="mt-2.5 w-full"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Perbesar QR Member
          </Button>
        </div>
      </section>

      {/* Aksi Cepat MVP */}
      <section aria-label="Aksi Cepat Member" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="min-h-[84px] rounded-2xl bg-white border border-primary/15 p-4 text-left hover:border-primary/40 hover:shadow-card transition-all flex flex-col justify-between gap-2"
        >
          <QrCode className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <p className="font-jakarta font-bold text-sm text-espresso">Kartu QR Saya</p>
            <p className="text-[11px] text-mutedslate">Scan di kasir saat bayar</p>
          </div>
        </button>

        <Link
          to="/app/battle-pass"
          className="min-h-[84px] rounded-2xl bg-white border border-primary/15 p-4 text-left hover:border-primary/40 hover:shadow-card transition-all flex flex-col justify-between gap-2"
        >
          <Swords className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <p className="font-jakarta font-bold text-sm text-espresso">Battle Pass &amp; Misi</p>
            <p className="text-[11px] text-mutedslate">Level {passLevel} · {battlePass.name}</p>
          </div>
        </Link>

        <Link
          to="/app/roulette"
          className="min-h-[84px] rounded-2xl bg-white border border-primary/15 p-4 text-left hover:border-primary/40 hover:shadow-card transition-all flex flex-col justify-between gap-2"
        >
          <Disc3 className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <p className="font-jakarta font-bold text-sm text-espresso">Putar Roda (50 Poin)</p>
            <p className="text-[11px] text-mutedslate">Menangkan voucher &amp; poin</p>
          </div>
        </Link>

        <Link
          to="/app/rewards"
          className="min-h-[84px] rounded-2xl bg-white border border-primary/15 p-4 text-left hover:border-primary/40 hover:shadow-card transition-all flex flex-col justify-between gap-2"
        >
          <Gift className="w-5 h-5 text-primary" aria-hidden="true" />
          <div>
            <p className="font-jakarta font-bold text-sm text-espresso">Tukar Voucher</p>
            <p className="text-[11px] text-mutedslate">{activeVouchersCount} voucher aktif siap pakai</p>
          </div>
        </Link>
      </section>

      {/* Ringkasan Battle Pass + Promo Terbaru */}
      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge variant="primary" className="mb-1.5">{battlePass.name}</Badge>
                <CardTitle>Progres Season Battle Pass</CardTitle>
                <CardDescription>
                  Periode aktif: {fmtDate(battlePass.startDate)} s.d. {fmtDate(battlePass.endDate)}
                </CardDescription>
              </div>
              <Link
                to="/app/battle-pass"
                className="inline-flex items-center gap-1 text-xs font-jakarta font-bold text-primary hover:underline"
              >
                Buka Battle Pass
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-2xl bg-primary-soft/80 border border-primary/15 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="font-jakarta font-bold text-espresso">
                  Level {passLevel} / {battlePass.maxLevel}
                </span>
                <span className="font-jakarta font-bold text-primary-dark tabular-nums">
                  {fmtNumber(member.passXp || 0)} Pass XP
                </span>
              </div>
              <div className="h-3 rounded-full bg-primary/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-secondary to-primary transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((((member.passXp || 0) % battlePass.xpPerLevel) / battlePass.xpPerLevel) * 100))}%`
                  }}
                />
              </div>
              <p className="text-xs text-mutedslate">
                Selesaikan Misi Harian &amp; Mingguan untuk meraih Pass XP dan Bonus Poin.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Info &amp; Promo Terbaru</CardTitle>
              <Link
                to="/app/inbox"
                className="inline-flex items-center gap-1 text-xs font-jakarta font-bold text-primary hover:underline"
              >
                Semua ({promos.length})
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {latestPromo ? (
              <div className="rounded-2xl bg-canvas border border-primary/15 p-4 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="primary">
                    <Bell className="w-3 h-3" aria-hidden="true" />
                    {latestPromo.tag}
                  </Badge>
                  <Badge variant="cream">{latestPromo.code}</Badge>
                </div>
                <p className="font-jakarta font-bold text-sm text-espresso">{latestPromo.title}</p>
                <p className="text-xs text-mutedslate">{latestPromo.desc}</p>
                <p className="text-[11px] text-mutedslate">Berlaku s.d. {fmtDate(latestPromo.expiresAt)}</p>
              </div>
            ) : (
              <p className="text-xs text-mutedslate">Belum ada pengumuman aktif saat ini.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sorotan Menu Populer Kafe (Preview Rupiah, tanpa checkout online) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Sorotan Menu Favorit Ilmora Cafe</CardTitle>
              <CardDescription>
                Dapatkan Poin di kasir setiap pembelian menu favorit di bawah ini.
              </CardDescription>
            </div>
            <Link
              to="/app/rekomendasi"
              className="inline-flex items-center gap-1 text-xs font-jakarta font-bold text-primary hover:underline"
            >
              Lihat Semua Menu
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredMenus.map((menu) => (
              <div
                key={menu.id}
                className="rounded-2xl border border-primary/10 bg-canvas overflow-hidden flex flex-col"
              >
                <img
                  src={menu.img}
                  alt={menu.name}
                  width={320}
                  height={180}
                  className="w-full h-36 object-cover bg-cream/30"
                />
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="font-jakarta font-bold text-sm text-espresso">{menu.name}</p>
                    <p className="text-xs text-mutedslate mt-0.5 line-clamp-2">{menu.desc}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-primary/10">
                    <span className="font-jakarta font-extrabold text-sm text-primary tabular-nums">
                      {fmtIDR(menu.price)}
                    </span>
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

      {/* Dialog QR Member Besar */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent
          title="Kartu Digital Member Ilmora Cafe"
          description="Tunjukkan QR Code ini ke kasir saat memesan untuk menambah Poin dan XP."
          className="max-w-sm"
        >
          <div className="flex flex-col items-center text-center space-y-4 py-2">
            <div className="p-4 rounded-2xl bg-white border-2 border-primary/20 shadow-card">
              <QRCodeSVG value={`ILMORA-MEMBER:${member.id}`} size={200} />
            </div>
            <div>
              <p className="font-jakarta font-extrabold text-lg text-espresso">{member.name}</p>
              <p className="text-sm font-jakarta font-bold text-primary">{member.id}</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <Badge variant={tierBadgeVariant(member.tier)}>Tier {member.tier}</Badge>
                <Badge variant="cream">{fmtNumber(member.points)} Poin</Badge>
              </div>
            </div>
            <div className="w-full rounded-xl bg-primary-soft/70 p-3 text-xs text-primary-dark flex items-center justify-center gap-2">
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Kamu punya {activeVouchersCount} voucher aktif di halaman Reward.</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
