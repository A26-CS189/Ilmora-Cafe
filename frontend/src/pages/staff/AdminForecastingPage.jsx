import React, { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, StateBox } from "../../components/ui/primitives";
import { fmtDate, formatBaseQuantity } from "../../lib/utils";
import { getForecast } from "../../services/api";
import { useLoyalty } from "../../services/loyaltyStore";

function StockRow({ item, onUpdate }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onUpdate(item.id, Number(draft) * item.factor);
      setDraft(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-primary/15 bg-canvas p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-jakarta font-bold text-sm text-espresso">{item.name}</p>
          {item.daily_series.length > 0 && (
            <p className="text-[11px] text-mutedslate tabular-nums">
              Rata-rata {formatBaseQuantity(item.avg_daily_usage, item.unit)}/hari · Kebutuhan 7 hari {formatBaseQuantity(item.weekly_need_estimate, item.unit)}
            </p>
          )}
        </div>
        {item.days_left != null && (
          <Badge variant={item.days_left <= 2 ? "danger" : item.days_left <= 4 ? "warning" : "success"}>
            {item.days_left} hari
          </Badge>
        )}
      </div>
      <form onSubmit={save} className="flex items-center gap-2">
        <label htmlFor={`stock-${item.id}`} className="sr-only">Stok aktual {item.name}</label>
        <Input
          id={`stock-${item.id}`}
          type="number"
          step="any"
          min="0"
          required
          disabled={saving}
          value={draft ?? item.current_stock}
          onChange={(event) => setDraft(event.target.value)}
          className="h-10 min-w-0"
        />
        <span className="text-xs font-semibold text-mutedslate shrink-0">{item.unit}</span>
        <Button type="submit" variant="outline" size="sm" disabled={saving || draft === null}>
          {saving ? "Menyimpan…" : "Simpan"}
        </Button>
      </form>
      {error && <p role="alert" className="text-xs text-danger-foreground">{error}</p>}
    </div>
  );
}

export function AdminForecastingPage() {
  const { updateIngredientStock } = useLoyalty();
  const [selectedId, setSelectedId] = useState("");
  const [forecast, setForecast] = useState(null);
  const [status, setStatus] = useState({ loading: true, error: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getForecast().then((data) => {
      if (!active) return;
      setForecast(data);
      setStatus({ loading: false, error: "" });
    }).catch((err) => {
      if (active) setStatus({ loading: false, error: err.message });
    });
    return () => { active = false; };
  }, [attempt]);

  async function saveStock(id, baseStock) {
    const result = await updateIngredientStock(id, baseStock);
    if (!result.ok) throw new Error(result.error);
    setStatus({ loading: true, error: "" });
    setAttempt((value) => value + 1);
  }

  const items = forecast?.items ?? [];
  const selected = items.find((item) => String(item.id) === selectedId) ||
    items.find((item) => item.daily_series.length > 0) || items[0];

  if (status.loading) return <StateBox state="loading" title="Memuat forecasting bahan baku" />;
  if (status.error) return (
    <StateBox
      state="error"
      title="Forecasting gagal dimuat"
      description={status.error}
      action={<Button variant="outline" onClick={() => {
        setStatus({ loading: true, error: "" });
        setAttempt((value) => value + 1);
      }}>Muat ulang</Button>}
    />
  );
  if (!selected) return <StateBox title="Belum ada bahan baku aktif" description="Tambahkan bahan baku di menu manajemen stok." />;

  return (
    <div className="space-y-6">
      {forecast.critical_alerts.length > 0 && (
        <div role="alert" className="rounded-2xl border border-danger/35 bg-danger-soft/60 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-danger shrink-0" aria-hidden="true" />
          <div className="text-xs text-danger-foreground">
            <p className="font-jakarta font-bold text-sm">Stok diperkirakan habis dalam 2 hari</p>
            <p className="mt-1">
              {forecast.critical_alerts.map((alert) => `${alert.name} (${alert.estimated_days_remaining} hari)`).join(" · ")}
            </p>
          </div>
        </div>
      )}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader>
            <CardTitle>Estimasi Kebutuhan 7 Hari</CardTitle>
            <CardDescription>Perkiraan harian dari riwayat pemakaian bahan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="forecast-ingredient" className="block text-xs font-semibold text-espresso">Bahan baku</label>
              <select
                id="forecast-ingredient"
                className="min-h-10 max-w-full rounded-lg border border-primary/20 bg-canvas px-3 text-sm text-espresso"
                value={String(selected.id)}
                onChange={(event) => setSelectedId(event.target.value)}
              >
                {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            {selected.daily_series.length === 0 ? (
              <StateBox title="Belum ada riwayat pemakaian" description={`Belum ada pemakaian ${selected.name} dalam 28 hari terakhir.`} />
            ) : (
              <div className="h-72 w-full min-w-0" role="group" aria-label={`Grafik kebutuhan ${selected.name} dalam ${selected.unit}`}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart data={selected.daily_series} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="day" />
                    <YAxis unit={` ${selected.unit}`} tick={{ fontSize: 11 }} width={68} />
                    <Tooltip
                      labelFormatter={(day, entries) => entries[0]?.payload.date ? fmtDate(entries[0].payload.date) : day}
                      formatter={(value) => [formatBaseQuantity(value, selected.unit), "Estimasi pakai"]}
                    />
                    <Area type="monotone" dataKey="forecast" stroke="#286B80" strokeWidth={2.5} fill="#C9E7EC" dot isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
            {forecast.manager_summary && <p className="text-xs text-mutedslate">{forecast.manager_summary}</p>}
          </CardContent>
        </Card>
        <Card className="lg:col-span-5 min-w-0">
          <CardHeader>
            <CardTitle>Stok Bahan Baku</CardTitle>
            <CardDescription>Masukkan stok hasil hitung untuk memperbarui estimasi hari tersisa.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.map((item) => <StockRow key={item.id} item={item} onUpdate={saveStock} />)}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
