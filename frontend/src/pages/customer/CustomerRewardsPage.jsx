import React, { useMemo, useState } from "react";
import { Coins, Gift, QrCode, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtDate, fmtNumber, isVoucherExpired } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerRewardsPage() {
  const { currentMember, rewards, vouchers, redeemCatalogReward } = useLoyalty();
  const [qrVoucher, setQrVoucher] = useState(null);

  const myVouchers = useMemo(
    () => vouchers.filter((v) => v.memberId === currentMember?.id),
    [vouchers, currentMember]
  );

  if (!currentMember) return null;

  const handleRedeem = async (rewardId) => {
    const res = await redeemCatalogReward(rewardId);
    if (res.ok && res.voucher) {
      setQrVoucher(res.voucher);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
            Katalog Reward &amp; Dompet Voucher
          </h1>
          <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
            Tukarkan Poin dengan voucher diskon atau menu gratis, lalu tunjukkan QR ke kasir.
          </p>
        </div>
        <div className="rounded-full bg-cream border border-cream-dark/25 px-4 py-2 inline-flex items-center gap-2 self-start">
          <Coins className="w-4 h-4 text-espresso" aria-hidden="true" />
          <span className="font-jakarta font-extrabold text-sm text-espresso tabular-nums">
            Saldo: {fmtNumber(currentMember.points)} Poin
          </span>
        </div>
      </div>

      <Tabs defaultValue="catalog">
        <TabsList>
          <TabsTrigger value="catalog">Katalog Penukaran ({rewards.length})</TabsTrigger>
          <TabsTrigger value="wallet">Dompet Voucher Saya ({myVouchers.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: KATALOG REWARD */}
        <TabsContent value="catalog">
          {rewards.length === 0 ? (
            <StateBox state="empty" title="Katalog reward belum tersedia" description="Admin belum menambahkan item penukaran poin." />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {rewards.map((r) => {
                const canAfford = currentMember.points >= r.cost;
                return (
                  <Card key={r.id} className="flex flex-col justify-between overflow-hidden">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="primary">
                          <Gift className="w-3 h-3" aria-hidden="true" />
                          Voucher QR
                        </Badge>
                        <span className="text-[11px] text-mutedslate">Berlaku {r.validDays} hari</span>
                      </div>
                      <CardTitle className="mt-2">{r.name}</CardTitle>
                      <CardDescription>Tunjukkan QR voucher di kasir Ilmora Cafe saat pemesanan.</CardDescription>
                    </CardHeader>
                    <CardContent className="bg-primary-soft/60 border-t border-dashed border-primary/25 pt-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-mutedslate">Biaya Penukaran</p>
                        <p className="font-jakarta font-extrabold text-base text-espresso tabular-nums">
                          {fmtNumber(r.cost)} Poin
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={!canAfford}
                        onClick={() => handleRedeem(r.id)}
                      >
                        {canAfford ? "Tukar Poin" : "Poin Kurang"}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: DOMPET VOUCHER */}
        <TabsContent value="wallet">
          {myVouchers.length === 0 ? (
            <StateBox
              state="empty"
              title="Dompet voucher masih kosong"
              description="Tukarkan Poin di Katalog, klaim milestone Battle Pass, atau putar Roulette untuk mendapat voucher."
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {myVouchers.map((v) => {
                const expired = isVoucherExpired(v);
                return (
                  <Card key={v.id} className={v.used || expired ? "opacity-75" : "border-primary/25"}>
                    <CardContent className="p-5 flex items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={v.used ? "outline" : expired ? "danger" : "success"}>
                            {v.used ? "Terpakai" : expired ? "Kedaluwarsa" : "Aktif"}
                          </Badge>
                          <span className="text-[11px] font-jakarta font-semibold text-mutedslate uppercase">
                            {v.sourceType}
                          </span>
                        </div>
                        <p className="font-jakarta font-bold text-base text-espresso">{v.label}</p>
                        <p className="font-jakarta font-bold text-xs text-primary-dark">{v.code}</p>
                        <p className="text-[11px] text-mutedslate">
                          {v.used ? `Dipakai ${fmtDate(v.usedAt)}` : `Berlaku s.d. ${fmtDate(v.expiresAt)}`}
                        </p>
                      </div>
                      <Button
                        variant={v.used || expired ? "outline" : "primary"}
                        size="sm"
                        disabled={v.used || expired}
                        onClick={() => setQrVoucher(v)}
                        className="shrink-0"
                      >
                        <QrCode className="w-4 h-4" aria-hidden="true" />
                        Lihat QR
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Dialog QR Voucher */}
      <Dialog open={Boolean(qrVoucher)} onOpenChange={(open) => !open && setQrVoucher(null)}>
        <DialogContent
          title="QR Voucher Siap Pakai"
          description="Minta kasir memindai QR ini atau ketik kode voucher di terminal kasir."
          className="max-w-sm"
        >
          {qrVoucher && (
            <div className="flex flex-col items-center text-center space-y-4 py-2">
              <div className="p-4 rounded-2xl bg-white border-2 border-primary/20 shadow-card">
                <QRCodeSVG value={`ILMORA-VOUCHER:${qrVoucher.code}`} size={196} />
              </div>
              <div>
                <p className="font-jakarta font-extrabold text-base text-espresso">{qrVoucher.label}</p>
                <p className="font-jakarta font-bold text-sm text-primary mt-0.5">{qrVoucher.code}</p>
                <p className="text-xs text-mutedslate mt-1">
                  Berlaku hingga {fmtDate(qrVoucher.expiresAt)}
                </p>
              </div>
              <div className="w-full rounded-xl bg-primary-soft/70 p-3 text-xs text-primary-dark flex items-center justify-center gap-2">
                <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Voucher sekali pakai.</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
