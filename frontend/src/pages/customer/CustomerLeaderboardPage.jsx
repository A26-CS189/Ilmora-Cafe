import React, { useMemo, useState } from "react";
import { Crown, Trophy } from "lucide-react";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtNumber, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

function maskPublicName(name, isSelf) {
  if (isSelf) return name;
  return String(name)
    .split(" ")
    .map((w) => (w.length <= 2 ? w[0] + "*" : w[0] + "*".repeat(w.length - 2) + w[w.length - 1]))
    .join(" ");
}

export function CustomerLeaderboardPage() {
  const { members, currentMember } = useLoyalty();
  const [period, setPeriod] = useState("monthly");

  const ranked = useMemo(() => {
    const scoreFn = (m) => (period === "daily" ? m.dailyXp || 0 : m.monthlyXp || m.xp || 0);
    return [...members]
      .sort((a, b) => scoreFn(b) - scoreFn(a))
      .map((m, idx) => ({ ...m, rank: idx + 1, periodScore: scoreFn(m) }));
  }, [members, period]);

  const myRank = ranked.find((r) => r.id === currentMember?.id);
  const topThree = ranked.slice(0, 3);
  const challengers = ranked.slice(3);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
            Papan Peringkat Member
          </h1>
          <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
            Peringkat diperbarui otomatis dari transaksi kasir dan penyelesaian misi.
          </p>
        </div>

        <Tabs value={period} onValueChange={setPeriod}>
          <TabsList>
            <TabsTrigger value="daily">Harian</TabsTrigger>
            <TabsTrigger value="monthly">Bulanan</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {myRank && (
        <div className="rounded-2xl bg-espresso text-white p-4 flex flex-wrap items-center justify-between gap-3 shadow-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-cream text-espresso font-jakarta font-extrabold text-sm flex items-center justify-center shrink-0">
              #{myRank.rank}
            </div>
            <div>
              <p className="font-jakarta font-bold text-sm">Posisi Anda ({myRank.name})</p>
              <p className="text-xs text-cream/85">
                {period === "daily" ? "XP Harian" : "XP Bulanan"}: {fmtNumber(myRank.periodScore)} XP · {myRank.visits} kunjungan
              </p>
            </div>
          </div>
          <Badge variant="cream">Tier {myRank.tier}</Badge>
        </div>
      )}

      {ranked.length === 0 ? (
        <StateBox state="empty" title="Belum ada data peringkat" description="Transaksi member akan muncul di leaderboard." />
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid md:grid-cols-3 gap-4">
            {topThree.map((m) => {
              const isSelf = m.id === currentMember?.id;
              const isFirst = m.rank === 1;
              return (
                <Card
                  key={m.id}
                  className={isFirst ? "border-primary bg-primary-soft/50 shadow-soft" : ""}
                >
                  <CardContent className="p-5 flex flex-col items-center text-center gap-2">
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center font-jakarta font-extrabold text-base ${
                        isFirst ? "bg-primary text-white" : "bg-cream text-espresso"
                      }`}
                    >
                      {isFirst ? <Crown className="w-6 h-6" aria-hidden="true" /> : `#${m.rank}`}
                    </div>
                    <Badge variant={tierBadgeVariant(m.tier)}>{m.tier}</Badge>
                    <p className="font-jakarta font-bold text-base text-espresso">
                      {maskPublicName(m.name, isSelf)} {isSelf ? "(Anda)" : ""}
                    </p>
                    <p className="font-jakarta font-extrabold text-xl text-primary tabular-nums">
                      {fmtNumber(m.periodScore)} XP
                    </p>
                    <p className="text-xs text-mutedslate">{m.visits} kunjungan · {m.id}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Ranks 4+ */}
          {challengers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Trophy className="w-4 h-4 text-primary" aria-hidden="true" />
                  Klasemen Peringkat Berikutnya
                </CardTitle>
                <CardDescription>Nama member lain disamarkan sebagian untuk menjaga privasi.</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-primary/10">
                {challengers.map((m) => {
                  const isSelf = m.id === currentMember?.id;
                  return (
                    <div
                      key={m.id}
                      className={`py-3 px-2 flex items-center justify-between gap-3 rounded-xl ${
                        isSelf ? "bg-primary-soft/60" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 font-jakarta font-extrabold text-sm text-mutedslate tabular-nums">
                          #{m.rank}
                        </span>
                        <div className="min-w-0">
                          <p className="font-jakarta font-bold text-sm text-espresso truncate">
                            {maskPublicName(m.name, isSelf)} {isSelf ? "(Anda)" : ""}
                          </p>
                          <p className="text-xs text-mutedslate">{m.tier} · {m.visits} kunjungan</p>
                        </div>
                      </div>
                      <span className="font-jakarta font-bold text-sm text-primary-dark tabular-nums shrink-0">
                        {fmtNumber(m.periodScore)} XP
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
