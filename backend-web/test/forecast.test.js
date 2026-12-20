import { test } from "node:test";
import assert from "node:assert/strict";
import { buildForecastItem, forecastDisplay } from "../src/lib/forecast.js";

const calendar = [
  { date: "2026-12-21", dow: 1 },
  { date: "2026-12-22", dow: 2 },
  { date: "2026-12-23", dow: 3 },
  { date: "2026-12-24", dow: 4 },
  { date: "2026-12-25", dow: 5 },
  { date: "2026-12-26", dow: 6 },
  { date: "2026-12-27", dow: 7 },
];

test("bahan kecil tampil gram: rata-rata, kebutuhan 7 hari, grafik tidak nol", () => {
  const item = buildForecastItem(
    { id: 1, name: "Teh melati kering", unit: "g", current_stock: 17.303, min_stock: 6.921 },
    20 / 14,
    { 1: 2, 3: 4, 5: 0.75 },
    calendar,
  );
  assert.equal(item.unit, "g");
  assert.equal(item.factor, 1);
  assert.equal(item.avg_daily_usage, 1.43);
  assert.ok(item.weekly_need_estimate > 0);
  assert.ok(item.daily_series.some((x) => x.forecast > 0));
  assert.equal(item.current_stock, 17.303);
});

test("bahan besar tetap kg dan stok tanpa sisa float panjang", () => {
  const item = buildForecastItem(
    { id: 2, name: "Buah leci", unit: "g", current_stock: 180.526, min_stock: 25.789 },
    12,
    { 1: 12 },
    calendar,
  );
  assert.equal(item.unit, "kg");
  assert.equal(item.factor, 1000);
  assert.equal(item.current_stock, 0.180526);
});

test("ambang satuan: di bawah 10 g/hari gram, 10 g/hari ke atas kg", () => {
  assert.equal(forecastDisplay("gram", 9.99).unit, "g");
  assert.equal(forecastDisplay("g", 10).unit, "kg");
  assert.equal(forecastDisplay("ml", 2).unit, "ml");
  assert.equal(forecastDisplay("ml", 470).unit, "L");
  assert.equal(forecastDisplay("pcs", 1).unit, "pcs");
});
