// Satuan tampilan forecast bahan baku.
//
// Bahan berkebutuhan kecil (rata-rata di bawah 10 gram/ml per hari)
// ditampilkan dalam satuan dasarnya (g/ml), bukan kg/L: nilai seperti
// 1,43 g/hari menjadi 0,00143 kg lalu terbulatkan nol pada dua desimal,
// sehingga rata-rata, kebutuhan 7 hari, dan grafiknya tampak kosong.
// Bahan besar tetap kg/L seperti sebelumnya. `factor` adalah pengali
// konversi balik dari satuan tampilan ke satuan dasar saat opname stok.
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const SMALL_DAILY_LIMIT = 10; // gram/ml per hari

export const r2 = (n) => Math.round(n * 100) / 100;
// Buang sisa float panjang (0,18052600000000002) tanpa mengubah nilai stok.
const r6 = (n) => Math.round(n * 1e6) / 1e6;

export function forecastDisplay(unit, avgDailyBase) {
  const base = String(unit ?? "").trim().toLowerCase();
  const small = avgDailyBase > 0 && avgDailyBase < SMALL_DAILY_LIMIT;
  if (base === "g" || base === "gram")
    return small ? { unit: "g", factor: 1 } : { unit: "kg", factor: 1000 };
  if (base === "ml")
    return small ? { unit: "ml", factor: 1 } : { unit: "L", factor: 1000 };
  return { unit, factor: 1 };
}

// Satu baris forecast: ingredient {id,name,unit,current_stock,min_stock}
// dalam satuan dasar, avgDailyBase rata-rata pemakaian 14 hari (satuan
// dasar), dowUsage peta ISODOW -> rata-rata pemakaian hari itu (satuan
// dasar, boleh kosong), calendar [{date, dow}] tujuh hari ke depan.
export function buildForecastItem(ingredient, avgDailyBase, dowUsage, calendar) {
  const avgBase = avgDailyBase ?? 0;
  // Acuan ambang memakai pemakaian harian terbesar yang diketahui agar
  // bahan yang 14 hari ini kosong tetapi masih punya pola mingguan kecil
  // tetap tampil dalam gram, bukan nol kg.
  const reference = Math.max(avgBase, ...Object.values(dowUsage ?? {}));
  const d = forecastDisplay(ingredient.unit, reference);
  const avg = avgBase / d.factor;
  const stock = Number(ingredient.current_stock) / d.factor;
  const series = dowUsage
    ? calendar.map(({ date, dow: weekday }) => ({
        date,
        day: DAYS[weekday - 1],
        forecast: r2((dowUsage[weekday] ?? avgBase) / d.factor),
      }))
    : [];
  return {
    id: ingredient.id,
    name: ingredient.name,
    unit: d.unit,
    factor: d.factor,
    current_stock: r6(stock),
    min_stock: r6(Number(ingredient.min_stock) / d.factor),
    avg_daily_usage: r2(avg),
    weekly_need_estimate: r2(series.reduce((sum, x) => sum + x.forecast, 0)),
    days_left: avg > 0 ? r2(stock / avg) : null,
    low_stock: Number(ingredient.current_stock) <= Number(ingredient.min_stock),
    daily_series: series,
  };
}
