import { test } from "node:test";
import assert from "node:assert/strict";
import { voucherDiscount } from "../src/lib/transactions.js";

test("voucher 50% maks Rp 25rb: subtotal 25.000 memotong 12.500", () => {
  const v = { label: "Voucher Diskon 50% (Maks. Rp 25rb)", value: null };
  assert.equal(voucherDiscount(v, 25000, []), 12500);
});

test("voucher 50% maks Rp 25rb: subtotal besar mentok 25.000", () => {
  const v = { label: "Voucher Diskon 50% (Maks. Rp 25rb)", value: null };
  assert.equal(voucherDiscount(v, 200000, []), 25000);
});

test("voucher rupiah singkatan rb terbaca ribuan", () => {
  assert.equal(voucherDiscount({ label: "Diskon Rp10rb", value: null }, 25000, []), 10000);
});
