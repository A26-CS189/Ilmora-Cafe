import React, { useMemo } from "react";
import { Award, Calendar, CheckCircle2, Coins, Lock, Swords } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtDate, fmtNumber } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerBattlePassPage() {
  const {
    currentMember,
    battlePass,
    missions,
    achievements,
    claimMission,
    claimBattlePassTier
  } = useLoyalty();

  const member = currentMember;
  const passXp = member?.passXp || 0;
  const xpPerLevel = Math.max(1, Number(battlePass.xpPerLevel || 250));
  const currentLevel = Math.min(battlePass.maxLevel, Math.floor(passXp / xpPerLevel) + 1);
  const xpInCurrentLevel = passXp % xpPerLevel;
  const levelPct = Math.min(100, Math.round((xpInCurrentLevel / xpPerLevel) * 100));

  const remainingDays = useMemo(() => {
    if (!battlePass.endDate) return 0;
    const diff = new Date(battlePass.endDate).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / 86400000));
  }, [battlePass.endDate]);

  const dailyMissions = useMemo(
    () => missions.filter((m) => m.cadence === "daily" && m.isActive !== false),
    [missions]
  );
  const weeklyMissions = useMemo(
    () => missions.filter((m) => m.cadence === "weekly" && m.isActive !== false),
    [missions]
  );
  const specialMissions = useMemo(
    () => missions.filter((m) => m.cadence === "special" && m.isActive !== false),
    [missions]
  );

  if (!member) return null;

  const renderMissionList = (list, emptyLabel) => {
    if (list.length === 0) {
      return (
        <StateBox
          state="empty"
          title={emptyLabel}
          description="Admin dapat menambahkan misi baru melalui panel Konfigurasi Battle Pass."
        />
      );
    }
    return (
      <div className="grid md:grid-cols-2 gap-4">
        {list.map((ms) => {
          const prog = member.missionProgress?.[ms.id] || { current: 0, claimed: false };
          const pct = Math.min(100, Math.round((prog.current / Math.max(1, ms.targetValue)) * 100));
          const canClaim = !prog.claimed && prog.current >= ms.targetValue;

          return (
            <Card key={ms.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={ms.cadence === "daily" ? "primary" : "cream"}>
                    {ms.cadence === "daily" ? "Reset 00:00 WIB" : ms.cadence === "weekly" ? "Reset Senin" : "Event"}
                  </Badge>
                  {prog.claimed && (
                    <Badge variant="success">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      Sudah Diklaim
                    </Badge>
                  )}
                </div>
                <CardTitle className="mt-2 text-base">{ms.title}</CardTitle>
                <CardDescription>{ms.desc}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-mutedslate font-medium">Progres</span>
                    <span className="font-jakarta font-bold text-espresso tabular-nums">
                      {fmtNumber(Math.min(prog.current, ms.targetValue))} / {fmtNumber(ms.targetValue)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-primary-soft overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-secondary to-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 text-xs font-jakarta font-bold text-primary-dark tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-espresso" aria-hidden="true" />
                    <span>+{ms.rewardPoints} Poin</span>
                    <span className="text-mutedslate">·</span>
                    <span>+{ms.rewardXp} Pass XP</span>
                  </div>

                  {prog.claimed ? (
                    <Button variant="outline" size="sm" disabled>
                      Terklaim
                    </Button>
                  ) : (
                    <Button
                      variant={canClaim ? "primary" : "outline"}
                      size="sm"
                      disabled={!canClaim}
                      onClick={() => claimMission(ms.id)}
                    >
                      {canClaim ? "Klaim Hadiah" : "Dalam Progres"}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Card Season Battle Pass */}
      <section className="rounded-3xl bg-gradient-to-br from-primary-dark via-primary to-secondary-dark text-white p-5 sm:p-7 shadow-elevated space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="cream" className="text-xs">
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                Season Battle Pass
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-xs bg-white/15 rounded-full px-3 py-1 font-medium">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                {fmtDate(battlePass.startDate)} s.d. {fmtDate(battlePass.endDate)} · Sisa {remainingDays} Hari
              </span>
            </div>
            <h1 className="font-jakarta font-extrabold text-2xl sm:text-3xl tracking-tight">
              {battlePass.name}
            </h1>
            <p className="text-xs sm:text-sm text-white/90 max-w-2xl">
              {battlePass.description}
            </p>
          </div>

          <div className="rounded-2xl bg-espresso/90 border border-cream/30 px-5 py-3.5 text-center shrink-0">
            <p className="text-[11px] font-jakarta font-semibold uppercase tracking-wide text-cream/80">
              Level Pass Saat Ini
            </p>
            <p className="font-jakarta font-extrabold text-3xl text-white tabular-nums">
              {currentLevel} <span className="text-base text-cream/80">/ {battlePass.maxLevel}</span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white/15 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs sm:text-sm font-jakarta font-semibold">
            <span>Total Pass XP: {fmtNumber(passXp)} XP</span>
            <span className="tabular-nums">
              {xpInCurrentLevel} / {xpPerLevel} XP menuju Level {Math.min(battlePass.maxLevel, currentLevel + 1)}
            </span>
          </div>
          <div className="h-3 rounded-full bg-white/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-cream transition-all"
              style={{ width: `${levelPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Jalur Hadiah Battle Pass (Tier Track) */}
      <Card>
        <CardHeader>
          <CardTitle>Jalur Hadiah Battle Pass (Tier Rewards)</CardTitle>
          <CardDescription>
            Klaim Bonus Poin atau Voucher QR yang didaftarkan Admin setiap mencapai syarat Pass XP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {battlePass.tiers.length === 0 ? (
            <StateBox state="empty" title="Belum ada hadiah level terdaftar" description="Admin belum menambahkan milestone reward pada Season ini." />
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {battlePass.tiers.map((tier) => {
                const claimed = (member.claimedTierIds || []).includes(tier.id);
                const unlocked = passXp >= tier.requiredXp;
                return (
                  <div
                    key={tier.id}
                    className={`min-w-[210px] rounded-2xl border p-4 flex flex-col justify-between gap-3 shrink-0 ${
                      claimed
                        ? "bg-emerald-50/70 border-emerald-200"
                        : unlocked
                        ? "bg-primary-soft/80 border-primary shadow-card"
                        : "bg-canvas border-primary/15 opacity-85"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={claimed ? "success" : unlocked ? "primary" : "outline"}>
                          Level {tier.level}
                        </Badge>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-mutedslate" aria-hidden="true" />}
                      </div>
                      <p className="font-jakarta font-bold text-sm text-espresso pt-1">
                        {tier.rewardLabel}
                      </p>
                      <p className="text-[11px] text-mutedslate tabular-nums">
                        Syarat: {fmtNumber(tier.requiredXp)} Pass XP
                      </p>
                    </div>

                    {claimed ? (
                      <Button variant="outline" size="sm" disabled className="w-full">
                        Sudah Diklaim
                      </Button>
                    ) : unlocked ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => claimBattlePassTier(tier.id)}
                        className="w-full"
                      >
                        Klaim Reward
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" disabled className="w-full">
                        Terkunci
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Misi Harian & Mingguan dalam Pass */}
      <section className="space-y-3">
        <div>
          <h2 className="font-jakarta font-bold text-lg text-espresso">
            Misi Season Battle Pass
          </h2>
          <p className="text-xs text-mutedslate">
            Setiap misi memberi <strong>Poin</strong> (untuk putar Roulette atau tukar Voucher) sekaligus <strong>Pass XP</strong>.
          </p>
        </div>

        <Tabs defaultValue="daily">
          <TabsList>
            <TabsTrigger value="daily">Misi Harian ({dailyMissions.length})</TabsTrigger>
            <TabsTrigger value="weekly">Misi Mingguan ({weeklyMissions.length})</TabsTrigger>
            {specialMissions.length > 0 && (
              <TabsTrigger value="special">Event Khusus ({specialMissions.length})</TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="daily">
            {renderMissionList(dailyMissions, "Belum ada misi harian aktif")}
          </TabsContent>
          <TabsContent value="weekly">
            {renderMissionList(weeklyMissions, "Belum ada misi mingguan aktif")}
          </TabsContent>
          {specialMissions.length > 0 && (
            <TabsContent value="special">
              {renderMissionList(specialMissions, "Belum ada misi event")}
            </TabsContent>
          )}
        </Tabs>
      </section>

      {/* Pencapaian & Lencana (Achievements) */}
      <Card>
        <CardHeader>
          <CardTitle>Pencapaian &amp; Lencana (Achievements)</CardTitle>
          <CardDescription>Lencana milestone jangka panjang yang terbuka otomatis.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {achievements.map((ach) => {
              const unlocked = (member.unlockedAchievements || []).includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    unlocked ? "bg-white border-primary/25 shadow-card" : "bg-canvas border-primary/10 opacity-70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center ${
                        unlocked ? "bg-cream text-espresso" : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      <Award className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <Badge variant={unlocked ? "success" : "outline"}>
                      {unlocked ? "Terbuka" : "Terkunci"}
                    </Badge>
                  </div>
                  <p className="font-jakarta font-bold text-sm text-espresso">{ach.title}</p>
                  <p className="text-xs text-mutedslate">{ach.desc}</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
