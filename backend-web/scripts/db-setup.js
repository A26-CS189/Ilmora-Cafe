// Menyiapkan database dengan satu perintah (tanpa psql):
//   node scripts/db-setup.js
// Urutan: schema.sql (hanya jika tabel belum ada) -> patch-ds-view -> seed -> migrate-002 -> seed-002 -> migrate-003
// Semua langkah aman dijalankan berulang kali.
import "dotenv/config";
import fs from "fs";
import pg from "pg";
import { fileURLToPath } from "url";

const read = (f) => fs.readFileSync(fileURLToPath(new URL(`../sql/${f}`, import.meta.url)), "utf8");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function run(file) {
  try {
    await client.query(read(file));
    console.log("OK   ", file);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("GAGAL", file, "->", e.message);
    process.exitCode = 1;
    throw e;
  }
}

try {
  await client.connect();
  const exists = (await client.query("SELECT to_regclass('public.users') AS t")).rows[0].t;
  if (!exists) await run("schema.sql");
  for (const f of ["patch-ds-view.sql", "seed.sql", "migrate-002.sql", "seed-002.sql", "migrate-003.sql", "migrate-004.sql", "migrate-005.sql", "migrate-006.sql"]) await run(f);
  console.log("\nSelesai. Database siap dipakai.");
} catch {
  /* pesan error sudah dicetak */
} finally {
  await client.end();
}
