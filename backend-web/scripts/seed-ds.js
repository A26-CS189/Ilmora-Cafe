// Seed data DS Ilmora Cafe ke PostgreSQL.
//
// Sumber (folder data/ tim DS, atau $DATA_DIR):
//   menu_master_ilmora.csv                          -> menu_items
//   Daftar Bahan dan Resep Ilmora-Master_Bahan.csv  -> ingredients
//   Daftar Bahan dan Resep Ilmora-Resep_Per_Menu.csv-> recipes (BOM)
//   daftar_order.csv + detail_order.csv             -> transactions,
//      transaction_items, dan stock_movements 'out' per bahan per order
//      (qty order x BOM), sehingga v_ds_ingredient_usage_daily terisi
//      riwayat pemakaian untuk forecast F-09.
//
// Data order adalah data SINTETIS tim DS (1 Agu 2026-31 Mei 2027), bukan
// transaksi operasional asli kafe. current_stock bahan yang baru dibuat
// adalah stok DUMMY turunan laju pemakaian rata-rata (mengikuti
// backend-ai/app/services/ingredients.py), bukan stok asli; stok bahan
// yang sudah ada tidak ditimpa.
//
// Idempotent: menu/bahan dicocokkan per nama (case-insensitive), resep
// ON CONFLICT DO NOTHING, dan riwayat order hanya dimasukkan sekali —
// penandanya transaksi milik user sistem seed + stock_movements
// ber-reference 'seed-ds:order:%'. Seluruh penulisan dalam satu transaksi.
//
// Jalankan:
//   docker compose exec backend-web node scripts/seed-ds.js
//   # atau lokal dari backend-web/ dengan DATABASE_URL terisi:
//   node scripts/seed-ds.js

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
// backend-web/.env lalu .env root repo; variabel yang sudah ada di environment
// (mis. dari docker-compose) tidak ditimpa dotenv.
dotenv.config({ path: path.join(scriptDir, "..", ".env") });
dotenv.config({ path: path.join(scriptDir, "..", "..", ".env") });

const FILES = {
  menu: "menu_master_ilmora.csv",
  masterBahan: "Daftar Bahan dan Resep Ilmora-Master_Bahan.csv",
  resep: "Daftar Bahan dan Resep Ilmora-Resep_Per_Menu.csv",
  daftarOrder: "daftar_order.csv",
  detailOrder: "detail_order.csv",
};

const SEED_USER_EMAIL = "seed-ds@ilmora.local";

// Target stok dummy dalam hari pemakaian rata-rata, sama dengan
// DUMMY_STOCK_DAYS di backend-ai/app/services/ingredients.py.
const DUMMY_STOCK_DAYS = {
  "es-batu": 1.0, // kritis
  "susu-segar": 1.5, // kritis
  "biji-kopi": 2.0, // kritis (batas <=2 hari)
  "sirup-gula-aren": 4.0, // warning
  "teh-melati-kering": 5.0, // warning
  "bubuk-matcha": 6.0, // warning
  "puree-alpukat": 7.0, // warning (batas <=7 hari)
};
const DUMMY_STOCK_DAYS_DEFAULT = 14.0; // aman

function resolveDataDir() {
  const candidates = [
    process.env.DATA_DIR,
    path.join(scriptDir, "..", "..", "data"), // repo/data (lokal)
    path.join(process.cwd(), "..", "data"), // dijalankan dari backend/
    path.join(process.cwd(), "data"), // dijalankan dari root repo
    "/data", // mount docker-compose
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, FILES.menu))) return dir;
  }
  throw new Error(
    `Folder data DS tidak ditemukan (dicari: ${candidates.join(", ")}). ` +
      "Set DATA_DIR ke folder berisi CSV DS."
  );
}

// Parser CSV minimal RFC 4180: field ber-kutip, koma/newline di dalam
// kutip, kutip ganda sebagai escape, BOM UTF-8, CRLF.
function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim() !== ""));
  return body.map((r) =>
    Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()]))
  );
}

function readCsv(dataDir, file, requiredCols) {
  const rows = parseCsv(fs.readFileSync(path.join(dataDir, file), "utf8"));
  if (rows.length === 0) throw new Error(`${file}: tidak ada baris data`);
  for (const col of requiredCols) {
    if (!(col in rows[0])) throw new Error(`${file}: kolom '${col}' tidak ada`);
  }
  return rows;
}

const slugify = (name) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const normName = (name) => name.trim().toLowerCase();
const toNumber = (raw, label) => {
  const n = Number(String(raw).replace(/[^0-9.-]/g, ""));
  if (!Number.isFinite(n)) throw new Error(`Angka tidak valid untuk ${label}: '${raw}'`);
  return n;
};
const round3 = (n) => Math.round(n * 1000) / 1000;

// Format tanggal DS: m/d/Y H:M (mis. 8/1/2026 12:18 = 1 Agustus 2026).
// Jam dianggap waktu kafe (WIB, UTC+7) agar tanggal harian tidak bergeser.
function parseOrderDate(raw) {
  const m = String(raw).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!m) throw new Error(`Format Tgl Order tidak dikenal: '${raw}'`);
  const [, month, day, year, hour, minute] = m;
  const pad = (v) => String(v).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${minute}:00+07:00`;
}

// INSERT multi-baris berchunk; mengembalikan total rowCount.
async function bulkInsert(client, table, columns, rows, suffix = "") {
  let inserted = 0;
  const chunkSize = 500;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = [];
    const placeholders = chunk.map((row, r) => {
      values.push(...row);
      const base = r * columns.length;
      return `(${columns.map((_, c) => `$${base + c + 1}`).join(", ")})`;
    });
    const res = await client.query(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${placeholders.join(", ")} ${suffix}`,
      values
    );
    inserted += res.rowCount;
  }
  return inserted;
}

async function main() {
  const dataDir = resolveDataDir();
  const menuRows = readCsv(dataDir, FILES.menu, [
    "Kategori",
    "Nama Menu Lengkap",
    "Harga (Rp)",
  ]);
  const bahanRows = readCsv(dataDir, FILES.masterBahan, ["Nama_Bahan", "Satuan_Standar"]);
  const resepRows = readCsv(dataDir, FILES.resep, [
    "Nama_Menu",
    "Bahan_Master",
    "Qty_per_Porsi",
  ]);
  const daftarRows = readCsv(dataDir, FILES.daftarOrder, [
    "No. Order",
    "Tgl Order",
    "Total (Rp)",
  ]);
  const detailRows = readCsv(dataDir, FILES.detailOrder, [
    "No. Order",
    "Tgl Order",
    "Nama Menu Lengkap",
    "Qty",
    "Harga Satuan (Rp)",
    "Subtotal Menu (Rp)",
  ]);

  // --- Susun struktur dari CSV (sebelum menyentuh DB) ---
  const skipped = [];
  const menuByName = new Map(); // normName -> {name, category, price}
  for (const r of menuRows) {
    menuByName.set(normName(r["Nama Menu Lengkap"]), {
      name: r["Nama Menu Lengkap"],
      category: r["Kategori"],
      price: toNumber(r["Harga (Rp)"], `harga ${r["Nama Menu Lengkap"]}`),
    });
  }
  const bahanByName = new Map(); // normName -> {name, unit}
  for (const r of bahanRows) {
    bahanByName.set(normName(r["Nama_Bahan"]), {
      name: r["Nama_Bahan"],
      unit: r["Satuan_Standar"],
    });
  }
  // BOM per menu: normMenu -> [{bahan: normBahan, qty}]
  const bomByMenu = new Map();
  for (const r of resepRows) {
    const menuKey = normName(r["Nama_Menu"]);
    const bahanKey = normName(r["Bahan_Master"]);
    if (!menuByName.has(menuKey) || !bahanByName.has(bahanKey)) {
      skipped.push(`resep ${r["Nama_Menu"]} / ${r["Bahan_Master"]}: menu/bahan tidak ada di master`);
      continue;
    }
    if (!bomByMenu.has(menuKey)) bomByMenu.set(menuKey, []);
    bomByMenu.get(menuKey).push({
      bahan: bahanKey,
      qty: toNumber(r["Qty_per_Porsi"], `qty resep ${r["Nama_Menu"]}`),
    });
  }

  // Order: daftar_order sumber total+tanggal, detail_order sumber item.
  const orders = new Map(); // noOrder -> {no, createdAt, total, items: Map}
  for (const r of daftarRows) {
    orders.set(r["No. Order"], {
      no: r["No. Order"],
      createdAt: parseOrderDate(r["Tgl Order"]),
      total: toNumber(r["Total (Rp)"], `total order ${r["No. Order"]}`),
      items: new Map(),
    });
  }
  const usageByBahan = new Map(); // normBahan -> total qty terpakai
  let minDate = null;
  let maxDate = null;
  for (const r of detailRows) {
    const menuKey = normName(r["Nama Menu Lengkap"]);
    if (!menuByName.has(menuKey)) {
      skipped.push(`detail order ${r["No. Order"]}: menu '${r["Nama Menu Lengkap"]}' tidak ada di menu_master`);
      continue;
    }
    let order = orders.get(r["No. Order"]);
    if (!order) {
      order = {
        no: r["No. Order"],
        createdAt: parseOrderDate(r["Tgl Order"]),
        total: 0,
        items: new Map(),
      };
      orders.set(order.no, order);
      skipped.push(`order ${order.no}: tidak ada di daftar_order, total dihitung dari detail`);
    }
    const qty = toNumber(r["Qty"], `qty order ${r["No. Order"]}`);
    const unitPrice = toNumber(r["Harga Satuan (Rp)"], `harga order ${r["No. Order"]}`);
    const prev = order.items.get(menuKey);
    if (prev) prev.qty += qty;
    else order.items.set(menuKey, { menu: menuKey, qty, unitPrice });
    for (const bom of bomByMenu.get(menuKey) ?? []) {
      usageByBahan.set(bom.bahan, (usageByBahan.get(bom.bahan) ?? 0) + qty * bom.qty);
    }
  }
  const orderList = [];
  for (const order of orders.values()) {
    if (order.items.size === 0) {
      skipped.push(`order ${order.no}: tidak punya item detail, dilewati`);
      continue;
    }
    const itemsTotal = [...order.items.values()].reduce(
      (sum, it) => sum + it.qty * it.unitPrice,
      0
    );
    if (order.total === 0) order.total = itemsTotal;
    else if (Math.abs(order.total - itemsTotal) > 0.01) {
      skipped.push(
        `order ${order.no}: total daftar (${order.total}) != jumlah detail (${itemsTotal}), memakai total daftar`
      );
    }
    orderList.push(order);
    if (!minDate || order.createdAt < minDate) minDate = order.createdAt;
    if (!maxDate || order.createdAt > maxDate) maxDate = order.createdAt;
  }
  orderList.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const spanDays =
    Math.round((Date.parse(maxDate) - Date.parse(minDate)) / 86400000) + 1;

  // --- Tulis ke DB dalam satu transaksi ---
  const connectionString =
    process.env.DATABASE_URL ||
    (process.env.POSTGRES_USER
      ? `postgres://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD ?? ""}` +
        `@localhost:${process.env.POSTGRES_PORT ?? 5432}/${process.env.POSTGRES_DB ?? "ilmora_cafe"}`
      : null);
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL belum terisi. Jalankan lewat `docker compose exec backend node scripts/seed-ds.js` " +
        "atau isi DATABASE_URL di backend/.env."
    );
  }
  const client = new pg.Client({ connectionString });
  await client.connect();
  const summary = {
    menuInserted: 0,
    menuReused: 0,
    bahanInserted: 0,
    bahanReused: 0,
    resepInserted: 0,
    resepSkipped: 0,
    ordersInserted: 0,
    itemsInserted: 0,
    movementsInserted: 0,
    historySkipped: false,
  };
  try {
    await client.query("BEGIN");
    // Cegah dua proses seed berjalan bersamaan.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ilmora-seed-ds'))");

    // User sistem sebagai cashier_id transaksi historis (kolom NOT NULL).
    // is_active=false dan password_hash bukan hash bcrypt valid, jadi
    // akun ini tidak bisa dipakai login.
    const seedUser = await client.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ('Seed DS (sistem)', $1, '!seed-ds-tidak-bisa-login', 'kasir', FALSE)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id`,
      [SEED_USER_EMAIL]
    );
    const seedUserId = seedUser.rows[0].id;

    // Bahan: cocokkan nama case-insensitive agar 'Biji kopi' DS memakai
    // baris 'Biji Kopi' dari seed.sql bila sudah ada, bukan duplikat.
    const bahanIdByKey = new Map();
    for (const [key, bahan] of bahanByName) {
      const existing = await client.query(
        "SELECT id FROM ingredients WHERE LOWER(name) = $1 ORDER BY id LIMIT 1",
        [key]
      );
      if (existing.rows[0]) {
        bahanIdByKey.set(key, existing.rows[0].id);
        summary.bahanReused++;
        continue;
      }
      const dailyAvg = (usageByBahan.get(key) ?? 0) / spanDays;
      const targetDays =
        DUMMY_STOCK_DAYS[slugify(bahan.name)] ?? DUMMY_STOCK_DAYS_DEFAULT;
      const dummyStock = round3(dailyAvg * targetDays);
      const ins = await client.query(
        `INSERT INTO ingredients (name, unit, current_stock, min_stock, cost_per_unit)
         VALUES ($1, $2, $3, $4, 0) RETURNING id`,
        [bahan.name, bahan.unit, dummyStock, round3(dailyAvg * 2)]
      );
      bahanIdByKey.set(key, ins.rows[0].id);
      summary.bahanInserted++;
      // Jejak audit stok dummy; type 'adjust' tidak dihitung sebagai
      // pemakaian di v_ds_ingredient_usage_daily.
      await client.query(
        `INSERT INTO stock_movements (ingredient_id, type, qty, reference, note, created_by, created_at)
         VALUES ($1, 'adjust', $2, 'seed-ds:stok-awal-dummy', $3, $4, $5)`,
        [
          ins.rows[0].id,
          dummyStock,
          `Stok awal DUMMY seed DS (${targetDays} hari pemakaian rata-rata), bukan stok asli kafe`,
          seedUserId,
          maxDate,
        ]
      );
    }


// Foto menu tambahan dari data DS: pakai aset menu sejenis yang sudah ada
// di frontend/public/images agar katalog tidak menampilkan gambar rusak.
const MENU_IMAGE = {
  "es kopi susu": "/images/hero-kopisusu.jpg",
  "kopi susu aren": "/images/hero-kopisusu.jpg",
  "kopi susu caramel": "/images/menu-caramel.jpg",
  "kopi susu matcha": "/images/menu-greentea.jpg",
  "kopi susu avocado": "/images/hero-ani-avo.jpg",
  "kopi susu mocha": "/images/menu-card-choco.jpg",
  "kopi susu hazelnut": "/images/menu-hazelnut.jpg",
  "avocado (ice blend)": "/images/menu-avocado.jpg",
  "butter croissant (4 pcs)": "/images/menu-card-butter.jpg",
};
    // Menu
    const menuIdByKey = new Map();
    for (const [key, menu] of menuByName) {
      const existing = await client.query(
        "SELECT id FROM menu_items WHERE LOWER(name) = $1 ORDER BY id LIMIT 1",
        [key]
      );
      if (existing.rows[0]) {
        if (MENU_IMAGE[key]) await client.query(
          "UPDATE menu_items SET image_url = $2 WHERE id = $1 AND (image_url IS NULL OR image_url = '')",
          [existing.rows[0].id, MENU_IMAGE[key]]);
        menuIdByKey.set(key, existing.rows[0].id);
        summary.menuReused++;
        continue;
      }
      const ins = await client.query(
        "INSERT INTO menu_items (name, category, price, image_url) VALUES ($1, $2, $3, $4) RETURNING id",
        [menu.name, menu.category, menu.price, MENU_IMAGE[key] || null]
      );
      menuIdByKey.set(key, ins.rows[0].id);
      summary.menuInserted++;
    }

    // Resep (BOM); qty yang sudah ada tidak ditimpa.
    const resepRowsDb = [];
    for (const [menuKey, bomList] of bomByMenu) {
      for (const bom of bomList) {
        resepRowsDb.push([menuIdByKey.get(menuKey), bahanIdByKey.get(bom.bahan), bom.qty]);
      }
    }
    summary.resepInserted = await bulkInsert(
      client,
      "recipes",
      ["menu_item_id", "ingredient_id", "qty_per_serving"],
      resepRowsDb,
      "ON CONFLICT (menu_item_id, ingredient_id) DO NOTHING"
    );
    summary.resepSkipped = resepRowsDb.length - summary.resepInserted;

    // Riwayat order: sekali saja.
    const marker = await client.query(
      `SELECT
         (SELECT COUNT(*)::int FROM transactions WHERE cashier_id = $1) AS trx,
         (SELECT COUNT(*)::int FROM stock_movements
           WHERE reference LIKE 'seed-ds:order:%') AS movements`,
      [seedUserId]
    );
    if (marker.rows[0].trx > 0 || marker.rows[0].movements > 0) {
      summary.historySkipped = true;
      console.log(
        `Riwayat order sudah pernah di-seed (${marker.rows[0].trx} transaksi, ` +
          `${marker.rows[0].movements} stock_movements seed-ds) — dilewati.`
      );
    } else {
      const itemRowsDb = [];
      const movementRowsDb = [];
      for (const order of orderList) {
        // member_id NULL: nama pemesan di CSV hanya nama depan sintetis,
        // tidak dibuatkan akun member. payment default 'cash' (tidak ada
        // data metode pembayaran di CSV), poin/XP 0.
        const trx = await client.query(
          `INSERT INTO transactions (member_id, cashier_id, total, payment, points_earned, xp_earned, created_at)
           VALUES (NULL, $1, $2, 'cash', 0, 0, $3) RETURNING id`,
          [seedUserId, order.total, order.createdAt]
        );
        const trxId = trx.rows[0].id;
        summary.ordersInserted++;
        const usageThisOrder = new Map(); // bahanKey -> qty
        for (const item of order.items.values()) {
          itemRowsDb.push([trxId, menuIdByKey.get(item.menu), item.qty, item.unitPrice]);
          for (const bom of bomByMenu.get(item.menu) ?? []) {
            usageThisOrder.set(
              bom.bahan,
              (usageThisOrder.get(bom.bahan) ?? 0) + item.qty * bom.qty
            );
          }
        }
        for (const [bahanKey, qty] of usageThisOrder) {
          movementRowsDb.push([
            bahanIdByKey.get(bahanKey),
            "out",
            -round3(qty),
            `seed-ds:order:${order.no}`,
            `Pemakaian bahan order sintetis DS ${order.no}`,
            seedUserId,
            order.createdAt,
          ]);
        }
      }
      summary.itemsInserted = await bulkInsert(
        client,
        "transaction_items",
        ["transaction_id", "menu_item_id", "qty", "unit_price"],
        itemRowsDb
      );
      summary.movementsInserted = await bulkInsert(
        client,
        "stock_movements",
        ["ingredient_id", "type", "qty", "reference", "note", "created_by", "created_at"],
        movementRowsDb
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }

  console.log(`Seed DS selesai dari ${dataDir}`);
  console.log(
    `  menu: ${summary.menuInserted} baru, ${summary.menuReused} sudah ada (dari ${menuByName.size})`
  );
  console.log(
    `  bahan: ${summary.bahanInserted} baru (stok awal DUMMY), ${summary.bahanReused} sudah ada (dari ${bahanByName.size})`
  );
  console.log(
    `  resep: ${summary.resepInserted} baru, ${summary.resepSkipped} sudah ada`
  );
  if (!summary.historySkipped) {
    console.log(
      `  order sintetis: ${summary.ordersInserted} transaksi, ${summary.itemsInserted} item, ` +
        `${summary.movementsInserted} stock_movements out`
    );
    console.log(`  rentang tanggal order: ${minDate.slice(0, 10)} s.d. ${maxDate.slice(0, 10)}`);
  }
  if (skipped.length > 0) {
    console.log(`  catatan/dilewati (${skipped.length}):`);
    for (const s of skipped.slice(0, 20)) console.log(`    - ${s}`);
    if (skipped.length > 20) console.log(`    - ... dan ${skipped.length - 20} lainnya`);
  }
}

main().catch((err) => {
  console.error(`Seed DS gagal: ${err.message}`);
  process.exitCode = 1;
});
