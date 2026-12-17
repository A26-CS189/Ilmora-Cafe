import { randomInt } from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa karakter mirip (0/O, 1/I)
const part = (n) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
// Awalan kode mengikuti sumber voucher (sesuai frontend): ILM-CAT-XXXX, ILM-WHL-XXXX, ILM-BP3-XXXX
const PREFIX = { redeem: "CAT", roulette: "WHL", battle_pass: "BP", promo: "PRM" };

// Buat voucher untuk member. Panggil di dalam withTx().
export async function issueVoucher(client, { memberId, label, value = null, source, days, level = "" }) {
  for (let i = 0; i < 5; i++) {
    const code = `ILM-${PREFIX[source]}${level}-${part(4)}`;
    const { rows } = await client.query(
      `INSERT INTO vouchers (code, label, value, member_id, source, expires_at)
       VALUES ($1,$2,$3,$4,$5, NOW() + make_interval(days => $6::int))
       ON CONFLICT (code) DO NOTHING
       RETURNING id, code, label, value, source, expires_at`,
      [code, label, value, memberId, source, days]
    );
    if (rows[0]) return rows[0];
  }
  throw new Error("Gagal membuat kode voucher");
}

// Terima kode polos, "ILMORA-VOUCHER:<KODE>", atau hasil scan QR lain
export function parseVoucherCode(raw) {
  const text = String(raw || "").trim();
  const m = text.match(/ILMORA-VOUCHER:([A-Za-z0-9-]+)/i);
  return (m ? m[1] : text).toUpperCase();
}
