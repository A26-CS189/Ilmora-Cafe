import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function fmtIDR(value) {
  return "Rp " + new Intl.NumberFormat("id-ID").format(Number(value) || 0);
}

export function fmtNumber(value) {
  return new Intl.NumberFormat("id-ID").format(Number(value) || 0);
}

export function fmtDate(ts) {
  if (!ts) return "-";
  return new Date(ts).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

export function fmtDateTime(ts) {
  if (!ts) return "-";
  const d = new Date(ts);
  const date = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  const time = d
    .toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    .replace(":", ".");
  return `${date} · ${time}`;
}

export const TIER_ORDER = ["Bronze", "Silver", "Gold", "Platinum"];

export const TIER_THRESHOLDS = {
  Bronze: 0,
  Silver: 1000,
  Gold: 2500,
  Platinum: 5000
};

export function tierFromXp(xp) {
  const n = Number(xp) || 0;
  if (n >= TIER_THRESHOLDS.Platinum) return "Platinum";
  if (n >= TIER_THRESHOLDS.Gold) return "Gold";
  if (n >= TIER_THRESHOLDS.Silver) return "Silver";
  return "Bronze";
}

export function tierBadgeVariant(tier) {
  switch (tier) {
    case "Platinum":
      return "primary";
    case "Gold":
      return "cream";
    case "Silver":
      return "secondary";
    default:
      return "outline";
  }
}

export function isVoucherExpired(voucher) {
  if (!voucher || voucher.used) return false;
  return Date.now() > new Date(voucher.expiresAt).getTime();
}

export function parseIlmoraQR(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;

  const voucherMatch = text.match(/ILMORA-VOUCHER:([A-Za-z0-9-]+)/i);
  if (voucherMatch) {
    return { type: "voucher", code: voucherMatch[1].toUpperCase() };
  }

  const memberMatch = text.match(/^(?:ILMORA-MEMBER:)?((?:ILM|AUR)-\d+)$/i);
  if (memberMatch) {
    return { type: "member", code: memberMatch[1].toUpperCase() };
  }

  if (/^ILM-[A-Z0-9-]+$/i.test(text)) {
    return { type: "voucher", code: text.toUpperCase() };
  }

  return { type: "raw", code: text };
}

export function uid(prefix = "id") {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function maskName(name = "") {
  const trimmed = String(name || "").trim();
  if (!trimmed) return "M***";

  return trimmed
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2) return word[0] + "*";
      return word[0] + "*".repeat(word.length - 2) + word[word.length - 1];
    })
    .join(" ");
}

/**
 * Format nama member di Papan Peringkat berdasarkan status autentikasi proyek.
 * - Guest / belum login: seluruh kata pada nama disamarkan (contoh: "Rizky Ramadhan" -> "R***y R******n").
 * - Sudah login: nama sendiri tampil utuh, member lain tetap disamarkan untuk privasi.
 */
export function formatLeaderboardName(name, { isAuthenticated = false, isSelf = false } = {}) {
  if (!isAuthenticated) return maskName(name);
  return isSelf ? String(name || "").trim() : maskName(name);
}

export const PURCHASE_UNIT_OPTIONS = [
  { value: "liter", label: "Liter (L)", defaultBaseUnit: "ml", defaultFactor: 1000, forecastUnit: "L" },
  { value: "kg", label: "Kilogram (kg)", defaultBaseUnit: "gram", defaultFactor: 1000, forecastUnit: "kg" },
  { value: "pack", label: "Pack", defaultBaseUnit: "pcs", defaultFactor: 10, forecastUnit: "pack" },
  { value: "pcs", label: "Pcs", defaultBaseUnit: "pcs", defaultFactor: 1, forecastUnit: "pcs" }
];

export const BASE_UNIT_OPTIONS = [
  { value: "ml", label: "Mililiter (ml)" },
  { value: "gram", label: "Gram (g)" },
  { value: "pcs", label: "Pcs" }
];

export function getDefaultConversion(purchaseUnit, baseUnit) {
  if (purchaseUnit === "liter" && baseUnit === "ml") return 1000;
  if (purchaseUnit === "kg" && baseUnit === "gram") return 1000;
  if (purchaseUnit === "pcs" && baseUnit === "pcs") return 1;
  if (purchaseUnit === "pack" && baseUnit === "ml") return 1000;
  if (purchaseUnit === "pack" && baseUnit === "gram") return 500;
  if (purchaseUnit === "pack" && baseUnit === "pcs") return 10;
  return 1;
}

export function convertToBaseUnit(amount, factor = 1) {
  const qty = Number(amount) || 0;
  const mult = Math.max(1, Number(factor) || 1);
  return Math.round(qty * mult * 100) / 100;
}

export function formatBaseQuantity(amount, baseUnit = "ml") {
  const n = Number(amount) || 0;
  const formatted = Number.isInteger(n)
    ? fmtNumber(n)
    : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(n);
  return `${formatted} ${baseUnit}`;
}

export function formatIngredientEquivalent(stockBase, ingredient) {
  const baseUnit = ingredient?.baseUnit || ingredient?.unit || "pcs";
  const purchaseUnit = ingredient?.purchaseUnit || ingredient?.unit || baseUnit;
  const factor = Math.max(1, Number(ingredient?.conversionFactor) || 1);
  const baseQty = Number(stockBase) || 0;

  if (factor <= 1 && purchaseUnit === baseUnit) {
    return formatBaseQuantity(baseQty, baseUnit);
  }

  const eq = baseQty / factor;
  const eqFormatted = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(eq);
  return `${eqFormatted} ${purchaseUnit}`;
}

export function getIngredientStockStatus(ingredient) {
  const stock = Number(ingredient?.stockBase ?? 0);
  const minStock = Number(ingredient?.minStockBase ?? 0);
  if (stock <= 0) return { code: "OUT", label: "Habis", variant: "danger" };
  if (minStock > 0 && stock <= minStock) return { code: "LOW", label: "Menipis", variant: "warning" };
  return { code: "OK", label: "Aman", variant: "success" };
}

export function calculateRecipeNeeds(cartItems = [], menus = []) {
  const neededByIngredient = {};
  for (const item of cartItems) {
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    const menuRef = menus.find((m) => m.id === item.id);
    const recipe = Array.isArray(item.recipe) ? item.recipe : menuRef?.recipe || [];
    for (const comp of recipe) {
      if (!comp?.ingredientId) continue;
      const perServing = Number(comp.amount) || 0;
      if (perServing <= 0) continue;
      neededByIngredient[comp.ingredientId] =
        (neededByIngredient[comp.ingredientId] || 0) + perServing * qty;
    }
  }
  return neededByIngredient;
}

export function getMenuMaxPortions(menu, ingredients = []) {
  const recipe = Array.isArray(menu?.recipe) ? menu.recipe : [];
  if (recipe.length === 0) return null;

  let minPortions = Infinity;
  let hasLowIngredient = false;
  for (const comp of recipe) {
    const perServing = Number(comp.amount) || 0;
    if (perServing <= 0) continue;
    const ing = ingredients.find((i) => i.id === comp.ingredientId);
    if (!ing) {
      minPortions = 0;
      continue;
    }
    const available = Number(ing.stockBase ?? 0);
    const portions = Math.floor(available / perServing);
    if (portions < minPortions) minPortions = portions;
    const minStock = Number(ing.minStockBase ?? 0);
    if (available > 0 && minStock > 0 && available <= minStock) {
      hasLowIngredient = true;
    }
  }
  if (minPortions === Infinity) return null;
  return { maxPortions: minPortions, hasLowIngredient };
}

export function getLocalDateString(ts = Date.now()) {
  const d = new Date(ts);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const OPNAME_REASON_OPTIONS = [
  "Tumpah / Salah Takar",
  "Reject / Kadaluarsa",
  "Salah Input Resep",
  "Belum Tercatat",
  "Lainnya"
];
