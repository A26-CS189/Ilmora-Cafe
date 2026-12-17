import { pool } from "../db.js";

// Error terstruktur: status HTTP + kode mesin (mis. INSUFFICIENT_POINTS) + pesan untuk pengguna
export class HttpError extends Error {
  constructor(status, message, code, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Bungkus handler async agar error otomatis diteruskan ke error handler
export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Jalankan beberapa query dalam satu transaksi database (atomik)
export async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
