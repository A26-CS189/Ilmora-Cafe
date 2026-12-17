import { test } from "node:test";
import assert from "node:assert/strict";
import { callAI } from "../src/lib/ai.js";

test("AI nonaktif: callAI mengembalikan null tanpa memanggil fetch", async () => {
  let called = false;
  const out = await callAI(
    "/ai/recommendations",
    { member_id: "ILM-001" },
    4000,
    {
      enabled: false,
      baseUrl: "http://backend-ai:8000",
      fetchImpl: async () => {
        called = true;
      },
    }
  );
  assert.equal(out, null);
  assert.equal(called, false);
});

test("AI aktif: payload terkirim dan respons { success, data } dibuka", async () => {
  let seen;
  const out = await callAI(
    "/ai/recommendations",
    { member_id: "ILM-001", top_n: 5 },
    4000,
    {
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
    }
  );
  assert.equal(seen.url, "http://backend-ai:8000/ai/recommendations");
  assert.equal(seen.body.member_id, "ILM-001");
  assert.equal(out.strategy, "content_based");
});

test("backend-ai mati/error: callAI mengembalikan null agar fallback berjalan", async () => {
  const down = await callAI("/ai/forecast/ingredients", {}, 4000, {
    enabled: true,
    baseUrl: "http://backend-ai:8000",
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(down, null);

  const err = await callAI("/ai/chat", { message: "halo" }, 4000, {
    enabled: true,
    baseUrl: "http://backend-ai:8000",
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  assert.equal(err, null);
});
