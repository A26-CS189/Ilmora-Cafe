import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../../components/ui/primitives";
import { BackendLoginForm } from "../../components/BackendLoginForm";
import { getForecast, hasBackendToken } from "../../services/api";
import { useLoyalty } from "../../services/loyaltyStore";

// Bentuk item forecasts dari backend-ai belum dirinci di kontrak, jadi
// tampilkan defensif: nama bahan + field skalar apa adanya.
function forecastDetail(f) {
  const skip = new Set(["ingredient_id", "name", "daily", "series", "forecast_daily"]);
  return Object.entries(f || {})
    .filter(([k, v]) => !skip.has(k) && (typeof v === "number" || typeof v === "string"))
    .map(([k, v]) => `${k}: ${typeof v === "number" ? Number(v.toFixed(2)) : v}`)
    .join(" · ");
}

function evaluateStockStatus(ing) {
  const daysRemaining = ing.avgDailyUsage > 0 ? Number((ing.currentStock / ing.avgDailyUsage).toFixed(1)) : 99;
  if (daysRemaining <= 2.0) return { daysRemaining, severity: "CRITICAL", label: "Kritis (1-2 Hari)" };
  if (daysRemaining <= 4.0) return { daysRemaining, severity: "WARNING", label: "Waspada" };
  return { daysRemaining, severity: "SAFE", label: "Aman" };
}

export function AdminForecastingPage() {
  const { ingredients, updateIngredientStock } = useLoyalty();
  const [selectedId, setSelectedId] = useState(ingredients[0]?.id || "ing-beans");
  const [stockDrafts, setStockDrafts] = useState(() =>
    Object.fromEntries(ingredients.map((i) => [i.id, String(i.currentStock)]))
  );
  // status: "no-token" | "loading" | "ok" | "error"
  const [api, setApi] = useState({
    status: "no-token",
    forecasts: [],
    alerts: [],
    summary: null,
    error: "",
  });

  const loadForecast = useCallback(async () => {
    if (!hasBackendToken()) {
      setApi({ status: "no-token", forecasts: [], alerts: [], summary: null, error: "" });
      return;
    }
    setApi((prev) => ({ ...prev, status: "loading", error: "" }));
    try {
      const data = await getForecast(7);
      setApi({
        status: "ok",
        forecasts: data.forecasts,
        alerts: data.critical_alerts,
        summary: data.manager_summary,
        error: "",
      });
    } catch (err) {
      setApi({
        status: "error",
        forecasts: [],
        alerts: [],
        summary: null,
        error: err?.message || "Gagal memuat forecast dari backend.",
      });
    }
  }, []);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  useEffect(() => {
    setStockDrafts(Object.fromEntries(ingredients.map((i) => [i.id, String(i.currentStock)])));
  }, [ingredients]);

  const enrichedIngredients = useMemo(
    () => ingredients.map((ing) => ({ ...ing, ...evaluateStockStatus(ing) })),
    [ingredients]
  );

  const criticalItems = useMemo(
    () => enrichedIngredients.filter((i) => i.severity === "CRITICAL"),
    [enrichedIngredients]
  );

  const selectedIngredient = useMemo(
    () => enrichedIngredients.find((i) => i.id === selectedId) || enrichedIngredients[0],
    [enrichedIngredients, selectedId]
  );

  return (
    <div className="space-y-6">
      {/* Sumber forecast dinyatakan terbuka: API backend atau simulasi seed */}
      <div className="rounded-2xl border border-primary/20 bg-primary-soft/70 px-4 py-3 flex items-start gap-3 text-xs text-espresso">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-2.5 flex-1">
          <div>
            <p className="font-jakarta font-bold text-primary-dark">
              {api.status === "ok"
                ? "Sumber: API backend (GET /api/admin/forecast)"
                : api.status === "loading"
                ? "Memuat forecast dari API backend…"
                : "Mode Simulasi Data Lokal (Fallback)"}
            </p>
            <p className="text-mutedslate mt-0.5">
              {api.status === "ok"
                ? "Tabel forecast dan alert di bawah berasal dari backend. Grafik simulasi lokal tetap ditampilkan di bawahnya untuk uji alert manual."
                : api.status === "error"
                ? `API backend gagal dihubungi (${api.error}) Grafik dan tabel di bawah adalah simulasi data lokal.`
                : api.status === "loading"
                ? "Menghubungi backend; bila gagal, simulasi data lokal ditampilkan sebagai fallback."
                : "Belum login backend sebagai admin, jadi grafik di bawah adalah simulasi data lokal. Login backend di bawah untuk forecast dari API."}
            </p>
          </div>
          <BackendLoginForm roleHint="admin" onAuthenticated={loadForecast} />
        </div>
      </div>

      {/* Forecast + alert dari API backend */}
      {api.status === "ok" && (
        <Card>
          <CardHeader>
            <CardTitle>Forecast 7 Hari dari API Backend</CardTitle>
            <CardDescription>
              {api.summary || "Hasil GET /api/admin/forecast?horizon_days=7."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {api.alerts.length > 0 ? (
              <div
                role="alert"
                className="rounded-2xl border border-danger/35 bg-danger-soft/60 p-4 flex items-start gap-3"
              >
                <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs text-danger-foreground">
                  <p className="font-jakarta font-bold text-sm">Alert Stok dari API</p>
                  <p className="mt-0.5">
                    {api.alerts
                      .map(
                        (a) =>
                          `${a.name || a.ingredient_id}${
                            a.estimated_days_remaining != null
                              ? ` (${a.estimated_days_remaining} hari tersisa)`
                              : ""
                          }${a.severity ? ` [${a.severity}]` : ""}`
                      )
                      .join(" · ")}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-mutedslate">API tidak melaporkan alert stok kritis.</p>
            )}

            {api.forecasts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-espresso">
                  <thead>
                    <tr className="text-left border-b border-primary/15">
                      <th className="py-2 pr-3 font-jakarta">Bahan</th>
                      <th className="py-2 font-jakarta">Detail Forecast API</th>
                    </tr>
                  </thead>
                  <tbody>
                    {api.forecasts.map((f, idx) => (
                      <tr key={f.ingredient_id || idx} className="border-b border-primary/10">
                        <td className="py-2 pr-3 font-semibold whitespace-nowrap">
                          {f.name || f.ingredient_id || `Bahan ${idx + 1}`}
                        </td>
                        <td className="py-2 text-mutedslate tabular-nums">
                          {forecastDetail(f) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-mutedslate">
                API tidak mengembalikan baris forecast (mis. backend-ai nonaktif; hanya alert
                stok minimum dari database).
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Peringatan Stok Kritis 1-2 Hari */}
      {criticalItems.length > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger/35 bg-danger-soft/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-jakarta font-bold text-sm text-danger-foreground">
                Peringatan Stok Kritis (Estimasi Habis dalam 1-2 Hari)
              </p>
              <p className="text-xs text-danger-foreground/90 mt-0.5">
                {criticalItems.map((c) => `${c.name} (${c.daysRemaining} hari tersisa)`).join(" · ")}
              </p>
            </div>
          </div>
          <Badge variant="danger" className="shrink-0 self-start sm:self-center">
            {criticalItems.length} Bahan Kritis
          </Badge>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-xs text-emerald-900">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>Seluruh bahan baku berada di atas ambang kritis 2 hari.</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Grafik 7 Hari Bahan Terpilih */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>
                  Estimasi Kebutuhan 7 Hari: {selectedIngredient?.name}
                </CardTitle>
                <CardDescription>
                  Prediksi pemakaian harian ({selectedIngredient?.unit}) untuk perencanaan restock minggu depan.
                </CardDescription>
              </div>
              {selectedIngredient && (
                <Badge
                  variant={
                    selectedIngredient.severity === "CRITICAL"
                      ? "danger"
                      : selectedIngredient.severity === "WARNING"
                      ? "warning"
                      : "success"
                  }
                >
                  {selectedIngredient.label}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {enrichedIngredients.map((ing) => (
                <button
                  key={ing.id}
                  type="button"
                  onClick={() => setSelectedId(ing.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-jakarta font-semibold transition-colors ${
                    ing.id === selectedIngredient?.id
                      ? "bg-primary text-white"
                      : "bg-primary-soft text-primary-dark hover:bg-primary/15"
                  }`}
                >
                  {ing.name}
                </button>
              ))}
            </div>

            {selectedIngredient && (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={selectedIngredient.dailySeries} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ilmoraForecastFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#286B80" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#286B80" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#2C1810" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#40484C" }} />
                    <Tooltip
                      formatter={(val) => [`${val} ${selectedIngredient.unit}`, "Estimasi Pakai"]}
                      contentStyle={{ borderRadius: "12px", borderColor: "#CBD5E1", fontSize: "12px" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="forecast"
                      stroke="#286B80"
                      strokeWidth={2.5}
                      fill="url(#ilmoraForecastFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tabel Rincian Stok & Simulasi Input */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Rincian Stok &amp; Simulasi Uji Alert</CardTitle>
            <CardDescription>
              Ubah angka stok aktual untuk menguji notifikasi kritis 1-2 hari saat demonstrasi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {enrichedIngredients.map((ing) => (
              <div
                key={ing.id}
                className="rounded-xl border border-primary/15 bg-canvas p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-jakarta font-bold text-sm text-espresso">{ing.name}</p>
                    <p className="text-[11px] text-mutedslate tabular-nums">
                      Rata-rata pakai: {ing.avgDailyUsage} {ing.unit}/hari · Kebutuhan 7h: {ing.weeklyNeedEstimate} {ing.unit}
                    </p>
                  </div>
                  <Badge
                    variant={
                      ing.severity === "CRITICAL"
                        ? "danger"
                        : ing.severity === "WARNING"
                        ? "warning"
                        : "success"
                    }
                  >
                    {ing.daysRemaining} hari
                  </Badge>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateIngredientStock(ing.id, stockDrafts[ing.id]);
                  }}
                  className="flex items-center gap-2"
                >
                  <label htmlFor={`stock-${ing.id}`} className="sr-only">
                    Stok aktual {ing.name}
                  </label>
                  <Input
                    id={`stock-${ing.id}`}
                    type="number"
                    step="0.5"
                    value={stockDrafts[ing.id] ?? ing.currentStock}
                    onChange={(e) =>
                      setStockDrafts((prev) => ({ ...prev, [ing.id]: e.target.value }))
                    }
                    className="h-10"
                  />
                  <span className="text-xs font-semibold text-mutedslate w-6 shrink-0">{ing.unit}</span>
                  <Button type="submit" variant="outline" size="sm" className="shrink-0">
                    Update
                  </Button>
                </form>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
