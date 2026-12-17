import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, setToken, setUnauthorizedHandler } from "./api";
import { fmtDate, parseIlmoraQR, uid } from "../lib/utils";

// Store ini adalah satu-satunya lapisan yang berbicara dengan backend (REST API).
// Halaman membaca state seperti sebelumnya; aksi yang mengubah data kini asinkron (await).
export const ROULETTE_SPIN_COST = 50;

const EMPTY_PASS = { id: null, name: "", description: "", startDate: "", endDate: "", maxLevel: 10, xpPerLevel: 250, isActive: true, tiers: [] };
const DEFAULT_STATE = {
  session: null,
  customerSession: null,
  staffs: [],
  members: [],
  menus: [],
  battlePass: EMPTY_PASS,
  missions: [],
  achievements: [],
  rewards: [],
  roulettePrizes: [],
  vouchers: [],
  rouletteLogs: [],
  promos: [],
  transactions: [],
  ingredients: [],
  conversionRatio: { idrPerUnit: 1000, pointsPerUnit: 1, xpPerUnit: 2 }
};

// ---------- Pemetaan respons API (snake_case) -> bentuk data yang dipakai halaman ----------
const ms = (iso) => (iso ? Date.parse(iso) : null);
const dateOnly = (v) => (v ? String(v).slice(0, 10) : "");

const mapMember = (m) => ({
  id: m.member_code,
  name: m.name,
  email: m.email || "",
  phone: m.phone || "-",
  tier: m.tier || "Bronze",
  points: m.points ?? 0,
  xp: m.xp ?? 0,
  passXp: m.pass_xp ?? 0,
  dailyXp: m.daily_xp ?? 0,
  monthlyXp: m.monthly_xp ?? 0,
  visits: m.visits ?? 0,
  joinDate: m.joined_at ? fmtDate(ms(m.joined_at)) : "-",
  active: m.is_active !== false,
  claimedTierIds: [],
  missionProgress: {},
  unlockedAchievements: []
});
const mapMenu = (m, ratio) => ({
  id: String(m.id),
  cat: m.category,
  name: m.name,
  desc: m.description || "",
  price: Number(m.price),
  poin: Math.floor(Number(m.price) / Math.max(1, ratio.idrPerUnit)) * ratio.pointsPerUnit,
  popularRank: m.popular_rank ?? 99,
  img: m.image_url || ""
});
const mapPromo = (p) => ({
  id: String(p.id), tag: p.tag || "Promo", code: p.code, title: p.title, desc: p.description || "",
  bonusPoints: p.bonus_points || 0, startDate: dateOnly(p.start_date), expiresAt: dateOnly(p.end_date), isActive: p.is_active !== false
});
const mapTier = (t) => ({
  id: String(t.id), level: t.level, requiredXp: t.required_xp, rewardType: t.reward_type,
  rewardLabel: t.reward_label, rewardValue: t.reward_value
});
const mapPass = (p) => ({
  id: String(p.id), name: p.name, description: p.description || "", startDate: dateOnly(p.start_date), endDate: dateOnly(p.end_date),
  maxLevel: p.max_level, xpPerLevel: p.xp_per_level, isActive: p.is_active !== false, tiers: (p.tiers || []).map(mapTier)
});
const mapMission = (m, passId = null) => ({
  id: String(m.id), passId, cadence: m.cadence, title: m.title, desc: m.description || "", ruleType: m.rule_type,
  targetValue: m.target_value, rewardPoints: m.reward_points, rewardXp: m.reward_xp, isActive: m.is_active !== false
});
const mapReward = (r) => ({
  id: String(r.id), name: r.name, cost: r.points_cost, validDays: r.valid_days, isActive: r.is_active !== false
});
const mapPrize = (p) => ({
  id: String(p.id), label: p.label, type: p.prize_type, value: p.value, weight: p.weight,
  colorHex: p.color_hex || "#286B80", textColor: p.text_color || "#FFFFFF", isActive: p.is_active !== false
});
const mapVoucher = (v, memberId) => ({
  id: String(v.id ?? v.code),
  code: v.code,
  qrPayload: `ILMORA-VOUCHER:${v.code}`,
  label: v.label,
  memberId: v.member_code || memberId || null,
  memberName: v.member_name || "",
  sourceType: v.source,
  used: Boolean(v.used_at),
  expiresAt: ms(v.expires_at),
  usedAt: ms(v.used_at),
  redeemedBy: v.redeemed_by || null
});
const mapTx = (t, memberId, memberName) => ({
  id: String(t.id),
  receiptNo: t.receipt_no,
  memberId: t.member_code || memberId || null,
  memberName: t.member_name || memberName || "Pelanggan Non-Member",
  isGuest: t.is_guest === true,
  itemsSummary: t.items_summary,
  amount: Number(t.amount),
  pointsEarned: t.points_earned,
  xpEarned: t.xp_earned,
  cashierName: t.cashier_name,
  createdAt: ms(t.created_at)
});
const mapAchievement = (a) => ({ id: a.code, title: a.title, desc: a.description || "", badge: a.badge || "" });
const mapStaff = (s, i) => ({
  id: String(s.id), code: String(i + 1).padStart(2, "0"), name: s.name, email: s.email, role: s.role,
  active: s.is_active !== false, servedCount: s.served_count || 0
});
const mapIngredient = (i) => ({
  id: String(i.id), name: i.name, unit: i.unit, factor: i.factor, minStock: i.min_stock, currentStock: i.current_stock,
  avgDailyUsage: i.avg_daily_usage, weeklyNeedEstimate: i.weekly_need_estimate, daysLeft: i.days_left,
  lowStock: i.low_stock, dailySeries: i.daily_series
});
const mapSession = (u) => ({ id: String(u.id), name: u.name, email: u.email, role: u.role, code: String(u.id).padStart(2, "0") });

// Papan peringkat -> daftar "members" ringan (nama sudah disamarkan server untuk member lain)
const boardToMembers = (daily, monthly) => {
  const map = new Map();
  const put = (e, key) => {
    const cur = map.get(e.member_code) || {
      id: e.member_code, name: e.name, email: "", phone: "-", tier: e.tier, points: 0, xp: 0, passXp: 0,
      dailyXp: 0, monthlyXp: 0, visits: e.visits, joinDate: "-", active: true, claimedTierIds: [], missionProgress: {}, unlockedAchievements: []
    };
    cur[key] = e.xp;
    cur.xp = Math.max(cur.xp, e.xp);
    map.set(e.member_code, cur);
  };
  daily.entries.forEach((e) => put(e, "dailyXp"));
  monthly.entries.forEach((e) => put(e, "monthlyXp"));
  return [...map.values()];
};

const LoyaltyContext = createContext(null);

export function LoyaltyProvider({ children }) {
  const [state, setState] = useState(DEFAULT_STATE);
  const [booting, setBooting] = useState(true);
  const [toasts, setToasts] = useState([]);
  const ratioRef = useRef(DEFAULT_STATE.conversionRatio);
  const roleRef = useRef(null); // "customer" | "staff" | null

  const pushToast = (message, variant = "success") => {
    const id = uid("toast");
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3800);
  };
  const patch = (partial) => setState((prev) => ({ ...prev, ...partial }));
  // Bungkus panggilan API: kembalikan { ok, data } atau { ok:false, error }
  const call = async (path, opts) => {
    try { return { ok: true, data: await api(path, opts) }; }
    catch (e) { return { ok: false, error: e.message, code: e.code, status: e.status }; }
  };

  // ---------- Hidrasi data ----------
  const hydratePublic = useCallback(async () => {
    const [settings, menus, promos, pass, prizes, daily, monthly] = await Promise.all([
      api("/api/settings"), api("/api/menu"), api("/api/promos"),
      api("/api/battle-pass/active").catch(() => null), api("/api/roulette/prizes"),
      api("/api/leaderboard?period=daily"), api("/api/leaderboard?period=monthly")
    ]);
    ratioRef.current = settings.conversion;
    patch({
      conversionRatio: settings.conversion,
      menus: menus.map((m) => mapMenu(m, settings.conversion)),
      promos: promos.map(mapPromo),
      battlePass: pass ? mapPass(pass) : EMPTY_PASS,
      roulettePrizes: prizes.prizes.map(mapPrize),
      members: boardToMembers(daily, monthly)
    });
  }, []);

  const hydrateCustomer = useCallback(async () => {
    const [dash, pass, rewards, vouchers, txs, ach, hist, daily, monthly] = await Promise.all([
      api("/api/me/dashboard"), api("/api/battle-pass/active"), api("/api/rewards"), api("/api/me/vouchers"),
      api("/api/me/transactions?limit=100"), api("/api/me/achievements"), api("/api/roulette/history"),
      api("/api/leaderboard?period=daily"), api("/api/leaderboard?period=monthly")
    ]);
    const me = {
      ...mapMember(dash.profile),
      claimedTierIds: pass.tiers.filter((t) => t.status === "claimed").map((t) => String(t.id)),
      missionProgress: Object.fromEntries(pass.missions.map((m) => [String(m.id), { current: m.progress, claimed: m.status === "claimed" }])),
      unlockedAchievements: ach.filter((a) => a.unlocked).map((a) => a.code)
    };
    const others = boardToMembers(daily, monthly).filter((m) => m.id !== me.id);
    patch({
      members: [me, ...others],
      battlePass: mapPass(pass),
      missions: pass.missions.map((m) => mapMission(m, String(pass.id))),
      rewards: rewards.map(mapReward),
      vouchers: vouchers.map((v) => mapVoucher(v, me.id)),
      transactions: txs.map((t) => mapTx(t, me.id, me.name)),
      achievements: ach.map(mapAchievement),
      rouletteLogs: hist.map((h) => ({
        id: String(h.id), memberId: me.id, prizeId: String(h.prize_id), label: h.label, type: h.prize_type,
        value: h.value, colorHex: h.color_hex || "#286B80", textColor: "#FFFFFF", createdAt: ms(h.spun_at)
      })),
      promos: dash.promos.map(mapPromo)
    });
  }, []);

  const hydrateStaff = useCallback(async (role) => {
    const isAdmin = role === "admin";
    const [members, txs, vouchers] = await Promise.all([
      api("/api/kasir/members"), api("/api/kasir/transactions?limit=1000"), api("/api/kasir/vouchers")
    ]);
    const next = {
      members: members.map(mapMember),
      transactions: txs.map((t) => mapTx(t)),
      vouchers: vouchers.map((v) => mapVoucher(v))
    };
    if (isAdmin) {
      const [staffs, passes, missions, rewards, prizes, promos, forecast] = await Promise.all([
        api("/api/admin/staff"), api("/api/admin/battle-passes"), api("/api/admin/missions"), api("/api/admin/rewards"),
        api("/api/admin/roulette-prizes"), api("/api/admin/promos"), api("/api/admin/forecast")
      ]);
      const active = passes.find((p) => p.is_active) || passes[0];
      Object.assign(next, {
        staffs: staffs.map(mapStaff),
        battlePass: active ? mapPass(active) : EMPTY_PASS,
        missions: missions.map((m) => mapMission(m, active ? String(active.id) : null)),
        rewards: rewards.map(mapReward),
        roulettePrizes: prizes.map(mapPrize),
        promos: promos.map(mapPromo),
        ingredients: forecast.items.map(mapIngredient)
      });
    }
    patch(next);
  }, []);

  // Muat ulang data sesuai peran yang sedang login
  const refresh = useCallback(async () => {
    try {
      if (roleRef.current === "customer") await hydrateCustomer();
      else if (roleRef.current === "admin" || roleRef.current === "kasir") await hydrateStaff(roleRef.current);
      else await hydratePublic();
    } catch (e) {
      pushToast(e.message, "error");
    }
  }, [hydrateCustomer, hydratePublic, hydrateStaff]);

  const clearSession = useCallback(() => {
    setToken(null);
    roleRef.current = null;
    setState((prev) => ({ ...DEFAULT_STATE, menus: prev.menus, promos: prev.promos, battlePass: prev.battlePass, roulettePrizes: prev.roulettePrizes, conversionRatio: prev.conversionRatio }));
  }, []);

  // Pulihkan sesi saat halaman dimuat ulang
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      pushToast("Sesi berakhir, silakan login kembali.", "error");
    });
    (async () => {
      try { await hydratePublic(); } catch (e) { pushToast(e.message, "error"); }
      if (getToken()) {
        try {
          const me = await api("/api/auth/me", { silent401: true });
          if (me.role === "member") {
            roleRef.current = "customer";
            await hydrateCustomer();
            patch({ customerSession: { memberId: me.member_code, email: me.email, role: "customer" } });
          } else {
            roleRef.current = me.role;
            await hydrateStaff(me.role);
            patch({ session: mapSession(me) });
          }
        } catch {
          clearSession();
        }
      }
      setBooting(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- AUTH STAF ----------
  const loginStaff = async (email, password) => {
    if (!String(email || "").trim() || !String(password || "")) return { ok: false, error: "Email dan kata sandi wajib diisi." };
    const r = await call("/api/auth/login", { method: "POST", body: { email: String(email).trim(), password }, silent401: true });
    if (!r.ok) return { ok: false, error: r.status === 401 ? "Email atau kata sandi staff tidak valid." : r.error };
    if (r.data.user.role === "member") return { ok: false, error: "Email atau kata sandi staff tidak valid." };
    setToken(r.data.token);
    roleRef.current = r.data.user.role;
    const session = mapSession(r.data.user);
    try { await hydrateStaff(r.data.user.role); } catch (e) { pushToast(e.message, "error"); }
    patch({ session }); // sesi diset setelah data siap agar halaman langsung terisi
    pushToast(`Masuk sebagai ${session.name} (${session.role.toUpperCase()}).`);
    return { ok: true, session };
  };

  const logoutStaff = () => {
    clearSession();
    hydratePublic().catch(() => {});
    pushToast("Sesi staff ditutup.");
  };

  // ---------- AUTH & PROFIL CUSTOMER ----------
  const startCustomerSession = async (data) => {
    setToken(data.token);
    roleRef.current = "customer";
    await hydrateCustomer();
    patch({ customerSession: { memberId: data.user.member_code, email: data.user.email, role: "customer" } });
  };

  const loginCustomer = async (email, password) => {
    if (!String(email || "").trim() || !String(password || "")) return { ok: false, error: "Email dan kata sandi wajib diisi." };
    const r = await call("/api/auth/login", { method: "POST", body: { email: String(email).trim(), password }, silent401: true });
    if (!r.ok) return { ok: false, error: r.status === 401 ? "Email atau kata sandi member tidak sesuai." : r.error };
    if (r.data.user.role !== "member") return { ok: false, error: "Email atau kata sandi member tidak sesuai." };
    try { await startCustomerSession(r.data); } catch (e) { return { ok: false, error: e.message }; }
    pushToast(`Selamat datang kembali, ${r.data.user.name}.`);
    return { ok: true };
  };

  const registerCustomer = async ({ name, email, phone, password }) => {
    const r = await call("/api/auth/register", {
      method: "POST", silent401: true,
      body: { name: String(name || "").trim(), email: String(email || "").trim(), phone: String(phone || "").trim(), password: String(password || "") }
    });
    if (!r.ok) return { ok: false, error: r.error };
    try { await startCustomerSession(r.data); } catch (e) { return { ok: false, error: e.message }; }
    pushToast(`Pendaftaran berhasil! Bonus +${r.data.bonus_points} Poin untuk member baru (${r.data.user.member_code}).`);
    return { ok: true };
  };

  const logoutCustomer = () => {
    clearSession();
    hydratePublic().catch(() => {});
    pushToast("Anda telah keluar dari portal member.");
  };

  const updateCustomerProfile = async ({ name, phone }) => {
    if (!String(name || "").trim()) return { ok: false, error: "Nama tampilan tidak boleh kosong." };
    const r = await call("/api/me/profile", { method: "PATCH", body: { name: name.trim(), phone: String(phone || "").trim() } });
    if (!r.ok) return { ok: false, error: r.error };
    await refresh();
    pushToast("Profil member berhasil diperbarui.");
    return { ok: true };
  };

  // ---------- GAMIFIKASI CUSTOMER ----------
  const claimMission = async (missionId) => {
    const r = await call(`/api/missions/${missionId}/claim`, { method: "POST" });
    if (!r.ok) { pushToast(r.error, "error"); return { ok: false, error: r.error }; }
    await refresh();
    pushToast(`Misi selesai! +${r.data.points_awarded} Poin dan +${r.data.xp_awarded} Pass XP masuk ke akun.`);
    return { ok: true };
  };

  const claimBattlePassTier = async (tierId) => {
    const r = await call(`/api/battle-pass/tiers/${tierId}/claim`, { method: "POST" });
    if (!r.ok) { pushToast(r.error, "error"); return { ok: false, error: r.error }; }
    await refresh();
    pushToast(`Reward Level ${r.data.level} (${r.data.reward_label}) berhasil diklaim!`);
    return { ok: true, voucher: r.data.voucher ? mapVoucher(r.data.voucher, state.customerSession?.memberId) : null };
  };

  const spinRoulette = async () => {
    const r = await call("/api/roulette/spin", { method: "POST" });
    if (!r.ok) return { ok: false, error: r.error };
    const voucher = r.data.voucher ? mapVoucher(r.data.voucher, state.customerSession?.memberId) : null;
    refresh(); // saldo & riwayat diperbarui di latar belakang
    return { ok: true, winningIndex: r.data.winning_index, prize: mapPrize(r.data.prize), voucher };
  };

  const redeemCatalogReward = async (rewardId) => {
    const r = await call(`/api/rewards/${rewardId}/redeem`, { method: "POST" });
    if (!r.ok) { pushToast(r.error, "error"); return { ok: false, error: r.error }; }
    await refresh();
    pushToast(`Penukaran ${r.data.reward} berhasil. Voucher QR siap dipakai di kasir.`);
    return { ok: true, voucher: mapVoucher(r.data.voucher, state.customerSession?.memberId) };
  };

  // ---------- KASIR & ADMIN ----------
  // Pencarian member memakai daftar yang sudah dimuat (kode, hasil scan QR, nama, atau nomor telepon)
  const findMember = (query) => {
    const q = String(query || "").trim();
    if (!q) return null;
    const parsed = parseIlmoraQR(q);
    const upper = parsed?.code ? parsed.code.toUpperCase() : q.toUpperCase();
    return (
      state.members.find(
        (m) =>
          m.id.toUpperCase() === upper ||
          m.name.toLowerCase().includes(q.toLowerCase()) ||
          m.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "__none__")
      ) || null
    );
  };

  const createTransaction = async ({ memberId, isGuest, cartItems, customAmount }) => {
    const totalFromCart = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const amount = Number(customAmount) > 0 ? Number(customAmount) : totalFromCart;
    if (!amount || amount <= 0) return { ok: false, error: "Pilih minimal 1 menu atau masukkan nominal transaksi lebih dari Rp 0." };

    const r = await call("/api/kasir/transactions", {
      method: "POST",
      body: {
        member_code: isGuest ? null : memberId,
        payment: "cash",
        custom_amount: Number(customAmount) > 0 ? Number(customAmount) : 0,
        items: cartItems.map((i) => ({ menu_item_id: i.id, qty: i.qty }))
      }
    });
    if (!r.ok) return { ok: false, error: r.error };
    const d = r.data;
    const transaction = {
      id: String(d.id), receiptNo: d.receipt_no, memberId: d.member_after?.member_code || null,
      memberName: d.member_after?.name || "Pelanggan Non-Member", isGuest: d.is_guest,
      itemsSummary: cartItems.length ? cartItems.map((i) => `${i.qty}x ${i.name}`).join(", ") : "Transaksi Nominal Kasir",
      amount: Number(d.total), pointsEarned: d.points_earned, xpEarned: d.xp_earned,
      cashierName: state.session?.name || "Kasir", createdAt: ms(d.created_at)
    };
    const m = d.member_after;
    const memberAfter = m ? { id: m.member_code, name: m.name, tier: m.tier, points: m.points, xp: m.xp, passXp: m.pass_xp, visits: m.visits } : null;
    await refresh();
    pushToast(d.is_guest ? "Transaksi Non-Member berhasil dicatat." : `Transaksi berhasil. +${d.points_earned} Poin & +${d.xp_earned} XP masuk ke ${m.name}.`);
    return { ok: true, transaction, memberAfter };
  };

  // Pratinjau voucher di kasir memakai daftar voucher yang sudah dimuat
  const lookupVoucher = (rawInput) => {
    const parsed = parseIlmoraQR(rawInput);
    const code = parsed?.code ? parsed.code.toUpperCase() : String(rawInput || "").trim().toUpperCase();
    if (!code) return null;
    return state.vouchers.find((v) => v.code.toUpperCase() === code) || null;
  };

  const redeemVoucher = async (rawInput) => {
    const parsed = parseIlmoraQR(rawInput);
    const code = parsed?.code ? parsed.code : String(rawInput || "").trim();
    if (!code) return { ok: false, error: "Kode voucher tidak ditemukan di sistem." };
    const r = await call("/api/kasir/vouchers/redeem", { method: "POST", body: { code } });
    if (!r.ok) return { ok: false, error: r.error };
    await refresh();
    const voucher = { code: r.data.code, label: r.data.label, memberId: r.data.member_code, memberName: r.data.member_name, used: true, usedAt: ms(r.data.used_at), redeemedBy: r.data.redeemed_by };
    pushToast(`Voucher ${voucher.label} (${voucher.code}) berhasil digunakan.`);
    return { ok: true, voucher };
  };

  // Aksi admin yang tidak mengembalikan hasil ke halaman: tampilkan toast lalu muat ulang data
  const runAdmin = async (path, opts, okMessage) => {
    const r = await call(path, opts);
    if (!r.ok) { pushToast(r.error, "error"); return { ok: false, error: r.error }; }
    await refresh();
    if (okMessage) pushToast(okMessage);
    return { ok: true, data: r.data };
  };

  const adjustMember = (memberId, { deltaPoints = 0, deltaXp = 0, active }) =>
    runAdmin(`/api/admin/members/${encodeURIComponent(memberId)}`, {
      method: "PATCH",
      body: { delta_points: Number(deltaPoints) || 0, delta_xp: Number(deltaXp) || 0, ...(typeof active === "boolean" && { is_active: active }) }
    }, `Data member ${memberId} diperbarui.`);

  const addStaff = async ({ name, email, pass, role }) => {
    const r = await runAdmin("/api/admin/staff", { method: "POST", body: { name: String(name || "").trim(), email: String(email || "").trim(), password: String(pass || ""), role: role === "admin" ? "admin" : "kasir" } });
    if (r.ok) pushToast(`Akun ${role === "admin" ? "admin" : "kasir"} untuk ${String(name).trim()} ditambahkan.`);
    return { ok: r.ok, error: r.error };
  };

  const toggleStaffActive = (staffId) => {
    if (staffId === state.session?.id) {
      pushToast("Tidak dapat menonaktifkan akun yang sedang dipakai login.", "error");
      return Promise.resolve();
    }
    const staff = state.staffs.find((s) => s.id === staffId);
    return runAdmin(`/api/admin/staff/${staffId}`, { method: "PATCH", body: { is_active: !staff?.active } }, "Status akun staff diperbarui.");
  };

  const updateBattlePass = async (p) => {
    if (!p.name?.trim() || !p.startDate || !p.endDate) return { ok: false, error: "Nama Season, tanggal mulai, dan deadline wajib diisi." };
    if (p.endDate <= p.startDate) return { ok: false, error: "Tanggal berakhir harus lebih besar dari tanggal mulai." };
    const r = await runAdmin(`/api/admin/battle-passes/${state.battlePass.id}`, {
      method: "PATCH",
      body: { name: p.name.trim(), description: p.description || "", start_date: p.startDate, end_date: p.endDate, max_level: Number(p.maxLevel) || 10, xp_per_level: Number(p.xpPerLevel) || 250 }
    }, "Pengaturan Season Battle Pass disimpan.");
    return { ok: r.ok, error: r.error };
  };

  const savePassTier = async (tier) => {
    if (!tier.level || Number(tier.level) < 1 || !tier.rewardLabel?.trim()) return { ok: false, error: "Level dan label hadiah wajib diisi." };
    const body = { level: Number(tier.level), required_xp: Number(tier.requiredXp), reward_type: tier.rewardType, reward_label: tier.rewardLabel.trim(), reward_value: Number(tier.rewardValue) || 0 };
    const exists = tier.id && state.battlePass.tiers.some((t) => t.id === tier.id);
    const r = await runAdmin(
      exists ? `/api/admin/battle-passes/tiers/${tier.id}` : `/api/admin/battle-passes/${state.battlePass.id}/tiers`,
      { method: exists ? "PATCH" : "POST", body }, "Reward level Battle Pass disimpan.");
    return { ok: r.ok, error: r.error };
  };

  const deletePassTier = (tierId) => runAdmin(`/api/admin/battle-passes/tiers/${tierId}`, { method: "DELETE" }, "Reward level Battle Pass dihapus.");

  const saveMission = async (m) => {
    if (!m.title?.trim() || Number(m.targetValue) <= 0) return { ok: false, error: "Judul misi dan target > 0 wajib diisi." };
    const exists = m.id && state.missions.some((x) => x.id === m.id);
    const body = { title: m.title.trim(), description: m.desc || "", cadence: m.cadence, rule_type: m.ruleType, target_value: Number(m.targetValue), reward_points: Number(m.rewardPoints) || 0, reward_xp: Number(m.rewardXp) || 0, is_active: m.isActive !== false };
    const r = await runAdmin(exists ? `/api/admin/missions/${m.id}` : "/api/admin/missions", { method: exists ? "PATCH" : "POST", body }, "Konfigurasi misi disimpan.");
    return { ok: r.ok, error: r.error };
  };
  const deleteMission = (id) => runAdmin(`/api/admin/missions/${id}`, { method: "DELETE" }, "Misi dihapus.");

  const saveReward = async (rw) => {
    if (!rw.name?.trim() || Number(rw.cost) <= 0) return { ok: false, error: "Nama reward dan biaya poin > 0 wajib diisi." };
    const exists = rw.id && state.rewards.some((x) => x.id === rw.id);
    const body = { name: rw.name.trim(), points_cost: Number(rw.cost), valid_days: Number(rw.validDays) || 14, is_active: rw.isActive !== false };
    const r = await runAdmin(exists ? `/api/admin/rewards/${rw.id}` : "/api/admin/rewards", { method: exists ? "PATCH" : "POST", body }, "Katalog reward diperbarui.");
    return { ok: r.ok, error: r.error };
  };
  const deleteReward = (id) => runAdmin(`/api/admin/rewards/${id}`, { method: "DELETE" }, "Reward dihapus dari katalog.");

  const saveRoulettePrize = async (p) => {
    if (!p.label?.trim() || Number(p.weight) <= 0) return { ok: false, error: "Label hadiah dan bobot probabilitas > 0 wajib diisi." };
    const exists = p.id && state.roulettePrizes.some((x) => x.id === p.id);
    const body = { label: p.label.trim(), prize_type: p.type, value: Number(p.value) || 0, weight: Number(p.weight), color_hex: p.colorHex || "#286B80", text_color: p.textColor || "#FFFFFF" };
    const r = await runAdmin(exists ? `/api/admin/roulette-prizes/${p.id}` : "/api/admin/roulette-prizes", { method: exists ? "PATCH" : "POST", body }, "Segmen hadiah Roulette disimpan.");
    return { ok: r.ok, error: r.error };
  };
  const deleteRoulettePrize = (id) => runAdmin(`/api/admin/roulette-prizes/${id}`, { method: "DELETE" }, "Segmen Roulette dihapus.");

  const updateConversionRatio = async (ratio) => {
    if (Number(ratio.idrPerUnit) <= 0 || Number(ratio.pointsPerUnit) < 0 || Number(ratio.xpPerUnit) < 0) return { ok: false, error: "Nilai rasio konversi tidak valid." };
    const r = await runAdmin("/api/admin/settings/conversion", { method: "PUT", body: { idr_per_unit: Number(ratio.idrPerUnit), points_per_unit: Number(ratio.pointsPerUnit), xp_per_unit: Number(ratio.xpPerUnit) } }, "Rasio perolehan Poin & XP diperbarui.");
    if (r.ok) patch({ conversionRatio: r.data });
    return { ok: r.ok, error: r.error };
  };

  const savePromo = async (p) => {
    if (!p.title?.trim() || !p.code?.trim() || !p.startDate || !p.expiresAt) return { ok: false, error: "Judul promo, kode, tanggal mulai, dan tanggal kedaluwarsa wajib diisi." };
    if (p.expiresAt < p.startDate) return { ok: false, error: "Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal mulai." };
    const exists = p.id && state.promos.some((x) => x.id === p.id);
    const body = { code: p.code.trim().toUpperCase(), tag: p.tag || "Promo", title: p.title.trim(), description: p.desc || "", bonus_points: Number(p.bonusPoints) || 0, start_date: p.startDate, end_date: p.expiresAt, is_active: p.isActive !== false };
    const r = await runAdmin(exists ? `/api/admin/promos/${p.id}` : "/api/admin/promos", { method: exists ? "PATCH" : "POST", body }, "Promo dan siaran informasi berhasil disimpan.");
    return { ok: r.ok, error: r.error };
  };
  const deletePromo = (id) => runAdmin(`/api/admin/promos/${id}`, { method: "DELETE" }, "Promo dihapus.");

  // Opname stok: nilai di layar memakai satuan tampilan (kg/L), dikonversi balik ke satuan dasar (gram/ml)
  const updateIngredientStock = async (id, nextStock) => {
    const val = Number(nextStock);
    if (Number.isNaN(val) || val < 0) return { ok: false, error: "Stok tidak boleh negatif." };
    const ing = state.ingredients.find((i) => i.id === id);
    const r = await runAdmin(`/api/ingredients/${id}/stock`, { method: "POST", body: { type: "adjust", qty: val * (ing?.factor || 1), note: "Opname stok dari dashboard admin" } }, "Stok bahan baku diperbarui.");
    return { ok: r.ok, error: r.error };
  };

  // Tombol "Reset Demo" di sidebar staf kini memuat ulang data dari server
  const resetDemoData = async () => {
    await refresh();
    pushToast("Data dimuat ulang dari server.");
  };

  const currentMember = useMemo(() => {
    if (!state.customerSession?.memberId) return null;
    return state.members.find((m) => m.id === state.customerSession.memberId) || null;
  }, [state.members, state.customerSession]);

  const value = {
    ...state,
    booting,
    currentMember,
    rouletteLogs: state.rouletteLogs || [],
    toasts,
    pushToast,
    loginStaff, logoutStaff, loginCustomer, registerCustomer, logoutCustomer, updateCustomerProfile,
    claimMission, claimBattlePassTier, spinRoulette, redeemCatalogReward,
    findMember, createTransaction, lookupVoucher, redeemVoucher, adjustMember,
    addStaff, toggleStaffActive, updateBattlePass, savePassTier, deletePassTier,
    saveMission, deleteMission, saveReward, deleteReward, saveRoulettePrize, deleteRoulettePrize,
    updateConversionRatio, savePromo, deletePromo, updateIngredientStock, resetDemoData
  };

  return <LoyaltyContext.Provider value={value}>{children}</LoyaltyContext.Provider>;
}

export function useLoyalty() {
  const ctx = useContext(LoyaltyContext);
  if (!ctx) throw new Error("useLoyalty must be used inside LoyaltyProvider");
  return ctx;
}

