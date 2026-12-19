// Uji fungsional otomatis (black box) sesuai skenario Project Plan.
// Jalankan setelah server menyala:   node scripts/smoke-test.mjs   (BASE_URL default http://localhost:3000)
// Hasil tercetak sebagai tabel; kolom "Hasil" dapat disalin ke Tabel Pengujian laporan.
import "dotenv/config";
import { pool } from "../src/db.js";

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
const results = [];
let section = "";

async function api(method, path, { token, body, key } = {}) {
  let res;
  // Permintaan GET diulang bila koneksi terputus (idempoten); POST/PATCH tidak diulang agar tidak ganda
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(BASE + path, {
        method,
        headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...(key && { "x-api-key": key }) },
        body: body ? JSON.stringify(body) : undefined,
      });
      break;
    } catch (e) {
      if (method !== "GET" || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: json.success === true, data: json.data, err: json.error, meta: json.meta, json };
}
const check = (no, scenario, cond, detail = "") => results.push({ no, scenario, pass: !!cond, detail });
const login = async (email, password) => (await api("POST", "/api/auth/login", { body: { email, password } })).data?.token;
const stamp = Date.now().toString(36);
const newMember = async (label) => {
  const r = await api("POST", "/api/auth/register", { body: { name: `Uji ${label} ${stamp}`, email: `uji.${label}.${stamp}@mail.test`, password: "rahasia123" } });
  return { token: r.data?.token, code: r.data?.user?.member_code, res: r };
};

const admin = await login("admin@ilmora.id", "admin123");
const kasir = await login("kasir@ilmora.id", "kasir123");
if (!admin || !kasir) { console.error("Login akun demo gagal. Jalankan: npm run db:setup"); process.exit(1); }
const kopiSusu = (await api("GET", "/api/menu")).data.find((m) => m.name === "Kopi Susu");
const pastry = (await api("GET", "/api/menu")).data.find((m) => m.category === "pastry");

// ---------- 1. AUTENTIKASI ----------
const A = await newMember("a");
check("1a", "Registrasi member dengan data valid", A.res.status === 201 && A.token && /^ILM-\d+$/.test(A.code), `status ${A.res.status}, kode ${A.code}`);
check("1b", "Registrasi: email format salah ditolak (400)", (await api("POST", "/api/auth/register", { body: { name: "X Y", email: "bukan-email", password: "123456" } })).status === 400);
check("1c", "Registrasi: field kosong ditolak (400)", (await api("POST", "/api/auth/register", { body: {} })).status === 400);
check("1d", "Registrasi: email dobel ditolak (409)", (await api("POST", "/api/auth/register", { body: { name: "Uji A", email: `uji.a.${stamp}@mail.test`, password: "rahasia123" } })).status === 409);
check("1e", "Login valid mengembalikan token", !!(await login(`uji.a.${stamp}@mail.test`, "rahasia123")));
check("1f", "Login: kata sandi salah ditolak (401)", (await api("POST", "/api/auth/login", { body: { email: `uji.a.${stamp}@mail.test`, password: "salah" } })).status === 401);
check("1g", "RBAC: member mengakses endpoint admin ditolak (403)", (await api("GET", "/api/admin/members", { token: A.token })).status === 403);
check("1h", "RBAC: kasir mengakses endpoint admin ditolak (403)", (await api("GET", "/api/admin/staff", { token: kasir })).status === 403);
check("1i", "Tanpa token ditolak (401)", (await api("GET", "/api/me/dashboard")).status === 401);

// ---------- 2. ID MEMBER & PROFIL ----------
const dash = await api("GET", "/api/me/dashboard", { token: A.token });
check("2a", "Dashboard menampilkan ID member, tier, dan bonus poin awal", dash.data?.profile?.member_code === A.code && dash.data.profile.points === 100 && dash.data.profile.tier === "Bronze", `poin ${dash.data?.profile?.points}`);
const prof = await api("PATCH", "/api/me/profile", { token: A.token, body: { name: "Uji A Baru", phone: "0812-1111-2222" } });
check("2b", "Member memperbarui profil", prof.ok && prof.data.name === "Uji A Baru");
check("2c", "Profil: nama kosong ditolak (400)", (await api("PATCH", "/api/me/profile", { token: A.token, body: { name: "" } })).status === 400);

// ---------- 3. SIMULASI TRANSAKSI & POIN/XP ----------
check("3a", "Kasir mencari member lewat ID", (await api("GET", `/api/kasir/members/lookup?q=${A.code}`, { token: kasir })).data?.member_code === A.code);
check("3b", "Kasir mencari member lewat hasil scan QR (ILMORA-MEMBER:...)", (await api("GET", `/api/kasir/members/lookup?q=ILMORA-MEMBER:${A.code}`, { token: kasir })).data?.member_code === A.code);
const t1 = await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: A.code, payment: "qris", custom_amount: 50000 } });
check("3c", "Transaksi Rp50.000 menambah 50 poin dan 100 XP", t1.status === 201 && t1.data.points_earned === 50 && t1.data.xp_earned === 100 && /^TRX-\d{6}-\d+$/.test(t1.data.receipt_no), `poin ${t1.data?.points_earned}, XP ${t1.data?.xp_earned}, struk ${t1.data?.receipt_no}`);
check("3d", "Transaksi: nominal negatif ditolak (400)", (await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: A.code, custom_amount: -5000 } })).status === 400);
check("3e", "Transaksi: tanpa menu dan tanpa nominal ditolak (400)", (await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: A.code } })).status === 400);
check("3f", "Transaksi: ID member tidak ditemukan (404)", (await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: "ILM-99999", custom_amount: 10000 } })).status === 404);
const tg = await api("POST", "/api/kasir/transactions", { token: kasir, body: { custom_amount: 20000 } });
check("3g", "Transaksi Non-Member tidak menambah poin/XP", tg.status === 201 && tg.data.points_earned === 0 && tg.data.is_guest === true);
const t2 = await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: A.code, items: [{ menu_item_id: kopiSusu.id, qty: 2 }] } });
check("3h", "Transaksi lewat keranjang menu: harga diambil dari database (2 × Kopi Susu)", t2.status === 201 && t2.data.total === 2 * Number(kopiSusu.price), `total ${t2.data?.total}`);
const hist = await api("GET", "/api/me/transactions", { token: A.token });
check("3i", "Transaksi tampil di riwayat member", hist.ok && hist.data.length === 2 && hist.data[0].receipt_no === t2.data.receipt_no);
const d2 = await api("GET", "/api/me/dashboard", { token: A.token });
check("3j", "Saldo poin dan XP bertambah sesuai aturan", d2.data.profile.points === 100 + 50 + 50 + t2.data.bonus_points && d2.data.profile.xp === 200, `poin ${d2.data.profile.points}, XP ${d2.data.profile.xp}`);
const cashierHistory = await api("GET", "/api/kasir/transactions?source=pos&limit=8", { token: kasir });
check("3k", "Struk terbaru tercantum di riwayat POS", cashierHistory.ok && cashierHistory.data.some((tx) => tx.receipt_no === t2.data.receipt_no));

// ---------- 4. LEVELING ----------
const L = await newMember("lvl");
await api("PATCH", `/api/admin/members/${L.code}`, { token: admin, body: { delta_xp: 990 } });
check("4a", "Tier Bronze pada 990 XP", (await api("GET", "/api/me/dashboard", { token: L.token })).data.profile.tier === "Bronze");
await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: L.code, custom_amount: 10000 } });
const dl = await api("GET", "/api/me/dashboard", { token: L.token });
check("4b", "Tier naik ke Silver saat XP mencapai 1.000", dl.data.profile.tier === "Silver", `XP ${dl.data.profile.xp}, tier ${dl.data.profile.tier}`);

// ---------- 5. MISI, BATTLE PASS, ACHIEVEMENT ----------
const bp = await api("GET", "/api/battle-pass/active", { token: A.token });
const mDaily = bp.data.missions.find((m) => m.title.startsWith("Pesan 1 Kopi Susu"));
const mWeekly3 = bp.data.missions.find((m) => m.title.startsWith("Kunjungi"));
const mCombo = bp.data.missions.find((m) => m.title.startsWith("Pasangan"));
const earnedPassXp = t1.data.pass_xp_earned + t2.data.pass_xp_earned;
check("5a", "Battle Pass aktif menampilkan tier dan misi harian/mingguan beserta progres", bp.data.tiers.length >= 5 && bp.data.missions.length >= 4 && bp.data.me.pass_xp === earnedPassXp && earnedPassXp >= 200, `pass XP ${bp.data.me.pass_xp}`);
check("5b", "Misi harian yang terpenuhi berstatus 'completed'", mDaily.status === "completed");
const pointsBefore = d2.data.profile.points;
const cl = await api("POST", `/api/missions/${mDaily.id}/claim`, { token: A.token });
const d3 = await api("GET", "/api/me/dashboard", { token: A.token });
check("5c", "Klaim misi menambah Poin dan Pass XP", cl.ok && d3.data.profile.points === pointsBefore + mDaily.reward_points && d3.data.profile.pass_xp === earnedPassXp + mDaily.reward_xp, `+${cl.data?.points_awarded} poin`);
check("5d", "Klaim misi dua kali pada periode sama ditolak (409)", (await api("POST", `/api/missions/${mDaily.id}/claim`, { token: A.token })).status === 409);
check("5e", "Klaim misi yang belum selesai ditolak (400)", (await api("POST", `/api/missions/${mWeekly3.id}/claim`, { token: A.token })).status === 400);
check("5f", "Misi kombinasi Coffee + Pastry belum selesai bila baru beli kopi", (await api("GET", "/api/battle-pass/active", { token: A.token })).data.missions.find((m) => m.id === mCombo.id).status === "in_progress");
await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: A.code, items: [{ menu_item_id: pastry.id, qty: 1 }] } });
check("5g", "Misi kombinasi selesai setelah membeli Coffee dan Pastry", (await api("GET", "/api/battle-pass/active", { token: A.token })).data.missions.find((m) => m.id === mCombo.id).status === "completed");
const tier1 = (await api("GET", "/api/battle-pass/active", { token: A.token })).data.tiers.find((t) => t.level === 1);
check("5h", "Hadiah level Battle Pass terbuka saat Pass XP cukup (tier 1 = 250 XP)", tier1.status === "claimable");
const tcl = await api("POST", `/api/battle-pass/tiers/${tier1.id}/claim`, { token: A.token });
check("5i", "Klaim hadiah level menambah bonus poin", tcl.ok && tcl.data.reward_type === "points");
check("5j", "Klaim hadiah level dua kali ditolak (409)", (await api("POST", `/api/battle-pass/tiers/${tier1.id}/claim`, { token: A.token })).status === 409);
const tier10 = bp.data.tiers.find((t) => t.level === 10);
check("5k", "Klaim level yang belum tercapai ditolak (400)", (await api("POST", `/api/battle-pass/tiers/${tier10.id}/claim`, { token: A.token })).status === 400);
const ach = await api("GET", "/api/me/achievements", { token: A.token });
check("5l", "Achievement 'Tegukan Pertama' terbuka setelah transaksi pertama", ach.data.find((a) => a.code === "ach-1")?.unlocked === true);

// ---------- 6. LEADERBOARD ----------
const P = await newMember("p"), Q = await newMember("q");
await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: P.code, custom_amount: 50000 } });
await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: Q.code, custom_amount: 20000 } });
const rank = async (code) => (await api("GET", "/api/leaderboard?period=monthly", { token: kasir })).data.entries.find((e) => e.member_code === code)?.rank;
const rp1 = await rank(P.code), rq1 = await rank(Q.code);
await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: Q.code, custom_amount: 50000 } });
const rp2 = await rank(P.code), rq2 = await rank(Q.code);
check("6a", "Leaderboard bulanan: member dengan XP lebih tinggi berada di atas", rp1 < rq1, `P #${rp1}, Q #${rq1}`);
check("6b", "Leaderboard langsung diperbarui: Q naik melewati P setelah transaksi baru", rq2 < rp2, `Q #${rq2}, P #${rp2}`);
const daily = await api("GET", "/api/leaderboard?period=daily", { token: kasir });
check("6c", "Leaderboard harian tersedia", daily.ok && daily.data.entries.some((e) => e.member_code === Q.code));
const pub = await api("GET", "/api/leaderboard?period=monthly");
check("6d", "Leaderboard publik menyamarkan nama member", pub.ok && !pub.data.entries.some((e) => e.name.includes("Uji ")) && pub.data.entries[0].name.includes("*"));

// ---------- 7. ROULETTE & REWARD ----------
const pr = await api("GET", "/api/roulette/prizes");
const R = await newMember("r");
const s1 = await api("POST", "/api/roulette/spin", { token: R.token });
const prizeAmount = s1.data?.prize?.prize_type === "points" ? s1.data.prize.value : 0;
check("7a", "Roulette (saldo 100 poin): biaya 50 poin terpotong dan hadiah dikembalikan server", s1.ok && s1.data.cost === 50 && s1.data.points_after === 100 - 50 + prizeAmount && s1.data.winning_index >= 0 && s1.data.winning_index < pr.data.prizes.length, `hadiah "${s1.data?.prize?.label}", sisa ${s1.data?.points_after}`);
await api("PATCH", `/api/admin/members/${R.code}`, { token: admin, body: { delta_points: -(s1.data.points_after - 10) } });
const s2 = await api("POST", "/api/roulette/spin", { token: R.token });
check("7b", "Roulette (saldo 10 poin) ditolak dengan kode INSUFFICIENT_POINTS", s2.status === 400 && s2.err?.code === "INSUFFICIENT_POINTS");
check("7c", "Riwayat putaran tercatat", (await api("GET", "/api/roulette/history", { token: R.token })).data.length === 1);

await api("PATCH", `/api/admin/members/${R.code}`, { token: admin, body: { delta_points: 300 } });
const rewards = (await api("GET", "/api/rewards", { token: R.token })).data;
const cheap = rewards.find((r) => r.points_cost === 200), pricey = rewards.find((r) => r.points_cost >= 600);
const rd = await api("POST", `/api/rewards/${cheap.id}/redeem`, { token: R.token });
check("7d", "Penukaran reward memotong poin dan menerbitkan voucher QR", rd.status === 201 && /^ILM-CAT-/.test(rd.data.voucher.code), `voucher ${rd.data?.voucher?.code}`);
check("7e", "Penukaran ditolak bila poin tidak cukup (INSUFFICIENT_POINTS)", (await api("POST", `/api/rewards/${pricey.id}/redeem`, { token: R.token })).err?.code === "INSUFFICIENT_POINTS");

// ---------- 8. VOUCHER DI KASIR ----------
const vc = rd.data.voucher.code;
check("8a", "Kasir memeriksa voucher (status active)", (await api("GET", `/api/kasir/vouchers/${vc}`, { token: kasir })).data?.status === "active");
const rv = await api("POST", "/api/kasir/vouchers/redeem", { token: kasir, body: { code: `ILMORA-VOUCHER:${vc}` } });
check("8b", "Kasir memverifikasi voucher dari payload QR", rv.ok && rv.data.code === vc);
check("8c", "Voucher yang sudah dipakai ditolak (409 VOUCHER_USED)", (await api("POST", "/api/kasir/vouchers/redeem", { token: kasir, body: { code: vc } })).err?.code === "VOUCHER_USED");
const rd2 = await api("POST", `/api/rewards/${cheap.id}/redeem`, { token: R.token });
await api("PATCH", `/api/admin/members/${R.code}`, { token: admin, body: { delta_points: 300 } });
const rd3 = await api("POST", `/api/rewards/${cheap.id}/redeem`, { token: R.token });
await pool.query("UPDATE vouchers SET expires_at = NOW() - INTERVAL '1 day' WHERE code = $1", [rd3.data.voucher.code]);
check("8d", "Voucher kedaluwarsa ditolak (410 VOUCHER_EXPIRED)", (await api("POST", "/api/kasir/vouchers/redeem", { token: kasir, body: { code: rd3.data.voucher.code } })).err?.code === "VOUCHER_EXPIRED");
check("8e", "Kode voucher tidak dikenal ditolak (404)", (await api("POST", "/api/kasir/vouchers/redeem", { token: kasir, body: { code: "ILM-XXX-0000" } })).status === 404);
const mv = (await api("GET", "/api/me/vouchers", { token: R.token })).data;
check("8f", "Voucher member menampilkan status aktif/terpakai/kedaluwarsa", mv.some((v) => v.status === "used") && mv.some((v) => v.status === "expired") && mv.every((v) => v.qr_payload.startsWith("ILMORA-VOUCHER:")));

// ---------- 9. CRUD ADMIN ----------
const nm = await api("POST", "/api/admin/missions", { token: admin, body: { title: "Misi Uji", cadence: "special", rule_type: "tx_count", target_value: 5, reward_points: 10, reward_xp: 20 } });
const um = await api("PATCH", `/api/admin/missions/${nm.data?.id}`, { token: admin, body: { target_value: 7 } });
const dm = await api("DELETE", `/api/admin/missions/${nm.data?.id}`, { token: admin });
check("9a", "Admin menambah, mengubah, dan menghapus misi", nm.status === 201 && um.data?.target_value === 7 && dm.ok);
check("9b", "Misi: target 0 ditolak (400)", (await api("POST", "/api/admin/missions", { token: admin, body: { title: "x", target_value: 0 } })).status === 400);
const nr = await api("POST", "/api/admin/rewards", { token: admin, body: { name: "Reward Uji", points_cost: 123, valid_days: 7 } });
const ur = await api("PATCH", `/api/admin/rewards/${nr.data?.id}`, { token: admin, body: { points_cost: 150 } });
const dr = await api("DELETE", `/api/admin/rewards/${nr.data?.id}`, { token: admin });
check("9c", "Admin menambah, mengubah, dan menghapus reward", nr.status === 201 && ur.data?.points_cost === 150 && dr.ok && !(await api("GET", "/api/rewards", { token: admin })).data.some((r) => r.name === "Reward Uji"));
const np = await api("POST", "/api/admin/roulette-prizes", { token: admin, body: { label: "Hadiah Uji", prize_type: "points", value: 10, weight: 5 } });
check("9d", "Admin menambah hadiah roulette (muncul di roda), lalu menghapusnya", np.status === 201 && (await api("GET", "/api/roulette/prizes")).data.prizes.some((p) => p.label === "Hadiah Uji") && (await api("DELETE", `/api/admin/roulette-prizes/${np.data.id}`, { token: admin })).ok);
const tn = await api("POST", `/api/admin/battle-passes/${bp.data.id}/tiers`, { token: admin, body: { level: 9, required_xp: 2250, reward_type: "points", reward_label: "+10 Poin Uji", reward_value: 10 } });
check("9e", "Admin menambah dan menghapus level reward Battle Pass", tn.status === 201 && (await api("DELETE", `/api/admin/battle-passes/tiers/${tn.data.id}`, { token: admin })).ok);
const up = await api("PATCH", `/api/admin/battle-passes/${bp.data.id}`, { token: admin, body: { xp_per_level: 250 } });
check("9f", "Admin memperbarui konfigurasi season Battle Pass", up.ok);
const ratio = await api("PUT", "/api/admin/settings/conversion", { token: admin, body: { idr_per_unit: 1000, points_per_unit: 2, xp_per_unit: 2 } });
const tr = await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: P.code, custom_amount: 10000 } });
await api("PUT", "/api/admin/settings/conversion", { token: admin, body: { idr_per_unit: 1000, points_per_unit: 1, xp_per_unit: 2 } });
check("9g", "Admin mengubah rasio poin/XP dan transaksi berikutnya mengikutinya", ratio.ok && tr.data.points_earned === 20, `poin ${tr.data?.points_earned} untuk Rp10.000`);
const ds = await api("POST", "/api/admin/staff", { token: admin, body: { name: "Kasir Uji", email: `kasir.${stamp}@ilmora.id`, password: "kasir456", role: "kasir" } });
check("9h", "Admin menambah staf kasir baru yang dapat login", ds.status === 201 && !!(await login(`kasir.${stamp}@ilmora.id`, "kasir456")));
const adj = await api("PATCH", `/api/admin/members/${P.code}`, { token: admin, body: { is_active: false } });
check("9i", "Admin menonaktifkan member: login ditolak (403)", adj.ok && (await api("POST", "/api/auth/login", { body: { email: `uji.p.${stamp}@mail.test`, password: "rahasia123" } })).status === 403);
await api("PATCH", `/api/admin/members/${P.code}`, { token: admin, body: { is_active: true } });

// ---------- 10. PROMO ----------
const today = new Date().toISOString().slice(0, 10);
const plus = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const promo = await api("POST", "/api/admin/promos", { token: admin, body: { code: `UJI${stamp}`.toUpperCase(), title: "Promo Uji", description: "Bonus uji", bonus_points: 15, start_date: today, end_date: plus(7) } });
check("10a", "Admin membuat promo baru dan promo tampil di halaman member", promo.status === 201 && (await api("GET", "/api/promos")).data.some((p) => p.code === promo.data.code));
check("10b", "Promo: field wajib kosong ditolak (400)", (await api("POST", "/api/admin/promos", { token: admin, body: { code: "KOSONG" } })).status === 400);
check("10c", "Promo: tanggal kedaluwarsa yang sudah lewat ditolak (400)", (await api("POST", "/api/admin/promos", { token: admin, body: { code: "LAMPAU", title: "Lama", start_date: plus(-10), end_date: plus(-2) } })).status === 400);
check("10d", "Promo: kedaluwarsa lebih awal dari tanggal mulai ditolak (400)", (await api("POST", "/api/admin/promos", { token: admin, body: { code: "TERBALIK", title: "Terbalik", start_date: plus(5), end_date: plus(1) } })).status === 400);
const tp = await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: Q.code, custom_amount: 10000, promo_code: promo.data.code } });
check("10e", "Kode promo pada transaksi menambah bonus poin", tp.ok && tp.data.bonus_points === 15 && tp.data.points_earned === 10 + 15);
check("10f", "Kode promo tidak valid ditolak (400)", (await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: Q.code, custom_amount: 10000, promo_code: "TIDAKADA" } })).status === 400);
const noPromo = await api("POST", "/api/kasir/transactions", { token: kasir, body: { member_code: Q.code, custom_amount: 10000 } });
check("10g", "Kode yang dibuat admin hanya berlaku jika dimasukkan", noPromo.ok && !noPromo.data.promos_applied.includes(promo.data.code));
const nonMemberPromo = await api("POST", "/api/kasir/transactions", { token: kasir, body: { custom_amount: 10000, promo_code: promo.data.code } });
check("10h", "Kode promo tanpa member ditolak dengan pesan yang sesuai", nonMemberPromo.status === 400 && nonMemberPromo.err?.code === "PROMO_MEMBER_REQUIRED");
await api("DELETE", `/api/admin/promos/${promo.data.id}`, { token: admin });

// ---------- 11. REKOMENDASI, FORECAST, ANALITIK, API DS ----------
const rec = await api("GET", "/api/recommendations", { token: A.token });
check("11a", "Rekomendasi member berriwayat tampil (fallback menu terpopuler bila AI nonaktif)", rec.ok && rec.data.items.length === 4 && ["popular_fallback", "content_based"].includes(rec.data.strategy), `strategi ${rec.data?.strategy}`);
const rec2 = await api("GET", "/api/recommendations", { token: (await newMember("n")).token });
check("11b", "Member baru tanpa riwayat menerima rekomendasi menu terpopuler", rec2.ok && rec2.data.items.length === 4);
const ings = (await api("GET", "/api/ingredients", { token: kasir })).data;
const susu = ings.find((i) => i.name === "Susu UHT");
await api("POST", `/api/ingredients/${susu.id}/stock`, { token: kasir, body: { type: "adjust", qty: 30 } });
const fc = await api("GET", "/api/admin/forecast", { token: admin });
const susuForecast = fc.data?.items.find((item) => item.id === susu.id);
check("11c", "Forecast bahan baku: prediksi 7 hari dan peringatan stok kritis saat stok menipis", fc.ok && susuForecast?.daily_series.length === 7 && susuForecast.daily_series.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.date)) && fc.data.critical_alerts.some((a) => a.name === "Susu UHT"), `${fc.data?.critical_alerts?.length} peringatan`);
await api("POST", `/api/ingredients/${susu.id}/stock`, { token: kasir, body: { type: "adjust", qty: Number(susu.current_stock) } });
const an = await api("GET", "/api/admin/analytics", { token: admin });
check("11d", "Dashboard analitik: redemption rate, mission completion rate, distribusi tier", an.ok && an.data.tier_distribution.length === 4 && typeof an.data.redemption_rate_pct === "number" && typeof an.data.mission_completion_rate_pct === "number");
const dsKey = process.env.DS_API_KEY;
const d1 = await api("GET", "/api/ds/transactions?limit=5", { key: dsKey });
check("11e", "API Data Science: transaksi, ringkasan member, pemakaian bahan dengan API key", d1.ok && (await api("GET", "/api/ds/members/summary?limit=2", { key: dsKey })).ok && (await api("GET", "/api/ds/ingredients/usage", { key: dsKey })).ok);
check("11f", "API Data Science tanpa API key ditolak (401)", (await api("GET", "/api/ds/transactions")).status === 401);
const env = await api("GET", "/api/nope");
check("11g", "Format error standar { success:false, error:{ code, message } }", env.json.success === false && env.err.code === "NOT_FOUND");
const posPages = await Promise.all([1, 2].map((page) =>
  api("GET", `/api/kasir/transactions?source=pos&limit=1&page=${page}`, { token: admin })
));
check("11h", "Admin mendapat total POS dan struk yang berbeda pada dua halaman", an.data?.transactions_pos_total > 1 && an.data.revenue_pos_total > 0 &&
  posPages.every((p) => p.ok && p.data.length === 1) && posPages[0].data[0].id !== posPages[1].data[0].id);
const restockNote = `Restok kasir ${stamp}`;
const restock = await api("POST", `/api/ingredients/${susu.id}/stock`, {
  token: kasir, body: { type: "in", qty: 125, note: restockNote },
});
const restockHistory = await api("GET", "/api/ingredients/restocks?page=1&limit=12", { token: admin });
check("11i", "Restok kasir muncul di riwayat admin dengan jumlah, bahan, dan petugas", restock.ok && restockHistory.ok &&
  restockHistory.data.items.some((item) => item.ingredient_id === susu.id && item.note === restockNote &&
    item.qty === 125 && item.by_user));
await api("POST", `/api/ingredients/${susu.id}/stock`, { token: kasir, body: { type: "adjust", qty: Number(susu.current_stock) } });
const memberRestocks = await api("GET", "/api/ingredients/restocks", { token: A.token });
check("11j", "Riwayat restok hanya dapat diakses staf", memberRestocks.status === 403);

// ---------- CETAK HASIL ----------
const w = Math.max(...results.map((r) => r.scenario.length));
console.log("\nNo   Hasil  Skenario");
for (const r of results) console.log(`${r.no.padEnd(4)} ${r.pass ? "LULUS " : "GAGAL "} ${r.scenario.padEnd(w)}${r.detail ? "  [" + r.detail + "]" : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nTotal ${results.length} skenario: ${results.length - failed.length} lulus, ${failed.length} gagal.`);
await pool.end();
process.exit(failed.length ? 1 : 0);
