import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  History,
  Lock,
  RotateCcw,
  Search,
  TriangleAlert
} from "lucide-react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SelectNative,
  StateBox
} from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  convertToBaseUnit,
  fmtDate,
  fmtDateTime,
  formatBaseQuantity,
  formatIngredientEquivalent,
  getLocalDateString,
  OPNAME_REASON_OPTIONS
} from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

function buildDraftFromIngredients(ingredients) {
  const map = {};
  for (const ing of ingredients) {
    map[ing.id] = {
      inputMode: "base",
      rawInput: String(Number(ing.stockBase ?? 0)),
      reason: "",
      reasonNote: ""
    };
  }
  return map;
}

export function StaffClosingPage() {
  const {
    ingredients,
    ingredientLogs,
    operationalClosings,
    submitOperationalClosing
  } = useLoyalty();

  const todayStr = getLocalDateString();
  const [operationalDate, setOperationalDate] = useState(todayStr);
  const [drafts, setDrafts] = useState(() => buildDraftFromIngredients(ingredients));
  const [closingNote, setClosingNote] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [confirmReopenOpen, setConfirmReopenOpen] = useState(false);

  // History filters
  const [historyDateFilter, setHistoryDateFilter] = useState("");
  const [historyIngredientFilter, setHistoryIngredientFilter] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("ALL");

  // Keep draft keys synced if ingredients are added/removed or stock changes externally
  useEffect(() => {
    setDrafts((prev) => {
      const next = {};
      for (const ing of ingredients) {
        if (prev[ing.id]) {
          next[ing.id] = prev[ing.id];
        } else {
          next[ing.id] = {
            inputMode: "base",
            rawInput: String(Number(ing.stockBase ?? 0)),
            reason: "",
            reasonNote: ""
          };
        }
      }
      return next;
    });
  }, [ingredients]);

  const existingClosingForDate = useMemo(
    () => operationalClosings.find((c) => c.date === operationalDate) || null,
    [operationalClosings, operationalDate]
  );

  // Aggregate daily restock & recipe usage per ingredient for selected date
  const dailyMovementByIngredient = useMemo(() => {
    const stats = {};
    for (const log of ingredientLogs || []) {
      const logDate = getLocalDateString(log.createdAt);
      if (logDate !== operationalDate) continue;
      if (!stats[log.ingredientId]) {
        stats[log.ingredientId] = { restockToday: 0, usageToday: 0 };
      }
      if (log.type === "restock") {
        stats[log.ingredientId].restockToday += Math.max(0, Number(log.deltaBase || 0));
      } else if (log.type === "usage") {
        stats[log.ingredientId].usageToday += Math.abs(Number(log.deltaBase || 0));
      }
    }
    return stats;
  }, [ingredientLogs, operationalDate]);

  const opnameRows = useMemo(() => {
    return ingredients.map((ing) => {
      const systemStockBase = Math.max(0, Math.round(Number(ing.stockBase ?? 0) * 100) / 100);
      const draft = drafts[ing.id] || {
        inputMode: "base",
        rawInput: String(systemStockBase),
        reason: "",
        reasonNote: ""
      };
      const factor = Math.max(1, Number(ing.conversionFactor) || 1);
      const parsedRaw = draft.rawInput === "" ? NaN : Number(draft.rawInput);
      const actualStockBase = Number.isNaN(parsedRaw)
        ? NaN
        : draft.inputMode === "purchase"
        ? convertToBaseUnit(parsedRaw, factor)
        : Math.round(parsedRaw * 100) / 100;
      const varianceBase = Number.isNaN(actualStockBase)
        ? 0
        : Math.round((actualStockBase - systemStockBase) * 100) / 100;

      const movement = dailyMovementByIngredient[ing.id] || { restockToday: 0, usageToday: 0 };

      return {
        ing,
        draft,
        systemStockBase,
        actualStockBase,
        varianceBase,
        restockToday: Math.round(movement.restockToday * 100) / 100,
        usageToday: Math.round(movement.usageToday * 100) / 100
      };
    });
  }, [ingredients, drafts, dailyMovementByIngredient]);

  const draftStats = useMemo(() => {
    const discrepancyCount = opnameRows.filter(
      (r) => !Number.isNaN(r.actualStockBase) && r.varianceBase !== 0
    ).length;
    const matchCount = opnameRows.length - discrepancyCount;
    return { discrepancyCount, matchCount };
  }, [opnameRows]);

  const updateRowDraft = (ingId, patch) => {
    setSubmitError("");
    setDrafts((prev) => ({
      ...prev,
      [ingId]: {
        ...(prev[ingId] || { inputMode: "base", rawInput: "0", reason: "", reasonNote: "" }),
        ...patch
      }
    }));
  };

  const toggleRowInputMode = (row, nextMode) => {
    if (row.draft.inputMode === nextMode) return;
    const factor = Math.max(1, Number(row.ing.conversionFactor) || 1);
    const currentBase = Number.isNaN(row.actualStockBase) ? row.systemStockBase : row.actualStockBase;
    const nextRaw =
      nextMode === "purchase"
        ? String(Number((currentBase / factor).toFixed(4)))
        : String(currentBase);
    updateRowDraft(row.ing.id, { inputMode: nextMode, rawInput: nextRaw });
  };

  const resetDraftsToSystem = () => {
    setDrafts(buildDraftFromIngredients(ingredients));
    setSubmitError("");
  };

  const executeClosing = async (forceReopen = false) => {
    setSubmitError("");
    const payloadItems = opnameRows.map((r) => ({
      ingredientId: r.ing.id,
      actualStockBase: r.actualStockBase,
      reason: r.draft.reason,
      reasonNote: r.draft.reasonNote,
      restockToday: r.restockToday,
      usageToday: r.usageToday
    }));

    const res = await submitOperationalClosing({
      date: operationalDate,
      items: payloadItems,
      note: closingNote,
      forceReopen
    });

    if (!res.ok) {
      if (res.duplicate) {
        setConfirmReopenOpen(true);
        return;
      }
      setSubmitError(res.error);
      return;
    }

    setConfirmReopenOpen(false);
    setClosingNote("");
    // Sync drafts to newly reconciled actual stocks
    setDrafts((prev) => {
      const next = { ...prev };
      for (const r of opnameRows) {
        const factor = Math.max(1, Number(r.ing.conversionFactor) || 1);
        const mode = prev[r.ing.id]?.inputMode || "base";
        next[r.ing.id] = {
          inputMode: mode,
          rawInput:
            mode === "purchase"
              ? String(Number((r.actualStockBase / factor).toFixed(4)))
              : String(r.actualStockBase),
          reason: "",
          reasonNote: ""
        };
      }
      return next;
    });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    executeClosing(false);
  };

  // Filtered daily closing history
  const filteredClosings = useMemo(() => {
    const ingQ = historyIngredientFilter.trim().toLowerCase();
    return operationalClosings
      .filter((c) => {
        if (historyDateFilter && c.date !== historyDateFilter) return false;
        if (historyStatusFilter === "DISCREPANCY" && !(c.hasDiscrepancy ?? c.discrepancyCount > 0)) return false;
        if (historyStatusFilter === "MATCH" && (c.hasDiscrepancy ?? c.discrepancyCount > 0)) return false;
        const rawItems = Array.isArray(c.items) ? c.items : Array.isArray(c.discrepancies) ? c.discrepancies : [];
        if (ingQ) {
          const hasMatch = rawItems.some((it) =>
            String(it.ingredientName || "").toLowerCase().includes(ingQ)
          );
          if (!hasMatch) return false;
        }
        return true;
      })
      .map((c) => {
        const rawItems = Array.isArray(c.items) ? c.items : Array.isArray(c.discrepancies) ? c.discrepancies : [];
        if (!ingQ && historyStatusFilter === "ALL") return { ...c, items: rawItems };
        const matchedItems = rawItems.filter((it) => {
          if (ingQ && !String(it.ingredientName || "").toLowerCase().includes(ingQ)) return false;
          if (historyStatusFilter === "DISCREPANCY" && it.varianceBase === 0) return false;
          if (historyStatusFilter === "MATCH" && it.varianceBase !== 0) return false;
          return true;
        });
        return { ...c, items: matchedItems };
      });
  }, [operationalClosings, historyDateFilter, historyIngredientFilter, historyStatusFilter]);

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Tanggal Operasional</p>
              <p className="font-jakarta font-extrabold text-base text-espresso truncate">
                {fmtDate(operationalDate)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cream text-espresso flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Bahan Direkonsiliasi</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {ingredients.length}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                draftStats.discrepancyCount > 0
                  ? "bg-amber-50 text-amber-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {draftStats.discrepancyCount > 0 ? (
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Bahan Berselisih</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {draftStats.discrepancyCount}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 text-secondary-dark flex items-center justify-center shrink-0">
              <History className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Rekap Tutup Harian</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {operationalClosings.length} hari
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="opname">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <TabsList>
            <TabsTrigger value="opname">Tutup Operasional (Stock Opname)</TabsTrigger>
            <TabsTrigger value="history">
              Riwayat &amp; Log Selisih Harian ({operationalClosings.length})
            </TabsTrigger>
          </TabsList>
          <p className="text-xs text-mutedslate">
            Stok fisik yang disimpan otomatis menjadi stok awal operasional berikutnya.
          </p>
        </div>

        {/* TAB 1: TUTUP OPERASIONAL & STOCK OPNAME */}
        <TabsContent value="opname" className="space-y-5">
          {/* Status Tutup Operasional Tanggal Terpilih */}
          {existingClosingForDate ? (
            <div
              role="status"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-jakarta font-bold text-sm text-amber-950">
                    Operasional tanggal {fmtDate(operationalDate)} sudah ditutup
                  </p>
                  <p className="text-xs text-amber-900 mt-0.5">
                    Terakhir ditutup oleh <strong>{existingClosingForDate.closedBy}</strong> pada{" "}
                    {fmtDateTime(existingClosingForDate.closedAt)} ·{" "}
                    {existingClosingForDate.hasDiscrepancy
                      ? `${existingClosingForDate.discrepancyCount} bahan memiliki selisih`
                      : "Seluruh stok sesuai"}
                    .
                  </p>
                </div>
              </div>
              <Badge variant="warning" className="shrink-0 self-start sm:self-center">
                Sudah Ditutup
              </Badge>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>
                  Operasional tanggal <strong>{fmtDate(operationalDate)}</strong> masih terbuka dan siap untuk rekonsiliasi tutup harian.
                </span>
              </div>
              <Badge variant="success" className="shrink-0 self-start sm:self-center">
                Siap Tutup Operasional
              </Badge>
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <CardTitle>Rekonsiliasi Stok Fisik vs Stok Sistem</CardTitle>
                  <CardDescription>
                    Bandingkan stok teoretis sistem (setelah restok &amp; pemakaian resep kasir) dengan hasil hitung fisik aktual.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor="closing-date" className="text-xs font-jakarta font-semibold text-espresso whitespace-nowrap">
                      Tanggal:
                    </label>
                    <Input
                      id="closing-date"
                      type="date"
                      value={operationalDate}
                      onChange={(e) => {
                        setOperationalDate(e.target.value || todayStr);
                        setSubmitError("");
                      }}
                      className="w-40 min-h-[38px]"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetDraftsToSystem}
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Samakan ke Stok Sistem
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {opnameRows.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Belum ada data bahan baku"
                  description="Tambahkan bahan baku terlebih dahulu di menu Bahan Baku sebelum melakukan tutup operasional."
                />
              ) : (
                <form onSubmit={handleFormSubmit} className="space-y-5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-primary/15 text-[11px] font-jakarta font-bold uppercase text-mutedslate">
                          <th className="py-2.5 pr-4">Bahan Baku</th>
                          <th className="py-2.5 pr-4">Aktivitas ({operationalDate})</th>
                          <th className="py-2.5 pr-4">Stok Sistem</th>
                          <th className="py-2.5 pr-4">Stok Fisik Aktual</th>
                          <th className="py-2.5 pr-4">Selisih</th>
                          <th className="py-2.5">Alasan Selisih</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-primary/10 align-top">
                        {opnameRows.map((row) => {
                          const { ing, draft, systemStockBase, actualStockBase, varianceBase } = row;
                          const hasDiff = !Number.isNaN(actualStockBase) && varianceBase !== 0;
                          const isNegative = varianceBase < 0;
                          return (
                            <tr key={ing.id} className={hasDiff ? "bg-amber-50/40" : "hover:bg-canvas/60"}>
                              <td className="py-3 pr-4 min-w-[160px]">
                                <p className="font-jakarta font-bold text-espresso">{ing.name}</p>
                                <p className="text-[11px] text-mutedslate">
                                  {ing.category || "Umum"} · 1 {ing.purchaseUnit} = {ing.conversionFactor} {ing.baseUnit}
                                </p>
                              </td>

                              <td className="py-3 pr-4 whitespace-nowrap text-xs tabular-nums">
                                <p className="text-emerald-700">
                                  Restok: +{formatBaseQuantity(row.restockToday, ing.baseUnit)}
                                </p>
                                <p className="text-primary-dark">
                                  Terpakai: -{formatBaseQuantity(row.usageToday, ing.baseUnit)}
                                </p>
                              </td>

                              <td className="py-3 pr-4 whitespace-nowrap tabular-nums">
                                <p className="font-jakarta font-bold text-espresso">
                                  {formatBaseQuantity(systemStockBase, ing.baseUnit)}
                                </p>
                                {(ing.conversionFactor > 1 || ing.purchaseUnit !== ing.baseUnit) && (
                                  <p className="text-[11px] text-mutedslate">
                                    ({formatIngredientEquivalent(systemStockBase, ing)})
                                  </p>
                                )}
                              </td>

                              <td className="py-3 pr-4 min-w-[200px]">
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    aria-label={`Stok fisik aktual ${ing.name}`}
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.rawInput}
                                    onChange={(e) => updateRowDraft(ing.id, { rawInput: e.target.value })}
                                    className="min-h-[38px] h-9 w-28 tabular-nums"
                                    required
                                  />
                                  {ing.purchaseUnit !== ing.baseUnit ? (
                                    <SelectNative
                                      aria-label={`Satuan input ${ing.name}`}
                                      value={draft.inputMode}
                                      onChange={(e) => toggleRowInputMode(row, e.target.value)}
                                      className="min-h-[38px] h-9 w-24 text-xs px-2"
                                    >
                                      <option value="base">{ing.baseUnit}</option>
                                      <option value="purchase">{ing.purchaseUnit}</option>
                                    </SelectNative>
                                  ) : (
                                    <span className="text-xs font-semibold text-mutedslate">
                                      {ing.baseUnit}
                                    </span>
                                  )}
                                </div>
                                {draft.inputMode === "purchase" && !Number.isNaN(actualStockBase) && (
                                  <p className="text-[11px] text-primary-dark font-medium mt-1 tabular-nums">
                                    = {formatBaseQuantity(actualStockBase, ing.baseUnit)}
                                  </p>
                                )}
                              </td>

                              <td className="py-3 pr-4 whitespace-nowrap tabular-nums">
                                {Number.isNaN(actualStockBase) ? (
                                  <Badge variant="outline">Belum Diisi</Badge>
                                ) : varianceBase === 0 ? (
                                  <Badge variant="success">Sesuai (0)</Badge>
                                ) : (
                                  <Badge variant={isNegative ? "danger" : "warning"}>
                                    {varianceBase > 0 ? "+" : ""}
                                    {formatBaseQuantity(varianceBase, ing.baseUnit)}
                                  </Badge>
                                )}
                              </td>

                              <td className="py-3 min-w-[210px] space-y-1.5">
                                {hasDiff ? (
                                  <>
                                    <SelectNative
                                      aria-label={`Alasan selisih ${ing.name}`}
                                      value={draft.reason}
                                      onChange={(e) => updateRowDraft(ing.id, { reason: e.target.value })}
                                      className="min-h-[38px] h-9 text-xs"
                                      required
                                    >
                                      <option value="">-- Pilih Alasan Selisih --</option>
                                      {OPNAME_REASON_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>
                                          {opt}
                                        </option>
                                      ))}
                                    </SelectNative>
                                    <Input
                                      aria-label={`Catatan selisih ${ing.name}`}
                                      value={draft.reasonNote}
                                      onChange={(e) => updateRowDraft(ing.id, { reasonNote: e.target.value })}
                                      placeholder={
                                        draft.reason === "Lainnya"
                                          ? "Wajib jelaskan detail alasan..."
                                          : "Catatan tambahan (opsional)..."
                                      }
                                      className="min-h-[36px] h-9 text-xs"
                                    />
                                  </>
                                ) : (
                                  <span className="text-xs text-mutedslate">Tidak ada selisih</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Closing Note & Submit */}
                  <div className="rounded-2xl border border-primary/15 bg-canvas p-4 space-y-4">
                    <div>
                      <label htmlFor="closing-note" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Catatan Tutup Operasional (Opsional)
                      </label>
                      <Input
                        id="closing-note"
                        value={closingNote}
                        onChange={(e) => setClosingNote(e.target.value)}
                        placeholder="Contoh: Rekonsiliasi akhir shift malam cabang utama"
                      />
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                      >
                        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <p className="text-xs text-mutedslate">
                        Ringkasan: <strong className="text-espresso">{draftStats.matchCount} bahan sesuai</strong> ·{" "}
                        <strong className={draftStats.discrepancyCount > 0 ? "text-amber-700" : "text-espresso"}>
                          {draftStats.discrepancyCount} bahan berselisih
                        </strong>
                      </p>

                      <Button type="submit" size="lg">
                        <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                        {existingClosingForDate
                          ? "Tutup Ulang Operasional"
                          : "Simpan & Tutup Operasional"}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: RIWAYAT & LOG SELISIH HARIAN */}
        <TabsContent value="history" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Filter Riwayat Selisih Harian</CardTitle>
              <CardDescription>
                Pantau rekap rekonsiliasi stok per tanggal operasional beserta penyebab selisih bahan baku.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row gap-2 flex-1">
                  <div className="relative flex-1 max-w-xs">
                    <Search
                      className="w-4 h-4 text-mutedslate absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <Input
                      aria-label="Filter nama bahan baku"
                      value={historyIngredientFilter}
                      onChange={(e) => setHistoryIngredientFilter(e.target.value)}
                      placeholder="Filter nama bahan baku..."
                      className="pl-10"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      aria-label="Filter tanggal tutup operasional"
                      type="date"
                      value={historyDateFilter}
                      onChange={(e) => setHistoryDateFilter(e.target.value)}
                      className="w-44"
                    />
                    {historyDateFilter && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setHistoryDateFilter("")}
                      >
                        Reset
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "ALL", label: "Semua" },
                    { id: "DISCREPANCY", label: "Ada Selisih" },
                    { id: "MATCH", label: "Sesuai" }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryStatusFilter(f.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-jakarta font-semibold transition-colors ${
                        historyStatusFilter === f.id
                          ? "bg-primary text-white"
                          : "bg-primary-soft text-primary-dark hover:bg-primary/15"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredClosings.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Tidak ada riwayat tutup operasional yang cocok"
                  description="Ubah filter tanggal/bahan atau lakukan Tutup Operasional pada tab sebelah."
                />
              ) : (
                <div className="space-y-4">
                  {filteredClosings.map((closing) => {
                    const closingItems = Array.isArray(closing.items)
                      ? closing.items
                      : Array.isArray(closing.discrepancies)
                      ? closing.discrepancies
                      : [];
                    const hasDiscrepancy = closing.hasDiscrepancy ?? closing.discrepancyCount > 0;
                    return (
                    <div
                      key={closing.id}
                      className="rounded-2xl border border-primary/15 bg-canvas p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-primary/10">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-jakarta font-bold text-base text-espresso">
                              Operasional {fmtDate(closing.date)}
                            </h3>
                            <Badge variant={hasDiscrepancy ? "warning" : "success"}>
                              {hasDiscrepancy
                                ? `Ada Selisih (${closing.discrepancyCount} bahan)`
                                : "Sesuai"}
                            </Badge>
                            {closing.revisionCount > 1 && (
                              <Badge variant="outline" className="text-[10px]">
                                Revisi #{closing.revisionCount}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-mutedslate mt-0.5">
                            Ditutup oleh <strong>{closing.closedBy}</strong>
                            {closing.closedByRole ? ` (${closing.closedByRole})` : ""} ·{" "}
                            {fmtDateTime(closing.closedAt)}
                            {closing.note ? ` · "${closing.note}"` : ""}
                          </p>
                        </div>
                        <span className="text-xs font-jakarta font-semibold text-primary-dark shrink-0">
                          {closing.date}
                        </span>
                      </div>

                      {closingItems.length === 0 ? (
                        <p className="text-xs text-mutedslate italic">
                          {hasDiscrepancy
                            ? "Tidak ada item bahan yang sesuai dengan filter pada tanggal ini."
                            : `Semua ${closing.totalIngredients || 0} bahan sesuai dengan stok sistem (tidak ada selisih).`}
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-primary/10 text-[11px] font-jakarta font-bold uppercase text-mutedslate">
                                <th className="py-2 pr-3">Bahan Baku</th>
                                <th className="py-2 pr-3">Restok / Terpakai</th>
                                <th className="py-2 pr-3 text-right">Stok Sistem</th>
                                <th className="py-2 pr-3 text-right">Stok Fisik</th>
                                <th className="py-2 pr-3 text-right">Selisih</th>
                                <th className="py-2">Alasan &amp; Keterangan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-primary/10">
                              {closingItems.map((item) => {
                                const hasDiff = item.varianceBase !== 0;
                                return (
                                  <tr key={item.ingredientId} className={hasDiff ? "bg-white" : ""}>
                                    <td className="py-2.5 pr-3 font-jakarta font-semibold text-espresso">
                                      {item.ingredientName}
                                    </td>
                                    <td className="py-2.5 pr-3 text-mutedslate tabular-nums whitespace-nowrap">
                                      +{formatBaseQuantity(item.restockToday || 0, item.baseUnit)} / -
                                      {formatBaseQuantity(item.usageToday || 0, item.baseUnit)}
                                    </td>
                                    <td className="py-2.5 pr-3 text-right tabular-nums whitespace-nowrap">
                                      {formatBaseQuantity(item.systemStockBase, item.baseUnit)}
                                    </td>
                                    <td className="py-2.5 pr-3 text-right font-bold text-espresso tabular-nums whitespace-nowrap">
                                      {formatBaseQuantity(item.actualStockBase, item.baseUnit)}
                                    </td>
                                    <td className="py-2.5 pr-3 text-right tabular-nums whitespace-nowrap">
                                      {!hasDiff ? (
                                        <Badge variant="success">Sesuai (0)</Badge>
                                      ) : (
                                        <Badge variant={item.varianceBase < 0 ? "danger" : "warning"}>
                                          {item.varianceBase > 0 ? "+" : ""}
                                          {formatBaseQuantity(item.varianceBase, item.baseUnit)}
                                        </Badge>
                                      )}
                                    </td>
                                    <td className="py-2.5">
                                      {hasDiff ? (
                                        <div>
                                          <p className="font-semibold text-espresso">{item.reason}</p>
                                          {item.reasonNote && (
                                            <p className="text-[11px] text-mutedslate">{item.reasonNote}</p>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-mutedslate">-</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Konfirmasi Tutup Operasional Ulang (Cegah Duplikasi Tanpa Konfirmasi) */}
      <Dialog open={confirmReopenOpen} onOpenChange={setConfirmReopenOpen}>
        <DialogContent
          title="Konfirmasi Tutup Ulang Operasional?"
          description="Tanggal operasional ini sudah pernah ditutup sebelumnya."
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
              <p className="font-jakarta font-bold">
                Operasional tanggal {fmtDate(operationalDate)} sudah tercatat.
              </p>
              <p>
                Jika Anda melanjutkan, rekap log selisih tanggal tersebut akan diperbarui dengan angka stok fisik aktual terbaru dan stok bahan baku akan disinkronkan ulang.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmReopenOpen(false)}>
                Batal
              </Button>
              <Button onClick={() => executeClosing(true)}>
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                Ya, Perbarui Tutup Operasional
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
