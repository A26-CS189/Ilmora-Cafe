import React, { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { fmtIDR, fmtNumber, isVoucherExpired, TIER_ORDER } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

const TIER_COLORS = {
  Bronze: "#8A5A33",
  Silver: "#64748B",
  Gold: "#D97706",
  Platinum: "#286B80"
};

export function AdminAnalyticsPage() {
  const { members, transactions, vouchers, battlePass, missions } = useLoyalty();

  const metrics = useMemo(() => {
    const totalSales = transactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalPointsInCirculation = members.reduce((sum, m) => sum + Number(m.points || 0), 0);
    const usedVouchers = vouchers.filter((v) => v.used).length;
    const expiredVouchers = vouchers.filter((v) => isVoucherExpired(v)).length;
    const activeVouchers = vouchers.length - usedVouchers - expiredVouchers;
    const redemptionRate = vouchers.length > 0 ? Math.round((usedVouchers / vouchers.length) * 100) : 0;

    return {
      totalSales,
      totalPointsInCirculation,
      usedVouchers,
      expiredVouchers,
      activeVouchers,
      redemptionRate
    };
  }, [members, transactions, vouchers]);

  const tierChartData = useMemo(() => {
    return TIER_ORDER.map((tier) => ({
      tier,
      jumlah: members.filter((m) => m.tier === tier).length
    }));
  }, [members]);

  const topMembers = useMemo(
    () => [...members].sort((a, b) => b.xp - a.xp).slice(0, 5),
    [members]
  );

  return (
    <div className="space-y-6">
      {/* Banner Kejujuran Sumber Data */}
      <div className="rounded-2xl border border-primary/15 bg-primary-soft/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-espresso font-medium">
          Seluruh angka di bawah dihitung langsung dari data transaksi, member, dan voucher aktif pada sesi simulasi saat ini.
        </span>
        <Badge variant="primary">Data Simulasi Lokal</Badge>
      </div>

      {/* KPI Row */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Member Terdaftar</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{fmtNumber(members.length)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-mutedslate">
            Saldo beredar: {fmtNumber(metrics.totalPointsInCirculation)} Poin
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Simulasi Transaksi</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{fmtNumber(transactions.length)} Struk</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-mutedslate tabular-nums">
            Nilai tercatat: {fmtIDR(metrics.totalSales)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Tingkat Penukaran Voucher</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{metrics.redemptionRate}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-mutedslate tabular-nums">
            {metrics.usedVouchers} terpakai dari {vouchers.length} voucher terbit
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Misi &amp; Season Pass Aktif</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{missions.length} Misi</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-mutedslate truncate">
            {battlePass.name} ({battlePass.tiers.length} level reward)
          </CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Grafik Distribusi Tier */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Berapa jumlah member pada tiap tingkat loyalitas saat ini?</CardTitle>
            <CardDescription>Distribusi member berdasarkan total XP yang terkumpul.</CardDescription>
          </CardHeader>
          <CardContent>
            {members.length === 0 ? (
              <StateBox state="empty" title="Belum ada data member" description="Tambahkan member atau jalankan simulasi transaksi." />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tierChartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="tier" tick={{ fontSize: 12, fill: "#2C1810" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#40484C" }} />
                    <Tooltip
                      formatter={(val) => [`${val} Member`, "Jumlah"]}
                      contentStyle={{ borderRadius: "12px", borderColor: "#CBD5E1", fontSize: "12px" }}
                    />
                    <Bar dataKey="jumlah" radius={[10, 10, 0, 0]} maxBarSize={64}>
                      {tierChartData.map((entry) => (
                        <Cell key={entry.tier} fill={TIER_COLORS[entry.tier] || "#286B80"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Ringkasan Top Member & Status Voucher */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Peringkat XP Tertinggi (Snapshot)</CardTitle>
              <CardDescription>5 member dengan akumulasi XP tertinggi.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {topMembers.map((m, idx) => (
                <div key={m.id} className="rounded-xl bg-canvas border border-primary/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-primary text-white font-jakarta font-bold text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-jakarta font-bold text-sm text-espresso truncate">{m.name}</p>
                      <p className="text-[11px] text-mutedslate">{m.id} · {m.tier}</p>
                    </div>
                  </div>
                  <span className="font-jakarta font-bold text-xs text-primary-dark tabular-nums shrink-0">
                    {fmtNumber(m.xp)} XP
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status Dompet Voucher Keseluruhan</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <p className="font-jakarta font-extrabold text-lg text-emerald-800 tabular-nums">{metrics.activeVouchers}</p>
                <p className="text-[11px] text-emerald-900 font-medium">Aktif</p>
              </div>
              <div className="rounded-xl bg-canvas border border-primary/15 p-3">
                <p className="font-jakarta font-extrabold text-lg text-espresso tabular-nums">{metrics.usedVouchers}</p>
                <p className="text-[11px] text-mutedslate font-medium">Terpakai</p>
              </div>
              <div className="rounded-xl bg-danger-soft/60 border border-danger/25 p-3">
                <p className="font-jakarta font-extrabold text-lg text-danger-foreground tabular-nums">{metrics.expiredVouchers}</p>
                <p className="text-[11px] text-danger-foreground font-medium">Kedaluwarsa</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
