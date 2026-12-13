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

  const memberMatch = text.match(/(?:ILMORA-MEMBER:)?((?:ILM|AUR)-\d+)/i);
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
