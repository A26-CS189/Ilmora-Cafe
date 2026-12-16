import pg from "pg";
import "dotenv/config";

// NUMERIC (harga, total, stok) dikembalikan sebagai angka, bukan teks "25000.00"
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export const query = (text, params) => pool.query(text, params);
