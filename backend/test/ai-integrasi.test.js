import { test } from "node:test";
import assert from "node:assert/strict";
import { createAiClient } from "../src/services/aiClient.js";
import {
  popularFallback,
  forecastFallback,
  chatFallback,
} from "../src/services/aiFallback.js";

const catalog = [
  { menu_id: "1", name: "Americano", popularity: 90 },
  { menu_id: "2", name: "Kopi Susu Aren", popularity: 80 },
  { menu_id: "3", name: "Jasmine Tea", popularity: 70 },
];

test("AI nonaktif: klien mengembalikan null tanpa memanggil fetch", async () => {
  let called = false;
  const client = createAiClient({
    enabled: false,
    fetchImpl: async () => {
      called = true;
    },
  });
  assert.equal(await client.recommendations({ member_id: "ILM-001" }), null);
  assert.equal(called, false);
});

test("AI aktif: payload kontrak terkirim dan data dibungkus dibuka", async () => {
  let seen;
  const client = createAiClient({
    enabled: true,
    baseUrl: "http://backend-ai:8000/",
    fetchImpl: async (url, opts) => {
      seen = { url, body: JSON.parse(opts.body) };
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: { strategy: "content_based", items: [{ menu_id: "2" }] },
        }),
      };
    },
  });
  const out = await client.recommendations({
    member_id: "ILM-001",
    transaction_history: [{ menu_id: "1", qty: 3 }],
    menu_catalog: catalog,
    top_n: 5,
  });
  assert.equal(seen.url, "http://backend-ai:8000/ai/recommendations");
  assert.equal(seen.body.member_id, "ILM-001");
  assert.equal(out.strategy, "content_based");
});

test("backend-ai mati/error: klien null agar fallback jalan", async () => {
  const down = createAiClient({
    enabled: true,
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(await down.forecastIngredients({}), null);
  const err = createAiClient({
    enabled: true,
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  assert.equal(await err.chat({ message: "halo" }), null);
});

test("popularFallback: urut popularitas, kecualikan yang sudah dibeli", () => {
  const out = popularFallback(catalog, [{ menu_id: "1", qty: 2 }], 2);
  assert.equal(out.strategy, "popular_fallback");
  assert.deepEqual(
    out.items.map((i) => i.menu_id),
    ["2", "3"]
  );
});

test("forecastFallback: alert hanya bahan di bawah stok minimum", () => {
  const out = forecastFallback([
    { ingredient_id: "1", name: "Susu", stock: 2, unit: "L", min_stock: 10 },
    { ingredient_id: "2", name: "Kopi", stock: 50, unit: "kg", min_stock: 5 },
  ]);
  assert.equal(out.critical_alerts.length, 1);
  assert.equal(out.critical_alerts[0].severity, "critical");
  assert.deepEqual(out.forecasts, []);
});

test("chatFallback: balasan sopan saat AI mati", () => {
  assert.match(chatFallback().reply, /tidak aktif/);
});
