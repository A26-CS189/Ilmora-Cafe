import React, { useMemo, useState } from "react";
import { Calendar, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, SelectNative, Textarea } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtIDR, fmtNumber, TIER_THRESHOLDS } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function AdminGamificationPage() {
  const {
    battlePass,
    missions,
    rewards,
    roulettePrizes,
    conversionRatio,
    updateBattlePass,
    savePassTier,
    deletePassTier,
    saveMission,
    deleteMission,
    saveReward,
    deleteReward,
    saveRoulettePrize,
    deleteRoulettePrize,
    updateConversionRatio
  } = useLoyalty();

  // Season Battle Pass state
  const [passForm, setPassForm] = useState({
    name: battlePass.name,
    description: battlePass.description,
    startDate: battlePass.startDate,
    endDate: battlePass.endDate,
    maxLevel: battlePass.maxLevel,
    xpPerLevel: battlePass.xpPerLevel,
    isActive: battlePass.isActive
  });
  const [passError, setPassError] = useState("");
  const [tierForm, setTierForm] = useState({
    level: "",
    requiredXp: "",
    rewardType: "points",
    rewardLabel: "",
    rewardValue: "50"
  });

  // Mission state
  const [missionFilter, setMissionFilter] = useState("all");
  const [missionForm, setMissionForm] = useState({
    cadence: "daily",
    title: "",
    desc: "",
    ruleType: "tx_count",
    targetValue: "1",
    rewardPoints: "30",
    rewardXp: "60",
    linkToPass: true
  });
  const [missionError, setMissionError] = useState("");

  // Reward catalog state
  const [rewardForm, setRewardForm] = useState({ name: "", cost: "", validDays: "14" });
  const [rewardError, setRewardError] = useState("");

  // Roulette state
  const [wheelForm, setWheelForm] = useState({
    label: "",
    type: "points",
    value: "50",
    weight: "15",
    colorHex: "#286B80"
  });
  const [wheelError, setWheelError] = useState("");

  // Conversion ratio state
  const [ratioForm, setRatioForm] = useState({
    idrPerUnit: String(conversionRatio.idrPerUnit),
    pointsPerUnit: String(conversionRatio.pointsPerUnit),
    xpPerUnit: String(conversionRatio.xpPerUnit)
  });

  const seasonDurationDays = useMemo(() => {
    if (!passForm.startDate || !passForm.endDate) return 0;
    const diff = new Date(passForm.endDate).getTime() - new Date(passForm.startDate).getTime();
    return Math.max(0, Math.round(diff / 86400000));
  }, [passForm.startDate, passForm.endDate]);

  const filteredMissions = useMemo(() => {
    if (missionFilter === "all") return missions;
    return missions.filter((m) => m.cadence === missionFilter);
  }, [missions, missionFilter]);

  const totalWheelWeight = useMemo(
    () => roulettePrizes.reduce((sum, p) => sum + Number(p.weight || 0), 0),
    [roulettePrizes]
  );

  const handleSavePass = async (e) => {
    e.preventDefault();
    setPassError("");
    const res = await updateBattlePass({
      ...passForm,
      maxLevel: Number(passForm.maxLevel),
      xpPerLevel: Number(passForm.xpPerLevel)
    });
    if (!res.ok) setPassError(res.error);
  };

  const handleAddTier = async (e) => {
    e.preventDefault();
    setPassError("");
    const lvl = Number(tierForm.level);
    const reqXp = tierForm.requiredXp ? Number(tierForm.requiredXp) : lvl * Number(passForm.xpPerLevel || 250);
    const res = await savePassTier({
      level: lvl,
      requiredXp: reqXp,
      rewardType: tierForm.rewardType,
      rewardLabel: tierForm.rewardLabel,
      rewardValue: Number(tierForm.rewardValue) || 0
    });
    if (!res.ok) {
      setPassError(res.error);
      return;
    }
    setTierForm({ level: "", requiredXp: "", rewardType: "points", rewardLabel: "", rewardValue: "50" });
  };

  const handleAddMission = async (e) => {
    e.preventDefault();
    setMissionError("");
    const res = await saveMission({
      passId: missionForm.linkToPass ? battlePass.id : null,
      cadence: missionForm.cadence,
      title: missionForm.title,
      desc: missionForm.desc || "Selesaikan misi untuk mendapat Poin dan Pass XP.",
      ruleType: missionForm.ruleType,
      targetValue: Number(missionForm.targetValue),
      rewardPoints: Number(missionForm.rewardPoints),
      rewardXp: Number(missionForm.rewardXp),
      isActive: true
    });
    if (!res.ok) {
      setMissionError(res.error);
      return;
    }
    setMissionForm({
      cadence: "daily",
      title: "",
      desc: "",
      ruleType: "tx_count",
      targetValue: "1",
      rewardPoints: "30",
      rewardXp: "60",
      linkToPass: true
    });
  };

  const handleAddReward = async (e) => {
    e.preventDefault();
    setRewardError("");
    const res = await saveReward({
      name: rewardForm.name,
      cost: Number(rewardForm.cost),
      validDays: Number(rewardForm.validDays) || 14,
      isActive: true
    });
    if (!res.ok) {
      setRewardError(res.error);
      return;
    }
    setRewardForm({ name: "", cost: "", validDays: "14" });
  };

  const handleAddWheel = async (e) => {
    e.preventDefault();
    setWheelError("");
    const res = await saveRoulettePrize({
      label: wheelForm.label,
      type: wheelForm.type,
      value: Number(wheelForm.value) || 0,
      weight: Number(wheelForm.weight) || 10,
      colorHex: wheelForm.colorHex
    });
    if (!res.ok) {
      setWheelError(res.error);
      return;
    }
    setWheelForm({ label: "", type: "points", value: "50", weight: "15", colorHex: "#286B80" });
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="battlepass">
        <TabsList>
          <TabsTrigger value="battlepass">Season Battle Pass</TabsTrigger>
          <TabsTrigger value="missions">Misi Harian &amp; Mingguan</TabsTrigger>
          <TabsTrigger value="rewards">Katalog Reward &amp; Voucher</TabsTrigger>
          <TabsTrigger value="roulette">Hadiah Roulette</TabsTrigger>
          <TabsTrigger value="tiers">Rasio &amp; Tingkat Loyalitas</TabsTrigger>
        </TabsList>

        {/* TAB 1: SEASON BATTLE PASS */}
        <TabsContent value="battlepass" className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Pengaturan Season Battle Pass</CardTitle>
                  <Badge variant={passForm.isActive ? "success" : "outline"}>
                    {passForm.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
                <CardDescription>
                  Durasi default 2 sampai 3 bulan dan dapat disesuaikan fleksibel oleh Admin.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePass} className="space-y-3">
                  {passError && (
                    <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground flex items-start gap-2">
                      <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{passError}</span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="bp-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Nama Season
                    </label>
                    <Input
                      id="bp-name"
                      value={passForm.name}
                      onChange={(e) => setPassForm({ ...passForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="bp-desc" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Deskripsi Singkat
                    </label>
                    <Textarea
                      id="bp-desc"
                      rows={2}
                      value={passForm.description}
                      onChange={(e) => setPassForm({ ...passForm, description: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bp-start" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Tanggal Mulai
                      </label>
                      <Input
                        id="bp-start"
                        type="date"
                        value={passForm.startDate}
                        onChange={(e) => setPassForm({ ...passForm, startDate: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="bp-end" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Deadline / Berakhir
                      </label>
                      <Input
                        id="bp-end"
                        type="date"
                        value={passForm.endDate}
                        onChange={(e) => setPassForm({ ...passForm, endDate: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-primary-soft/70 border border-primary/15 px-3 py-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-primary-dark font-medium">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      Durasi Season Terkonfigurasi
                    </span>
                    <span className="font-jakarta font-bold text-espresso tabular-nums">
                      {seasonDurationDays} Hari
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bp-maxlvl" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Total Level Pass
                      </label>
                      <Input
                        id="bp-maxlvl"
                        type="number"
                        value={passForm.maxLevel}
                        onChange={(e) => setPassForm({ ...passForm, maxLevel: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="bp-xplvl" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        XP per Level
                      </label>
                      <Input
                        id="bp-xplvl"
                        type="number"
                        value={passForm.xpPerLevel}
                        onChange={(e) => setPassForm({ ...passForm, xpPerLevel: e.target.value })}
                      />
                    </div>
                  </div>

                  <Button type="submit" className="w-full">
                    Simpan Pengaturan Season
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Daftar Reward Level Battle Pass</CardTitle>
                <CardDescription>
                  Daftarkan hadiah milestone (Bonus Poin atau Voucher) yang bisa diklaim member saat naik level Pass.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  {battlePass.tiers.map((tier) => (
                    <div
                      key={tier.id}
                      className="rounded-xl border border-primary/15 bg-canvas px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-espresso text-cream font-jakarta font-bold text-xs flex items-center justify-center shrink-0">
                          Lv {tier.level}
                        </span>
                        <div>
                          <p className="font-jakarta font-bold text-sm text-espresso">{tier.rewardLabel}</p>
                          <p className="text-[11px] text-mutedslate tabular-nums">
                            Syarat: {fmtNumber(tier.requiredXp)} Pass XP · Tipe:{" "}
                            {tier.rewardType === "points" ? "Bonus Poin" : "Voucher QR"}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Hapus hadiah level ${tier.level}`}
                        onClick={() => deletePassTier(tier.id)}
                        className="text-danger hover:bg-danger-soft/50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddTier} className="pt-4 border-t border-primary/10 space-y-3">
                  <p className="text-xs font-jakarta font-bold text-espresso">Tambah Reward Level Baru</p>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="tier-lvl" className="block text-[11px] font-jakarta font-semibold text-mutedslate mb-1">
                        Level Target
                      </label>
                      <Input
                        id="tier-lvl"
                        type="number"
                        value={tierForm.level}
                        onChange={(e) => setTierForm({ ...tierForm, level: e.target.value })}
                        placeholder="Misal: 4"
                      />
                    </div>
                    <div>
                      <label htmlFor="tier-type" className="block text-[11px] font-jakarta font-semibold text-mutedslate mb-1">
                        Tipe Hadiah
                      </label>
                      <SelectNative
                        id="tier-type"
                        value={tierForm.rewardType}
                        onChange={(e) => setTierForm({ ...tierForm, rewardType: e.target.value })}
                      >
                        <option value="points">Bonus Poin</option>
                        <option value="voucher">Voucher Diskon / Menu</option>
                      </SelectNative>
                    </div>
                    <div>
                      <label htmlFor="tier-xp" className="block text-[11px] font-jakarta font-semibold text-mutedslate mb-1">
                        Target XP (Opsional)
                      </label>
                      <Input
                        id="tier-xp"
                        type="number"
                        value={tierForm.requiredXp}
                        onChange={(e) => setTierForm({ ...tierForm, requiredXp: e.target.value })}
                        placeholder="Otomatis dr Level"
                      />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label htmlFor="tier-label" className="block text-[11px] font-jakarta font-semibold text-mutedslate mb-1">
                        Label Hadiah untuk Member
                      </label>
                      <Input
                        id="tier-label"
                        value={tierForm.rewardLabel}
                        onChange={(e) => setTierForm({ ...tierForm, rewardLabel: e.target.value })}
                        placeholder="Contoh: +150 Poin atau Free V60"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button type="submit" className="w-full">
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Tambah Level
                      </Button>
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: MISI HARIAN & MINGGUAN */}
        <TabsContent value="missions">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Daftar Misi Battle Pass</CardTitle>
                    <CardDescription>
                      Misi memberikan dual reward (Poin untuk Roulette/Catalog + XP untuk naik level Battle Pass).
                    </CardDescription>
                  </div>
                  <div className="flex gap-1.5">
                    {[
                      { id: "all", label: "Semua" },
                      { id: "daily", label: "Harian" },
                      { id: "weekly", label: "Mingguan" }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMissionFilter(f.id)}
                        className={`min-h-[36px] px-3 rounded-full text-xs font-jakarta font-semibold ${
                          missionFilter === f.id
                            ? "bg-primary text-white"
                            : "bg-primary-soft text-primary-dark"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {filteredMissions.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-primary/15 bg-canvas p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant={m.cadence === "daily" ? "primary" : "cream"}>
                          {m.cadence === "daily" ? "Harian" : m.cadence === "weekly" ? "Mingguan" : "Event"}
                        </Badge>
                        {m.passId ? (
                          <Badge variant="outline">Terikat Pass</Badge>
                        ) : (
                          <Badge variant="outline">Standalone Event</Badge>
                        )}
                      </div>
                      <p className="font-jakarta font-bold text-sm text-espresso">{m.title}</p>
                      <p className="text-xs text-mutedslate">{m.desc}</p>
                      <p className="text-xs font-semibold text-primary-dark tabular-nums">
                        Hadiah: +{m.rewardPoints} Poin · +{m.rewardXp} Pass XP
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus misi ${m.title}`}
                      onClick={() => deleteMission(m.id)}
                      className="text-danger hover:bg-danger-soft/50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Buat Misi Baru</CardTitle>
                <CardDescription>Tambahkan misi harian atau mingguan ke Season Battle Pass aktif.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddMission} className="space-y-3">
                  {missionError && (
                    <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground">
                      {missionError}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="m-cadence" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Periode Reset
                      </label>
                      <SelectNative
                        id="m-cadence"
                        value={missionForm.cadence}
                        onChange={(e) => setMissionForm({ ...missionForm, cadence: e.target.value })}
                      >
                        <option value="daily">Harian (00:00 WIB)</option>
                        <option value="weekly">Mingguan (Senin)</option>
                        <option value="special">Event Khusus</option>
                      </SelectNative>
                    </div>
                    <div>
                      <label htmlFor="m-rule" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Aturan Pemicu
                      </label>
                      <SelectNative
                        id="m-rule"
                        value={missionForm.ruleType}
                        onChange={(e) => setMissionForm({ ...missionForm, ruleType: e.target.value })}
                      >
                        <option value="tx_count">Jumlah Kunjungan</option>
                        <option value="min_spend">Minimal Belanja (Rp)</option>
                        <option value="category_combo">Kombinasi Menu</option>
                      </SelectNative>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="m-title" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Judul Misi
                    </label>
                    <Input
                      id="m-title"
                      value={missionForm.title}
                      onChange={(e) => setMissionForm({ ...missionForm, title: e.target.value })}
                      placeholder="Contoh: Pesan 2 Non-Coffee Minggu Ini"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-desc" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Deskripsi Misi
                    </label>
                    <Input
                      id="m-desc"
                      value={missionForm.desc}
                      onChange={(e) => setMissionForm({ ...missionForm, desc: e.target.value })}
                      placeholder="Instruksi singkat untuk member"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="m-target" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Target
                      </label>
                      <Input
                        id="m-target"
                        type="number"
                        value={missionForm.targetValue}
                        onChange={(e) => setMissionForm({ ...missionForm, targetValue: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="m-pts" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        +Poin
                      </label>
                      <Input
                        id="m-pts"
                        type="number"
                        value={missionForm.rewardPoints}
                        onChange={(e) => setMissionForm({ ...missionForm, rewardPoints: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="m-xp" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        +Pass XP
                      </label>
                      <Input
                        id="m-xp"
                        type="number"
                        value={missionForm.rewardXp}
                        onChange={(e) => setMissionForm({ ...missionForm, rewardXp: e.target.value })}
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Tambah Misi
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: KATALOG REWARD */}
        <TabsContent value="rewards">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Katalog Penukaran Poin</CardTitle>
                <CardDescription>Daftar voucher diskon dan menu gratis yang dapat ditukar langsung oleh member.</CardDescription>
              </CardHeader>
              <CardContent className="grid sm:grid-cols-2 gap-3">
                {rewards.map((r) => (
                  <div key={r.id} className="rounded-xl border border-primary/15 bg-canvas p-3.5 flex items-start justify-between gap-2">
                    <div>
                      <p className="font-jakarta font-bold text-sm text-espresso">{r.name}</p>
                      <p className="text-xs font-bold text-primary tabular-nums mt-1">
                        Biaya: {fmtNumber(r.cost)} Poin
                      </p>
                      <p className="text-[11px] text-mutedslate">Masa berlaku: {r.validDays} hari setelah tukar</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus reward ${r.name}`}
                      onClick={() => deleteReward(r.id)}
                      className="text-danger hover:bg-danger-soft/50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Tambah Reward Katalog</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddReward} className="space-y-3">
                  {rewardError && (
                    <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground">
                      {rewardError}
                    </div>
                  )}
                  <div>
                    <label htmlFor="rw-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Nama Voucher / Hadiah
                    </label>
                    <Input
                      id="rw-name"
                      value={rewardForm.name}
                      onChange={(e) => setRewardForm({ ...rewardForm, name: e.target.value })}
                      placeholder="Contoh: Free Lychee Tea"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rw-cost" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Biaya (Poin)
                      </label>
                      <Input
                        id="rw-cost"
                        type="number"
                        value={rewardForm.cost}
                        onChange={(e) => setRewardForm({ ...rewardForm, cost: e.target.value })}
                        placeholder="250"
                      />
                    </div>
                    <div>
                      <label htmlFor="rw-days" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Berlaku (Hari)
                      </label>
                      <Input
                        id="rw-days"
                        type="number"
                        value={rewardForm.validDays}
                        onChange={(e) => setRewardForm({ ...rewardForm, validDays: e.target.value })}
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Simpan Reward
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 4: HADIAH ROULETTE */}
        <TabsContent value="roulette">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Segmen Roda Roulette (50 Poin / Putar)</CardTitle>
                    <CardDescription>Penentuan hadiah dihitung di server berdasarkan bobot probabilitas di bawah.</CardDescription>
                  </div>
                  <Badge variant="primary">Total Bobot: {totalWheelWeight}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {roulettePrizes.map((p) => {
                  const pct = totalWheelWeight > 0 ? Math.round((p.weight / totalWheelWeight) * 100) : 0;
                  return (
                    <div key={p.id} className="rounded-xl border border-primary/15 bg-canvas p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-5 h-5 rounded-full border border-espresso/20 shrink-0"
                          style={{ backgroundColor: p.colorHex }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-jakarta font-bold text-sm text-espresso">{p.label}</p>
                          <p className="text-xs text-mutedslate tabular-nums">
                            Bobot: {p.weight} ({pct}%) · Tipe: {p.type}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Hapus hadiah ${p.label}`}
                        onClick={() => deleteRoulettePrize(p.id)}
                        className="text-danger hover:bg-danger-soft/50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Tambah Segmen Roulette</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddWheel} className="space-y-3">
                  {wheelError && (
                    <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground">
                      {wheelError}
                    </div>
                  )}
                  <div>
                    <label htmlFor="wh-label" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Label Hadiah
                    </label>
                    <Input
                      id="wh-label"
                      value={wheelForm.label}
                      onChange={(e) => setWheelForm({ ...wheelForm, label: e.target.value })}
                      placeholder="Contoh: Voucher 25%"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="wh-type" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Tipe Hadiah
                      </label>
                      <SelectNative
                        id="wh-type"
                        value={wheelForm.type}
                        onChange={(e) => setWheelForm({ ...wheelForm, type: e.target.value })}
                      >
                        <option value="points">Bonus Poin</option>
                        <option value="voucher">Voucher QR</option>
                        <option value="none">Zonk / Coba Lagi</option>
                      </SelectNative>
                    </div>
                    <div>
                      <label htmlFor="wh-weight" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Bobot Peluang
                      </label>
                      <Input
                        id="wh-weight"
                        type="number"
                        value={wheelForm.weight}
                        onChange={(e) => setWheelForm({ ...wheelForm, weight: e.target.value })}
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Tambah Segmen
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 5: RASIO & TINGKAT LOYALITAS */}
        <TabsContent value="tiers">
          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Rasio Konversi Transaksi Kasir</CardTitle>
                <CardDescription>Aturan perolehan Poin &amp; XP setiap kelipatan nominal transaksi.</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateConversionRatio({
                      idrPerUnit: Number(ratioForm.idrPerUnit),
                      pointsPerUnit: Number(ratioForm.pointsPerUnit),
                      xpPerUnit: Number(ratioForm.xpPerUnit)
                    });
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label htmlFor="ratio-idr" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Setiap Kelipatan Belanja (Rp)
                    </label>
                    <Input
                      id="ratio-idr"
                      type="number"
                      value={ratioForm.idrPerUnit}
                      onChange={(e) => setRatioForm({ ...ratioForm, idrPerUnit: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ratio-pts" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Poin Didapat
                      </label>
                      <Input
                        id="ratio-pts"
                        type="number"
                        value={ratioForm.pointsPerUnit}
                        onChange={(e) => setRatioForm({ ...ratioForm, pointsPerUnit: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="ratio-xp" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        XP Didapat
                      </label>
                      <Input
                        id="ratio-xp"
                        type="number"
                        value={ratioForm.xpPerUnit}
                        onChange={(e) => setRatioForm({ ...ratioForm, xpPerUnit: e.target.value })}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-mutedslate">
                    Simulasi saat ini: belanja {fmtIDR(50000)} memberi{" "}
                    <strong>{Math.floor(50000 / Math.max(1, Number(ratioForm.idrPerUnit))) * Number(ratioForm.pointsPerUnit)} Poin</strong>{" "}
                    dan{" "}
                    <strong>{Math.floor(50000 / Math.max(1, Number(ratioForm.idrPerUnit))) * Number(ratioForm.xpPerUnit)} XP</strong>.
                  </p>
                  <Button type="submit">Simpan Rasio Konversi</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tingkat Loyalitas Membership (Tiers)</CardTitle>
                <CardDescription>Ambang batas total XP untuk menentukan level loyalitas member.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {Object.entries(TIER_THRESHOLDS).map(([tierName, minXp]) => (
                  <div key={tierName} className="rounded-xl border border-primary/15 bg-canvas px-4 py-3 flex items-center justify-between">
                    <span className="font-jakarta font-bold text-sm text-espresso">{tierName}</span>
                    <Badge variant="primary" className="tabular-nums">Minimal {fmtNumber(minXp)} XP</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
