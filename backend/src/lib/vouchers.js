import { randomInt } from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa karakter yang mirip (0/O, 1/I)
const part = (n) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

// Buat voucher untuk member. Panggil di dalam withTx().
// source: 'redeem' | 'roulette' | 'battle_pass' | 'promo'
export async function issueVoucher(client, { memberId, label, value = null, source, days }) {
  for (let i = 0; i < 5; i++) {
    const code = `ILM-${part(4)}-${part(4)}`;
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
