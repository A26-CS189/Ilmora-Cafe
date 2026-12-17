import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  INITIAL_ACHIEVEMENTS,
  INITIAL_BATTLE_PASS,
  INITIAL_INGREDIENTS_FORECAST,
  INITIAL_MEMBERS,
  INITIAL_MISSIONS,
  INITIAL_OPERATIONAL_CLOSINGS,
  INITIAL_PROMOS,
  INITIAL_REWARDS,
  INITIAL_ROULETTE_PRIZES,
  INITIAL_STAFFS,
  INITIAL_TRANSACTIONS,
  INITIAL_VOUCHERS,
  MENU_CATALOG
} from "../data/seedData";
import {
  calculateRecipeNeeds,
  convertToBaseUnit,
  fmtDate,
  formatBaseQuantity,
  formatIngredientEquivalent,
  getDefaultConversion,
  isVoucherExpired,
  parseIlmoraQR,
  tierFromXp,
  uid
} from "../lib/utils";

const STORAGE_KEY = "ilmora_loyalty_portal_v2";
export const ROULETTE_SPIN_COST = 50;

function forecastUnitFromPurchase(purchaseUnit) {
  if (purchaseUnit === "liter") return "L";
  return purchaseUnit || "pcs";
}

function buildDefaultDailySeries(dailyEstimate = 1) {
  const days = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  return days.map((day) => ({ day, forecast: Number(dailyEstimate.toFixed(2)) }));
}

function normalizeIngredient(ing) {
  const seedMatch = INITIAL_INGREDIENTS_FORECAST.find((s) => s.id === ing.id);
  const purchaseUnit = ing.purchaseUnit || seedMatch?.purchaseUnit || (ing.unit === "L" ? "liter" : ing.unit || "pcs");
  const baseUnit = ing.baseUnit || seedMatch?.baseUnit || (purchaseUnit === "liter" ? "ml" : purchaseUnit === "kg" ? "gram" : "pcs");
  const conversionFactor = Math.max(
    1,
    Number(ing.conversionFactor ?? seedMatch?.conversionFactor ?? getDefaultConversion(purchaseUnit, baseUnit)) || 1
  );
  const stockBase =
    ing.stockBase !== undefined
      ? Math.max(0, Number(ing.stockBase) || 0)
      : convertToBaseUnit(ing.currentStock ?? seedMatch?.currentStock ?? 0, conversionFactor);
  const minStockBase =
    ing.minStockBase !== undefined
      ? Math.max(0, Number(ing.minStockBase) || 0)
      : seedMatch?.minStockBase ?? convertToBaseUnit(1, conversionFactor);
  const currentStock = Number((stockBase / conversionFactor).toFixed(2));
  const unit = ing.unit || seedMatch?.unit || forecastUnitFromPurchase(purchaseUnit);

  return {
    ...seedMatch,
    ...ing,
    category: ing.category || seedMatch?.category || "Umum",
    unit,
    purchaseUnit,
    baseUnit,
    conversionFactor,
    stockBase,
    minStockBase,
    currentStock,
    avgDailyUsage: Number(ing.avgDailyUsage ?? seedMatch?.avgDailyUsage ?? 1) || 1,
    weeklyNeedEstimate: Number(ing.weeklyNeedEstimate ?? seedMatch?.weeklyNeedEstimate ?? 7) || 7,
    dailySeries: Array.isArray(ing.dailySeries) && ing.dailySeries.length > 0
      ? ing.dailySeries
      : seedMatch?.dailySeries || buildDefaultDailySeries(1)
  };
}

function normalizeLoadedState(rawSaved) {
  if (!rawSaved) return DEFAULT_STATE;
  const merged = { ...DEFAULT_STATE, ...rawSaved };
  const isLegacySchema = !Array.isArray(rawSaved.ingredientLogs);

  let normalizedIngredients = (merged.ingredients || INITIAL_INGREDIENTS_FORECAST).map(normalizeIngredient);
  if (isLegacySchema) {
    const existingIds = new Set(normalizedIngredients.map((i) => i.id));
    for (const seedIng of INITIAL_INGREDIENTS_FORECAST) {
      if (!existingIds.has(seedIng.id)) {
        normalizedIngredients.push(normalizeIngredient(seedIng));
      }
    }
  }

  const normalizedMenus = (merged.menus || MENU_CATALOG).map((m) => {
    if (Array.isArray(m.recipe)) return m;
    const seedMenu = MENU_CATALOG.find((sm) => sm.id === m.id);
    return { ...m, recipe: seedMenu?.recipe || [] };
  });

  const normalizedMembers = (merged.members || INITIAL_MEMBERS).map((m) => ({
    ...m,
    pass: m.pass || "member123"
  }));

  const normalizedStaffs = (merged.staffs || INITIAL_STAFFS).map((s) => ({
    ...s,
    pass: s.pass || (s.role === "admin" ? "admin123" : "kasir123")
  }));

  return {
    ...merged,
    members: normalizedMembers,
    staffs: normalizedStaffs,
    ingredients: normalizedIngredients,
    menus: normalizedMenus,
    ingredientLogs: Array.isArray(merged.ingredientLogs) ? merged.ingredientLogs : [],
    operationalClosings: Array.isArray(merged.operationalClosings)
      ? merged.operationalClosings
      : INITIAL_OPERATIONAL_CLOSINGS
  };
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback to default
  }
  return null;
}

const DEFAULT_STATE = {
  session: null,
  customerSession: null,
  staffs: INITIAL_STAFFS,
  members: INITIAL_MEMBERS,
  menus: MENU_CATALOG,
  battlePass: INITIAL_BATTLE_PASS,
  missions: INITIAL_MISSIONS,
  achievements: INITIAL_ACHIEVEMENTS,
  rewards: INITIAL_REWARDS,
  roulettePrizes: INITIAL_ROULETTE_PRIZES,
  vouchers: INITIAL_VOUCHERS,
  rouletteLogs: [],
  promos: INITIAL_PROMOS,
  transactions: INITIAL_TRANSACTIONS,
  ingredients: INITIAL_INGREDIENTS_FORECAST,
  ingredientLogs: [],
  operationalClosings: INITIAL_OPERATIONAL_CLOSINGS,
  conversionRatio: {
    idrPerUnit: 1000,
    pointsPerUnit: 1,
    xpPerUnit: 2
  }
};

const LoyaltyContext = createContext(null);

export function LoyaltyProvider({ children }) {
  const saved = useMemo(() => loadInitialState(), []);
  const [state, setState] = useState(() => normalizeLoadedState(saved));
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const pushToast = (message, variant = "success") => {
    const id = uid("toast");
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  // --- STAFF AUTH ---
  const loginStaff = (email, password) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (!cleanEmail || !cleanPass) {
      return { ok: false, error: "Email dan kata sandi wajib diisi." };
    }
    const staff = state.staffs.find(
      (s) => s.email.toLowerCase() === cleanEmail && s.pass === cleanPass
    );
    if (!staff) return { ok: false, error: "Email atau kata sandi staff tidak valid." };
    if (!staff.active) return { ok: false, error: "Akun staff sedang dinonaktifkan oleh Admin." };

    const session = {
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      code: staff.code
    };
    setState((prev) => ({ ...prev, session }));
    pushToast(`Masuk sebagai ${staff.name} (${staff.role.toUpperCase()}).`);
    return { ok: true, session };
  };

  const logoutStaff = () => {
    setState((prev) => ({ ...prev, session: null }));
    pushToast("Sesi staff ditutup.");
  };

  // --- CUSTOMER AUTH & PROFILE ---
  const loginCustomer = (email, password) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPass = String(password || "");
    if (!cleanEmail || !cleanPass) {
      return { ok: false, error: "Email dan kata sandi wajib diisi." };
    }
    const member = state.members.find(
      (m) => m.email.toLowerCase() === cleanEmail && (m.pass || "member123") === cleanPass
    );
    if (!member) return { ok: false, error: "Email atau kata sandi member tidak sesuai." };
    if (member.active === false) return { ok: false, error: "Akun member sedang dinonaktifkan." };

    const customerSession = { memberId: member.id, email: member.email, role: "customer" };
    setState((prev) => ({ ...prev, customerSession }));
    pushToast(`Selamat datang kembali, ${member.name}.`);
    return { ok: true, member };
  };

  const registerCustomer = ({ name, email, phone, password }) => {
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPhone = String(phone || "").trim();
    const cleanPass = String(password || "");

    if (!cleanName || !cleanEmail.includes("@") || cleanPass.length < 6) {
      return { ok: false, error: "Nama lengkap, email valid, dan kata sandi min. 6 karakter wajib diisi." };
    }
    if (state.members.some((m) => m.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: "Email sudah terdaftar sebagai member Ilmora Cafe." };
    }

    const nextNum = state.members.length + 1;
    const newId = `ILM-${String(nextNum).padStart(3, "0")}`;
    const newMember = {
      id: newId,
      name: cleanName,
      email: cleanEmail,
      pass: cleanPass,
      phone: cleanPhone || "-",
      tier: "Bronze",
      points: 100,
      xp: 0,
      passXp: 0,
      dailyXp: 0,
      monthlyXp: 0,
      visits: 0,
      joinDate: fmtDate(Date.now()),
      active: true,
      claimedTierIds: [],
      missionProgress: {},
      unlockedAchievements: ["ach-1"]
    };

    const customerSession = { memberId: newId, email: cleanEmail, role: "customer" };
    setState((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
      customerSession
    }));
    pushToast(`Pendaftaran berhasil! Bonus +100 Poin untuk member baru (${newId}).`);
    return { ok: true, member: newMember };
  };

  const logoutCustomer = () => {
    setState((prev) => ({ ...prev, customerSession: null }));
    pushToast("Anda telah keluar dari portal member.");
  };

  const updateCustomerProfile = ({ name, phone }) => {
    const memberId = state.customerSession?.memberId;
    if (!memberId) return { ok: false, error: "Sesi member tidak ditemukan." };
    if (!String(name || "").trim()) {
      return { ok: false, error: "Nama tampilan tidak boleh kosong." };
    }
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, name: name.trim(), phone: String(phone || "").trim() || "-" } : m
      )
    }));
    pushToast("Profil member berhasil diperbarui.");
    return { ok: true };
  };

  // --- CUSTOMER GAMIFICATION ACTIONS ---
  const claimMission = (missionId) => {
    const memberId = state.customerSession?.memberId;
    const member = state.members.find((m) => m.id === memberId);
    const mission = state.missions.find((ms) => ms.id === missionId);
    if (!member || !mission) return { ok: false, error: "Data misi atau member tidak ditemukan." };

    const prog = member.missionProgress?.[missionId] || { current: 0, claimed: false };
    if (prog.claimed) return { ok: false, error: "Hadiah misi ini sudah diklaim pada periode berjalan." };
    if (prog.current < mission.targetValue) {
      return { ok: false, error: "Syarat misi belum terpenuhi." };
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (m.id !== memberId) return m;
        const nextXp = m.xp + mission.rewardXp;
        return {
          ...m,
          points: m.points + mission.rewardPoints,
          xp: nextXp,
          passXp: (m.passXp || 0) + mission.rewardXp,
          dailyXp: (m.dailyXp || 0) + mission.rewardXp,
          monthlyXp: (m.monthlyXp || 0) + mission.rewardXp,
          tier: tierFromXp(nextXp),
          missionProgress: {
            ...(m.missionProgress || {}),
            [missionId]: { ...prog, claimed: true }
          }
        };
      })
    }));

    pushToast(`Misi selesai! +${mission.rewardPoints} Poin dan +${mission.rewardXp} Pass XP masuk ke akun.`);
    return { ok: true };
  };

  const claimBattlePassTier = (tierId) => {
    const memberId = state.customerSession?.memberId;
    const member = state.members.find((m) => m.id === memberId);
    const tier = state.battlePass.tiers.find((t) => t.id === tierId);
    if (!member || !tier) return { ok: false, error: "Level Battle Pass tidak ditemukan." };

    if ((member.claimedTierIds || []).includes(tierId)) {
      return { ok: false, error: "Reward level ini sudah pernah diklaim." };
    }
    if ((member.passXp || 0) < tier.requiredXp) {
      return { ok: false, error: `Pass XP belum mencukupi (butuh ${tier.requiredXp} XP).` };
    }

    let issuedVoucher = null;
    if (tier.rewardType === "voucher") {
      issuedVoucher = {
        id: uid("vc"),
        code: `ILM-BP${tier.level}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        label: tier.rewardLabel,
        memberId: member.id,
        memberName: member.name,
        sourceType: "battle_pass",
        used: false,
        expiresAt: Date.now() + 21 * 86400000,
        usedAt: null,
        redeemedBy: null
      };
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (m.id !== memberId) return m;
        return {
          ...m,
          points: tier.rewardType === "points" ? m.points + Number(tier.rewardValue || 0) : m.points,
          claimedTierIds: [...(m.claimedTierIds || []), tierId]
        };
      }),
      vouchers: issuedVoucher ? [issuedVoucher, ...prev.vouchers] : prev.vouchers
    }));

    pushToast(`Reward Level ${tier.level} (${tier.rewardLabel}) berhasil diklaim!`);
    return { ok: true, voucher: issuedVoucher };
  };

  const spinRoulette = () => {
    const memberId = state.customerSession?.memberId;
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return { ok: false, error: "Silakan login sebagai member terlebih dahulu." };
    if (member.points < ROULETTE_SPIN_COST) {
      return { ok: false, error: `Poin tidak mencukupi. Dibutuhkan ${ROULETTE_SPIN_COST} Poin untuk memutar roda.` };
    }
    if (!state.roulettePrizes.length) {
      return { ok: false, error: "Belum ada segmen hadiah Roulette aktif." };
    }

    // Server-authoritative weighted selection
    const totalWeight = state.roulettePrizes.reduce((s, p) => s + Number(p.weight || 1), 0);
    let roll = Math.random() * totalWeight;
    let winningIndex = 0;
    for (let i = 0; i < state.roulettePrizes.length; i++) {
      roll -= Number(state.roulettePrizes[i].weight || 1);
      if (roll <= 0) {
        winningIndex = i;
        break;
      }
    }
    const prize = state.roulettePrizes[winningIndex];
    let issuedVoucher = null;

    if (prize.type === "voucher") {
      issuedVoucher = {
        id: uid("vc"),
        code: `ILM-WHL-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        label: prize.label,
        memberId: member.id,
        memberName: member.name,
        sourceType: "roulette",
        used: false,
        expiresAt: Date.now() + 14 * 86400000,
        usedAt: null,
        redeemedBy: null
      };
    }

    const spinEntry = {
      id: uid("spin"),
      memberId: member.id,
      prizeId: prize.id,
      label: prize.label,
      type: prize.type,
      value: prize.value,
      colorHex: prize.colorHex || "#286B80",
      textColor: prize.textColor || "#FFFFFF",
      createdAt: Date.now()
    };

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (m.id !== memberId) return m;
        const bonusPts = prize.type === "points" ? Number(prize.value || 0) : 0;
        return {
          ...m,
          points: m.points - ROULETTE_SPIN_COST + bonusPts
        };
      }),
      vouchers: issuedVoucher ? [issuedVoucher, ...prev.vouchers] : prev.vouchers,
      rouletteLogs: [spinEntry, ...(prev.rouletteLogs || [])].slice(0, 20)
    }));

    return { ok: true, winningIndex, prize, voucher: issuedVoucher };
  };

  const redeemCatalogReward = (rewardId) => {
    const memberId = state.customerSession?.memberId;
    const member = state.members.find((m) => m.id === memberId);
    const reward = state.rewards.find((r) => r.id === rewardId);
    if (!member || !reward) return { ok: false, error: "Data reward atau member tidak ditemukan." };
    if (member.points < reward.cost) {
      return { ok: false, error: `Poin Anda kurang (${member.points} / ${reward.cost} Poin).` };
    }

    const voucher = {
      id: uid("vc"),
      code: `ILM-CAT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      label: reward.name,
      memberId: member.id,
      memberName: member.name,
      sourceType: "redeem",
      used: false,
      expiresAt: Date.now() + Number(reward.validDays || 14) * 86400000,
      usedAt: null,
      redeemedBy: null
    };

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, points: m.points - reward.cost } : m
      ),
      vouchers: [voucher, ...prev.vouchers]
    }));

    pushToast(`Penukaran ${reward.name} berhasil. Voucher QR siap dipakai di kasir.`);
    return { ok: true, voucher };
  };

  // --- KASIR & ADMIN ACTIONS ---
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

  const createTransaction = ({ memberId, isGuest, cartItems, customAmount }) => {
    const totalFromCart = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const amount = Number(customAmount) > 0 ? Number(customAmount) : totalFromCart;

    if (!amount || amount <= 0) {
      return { ok: false, error: "Pilih minimal 1 menu atau masukkan nominal transaksi lebih dari Rp 0." };
    }

    const member = !isGuest ? state.members.find((m) => m.id === memberId) : null;
    if (!isGuest && !member) {
      return { ok: false, error: "Member tidak ditemukan. Periksa ID Member atau aktifkan mode Non-Member." };
    }

    const { idrPerUnit, pointsPerUnit, xpPerUnit } = state.conversionRatio;
    const units = Math.floor(amount / Math.max(1, idrPerUnit));
    const pointsEarned = isGuest ? 0 : units * pointsPerUnit;
    const xpEarned = isGuest ? 0 : units * xpPerUnit;

    // Validasi ketersediaan stok bahan baku berdasarkan resep item menu di keranjang
    const neededByIngredient = calculateRecipeNeeds(cartItems, state.menus);
    const neededEntries = Object.entries(neededByIngredient);
    const insufficientList = [];
    const lowAfterTxList = [];

    for (const [ingId, needed] of neededEntries) {
      const ing = state.ingredients.find((item) => item.id === ingId);
      if (!ing) {
        insufficientList.push(`Bahan baku (${ingId}) tidak ditemukan`);
        continue;
      }
      const available = Number(ing.stockBase ?? 0);
      if (available < needed) {
        insufficientList.push(
          `${ing.name} (butuh ${formatBaseQuantity(needed, ing.baseUnit)}, sisa ${formatBaseQuantity(available, ing.baseUnit)})`
        );
      } else {
        const afterStock = available - needed;
        const minStock = Number(ing.minStockBase ?? 0);
        if (afterStock === 0 || (minStock > 0 && afterStock <= minStock)) {
          lowAfterTxList.push(
            `${ing.name} sisa ${formatBaseQuantity(afterStock, ing.baseUnit)}`
          );
        }
      }
    }

    if (insufficientList.length > 0) {
      return {
        ok: false,
        error: `Stok bahan baku tidak mencukupi: ${insufficientList.join("; ")}. Silakan restok terlebih dahulu di menu Bahan Baku.`
      };
    }

    const itemsSummary =
      cartItems.length > 0
        ? cartItems.map((i) => `${i.qty}x ${i.name}`).join(", ")
        : "Transaksi Nominal Kasir";

    const receiptNo = `TRX-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${String(state.transactions.length + 1).padStart(2, "0")}`;
    const cashierName = state.session?.name || "Kasir Ilmora";
    const now = Date.now();

    const ingredientDeductions = neededEntries
      .map(([ingId, needed]) => {
        const ing = state.ingredients.find((item) => item.id === ingId);
        if (!ing) return null;
        const beforeBase = Number(ing.stockBase ?? 0);
        const afterBase = Math.max(0, Math.round((beforeBase - needed) * 100) / 100);
        return {
          ingredientId: ing.id,
          ingredientName: ing.name,
          baseUnit: ing.baseUnit,
          purchaseUnit: ing.purchaseUnit,
          conversionFactor: ing.conversionFactor,
          deductedBase: needed,
          beforeBase,
          afterBase
        };
      })
      .filter(Boolean);

    const tx = {
      id: uid("tx"),
      receiptNo,
      memberId: member ? member.id : null,
      memberName: member ? member.name : "Pelanggan Non-Member",
      isGuest: Boolean(isGuest),
      itemsSummary,
      amount,
      pointsEarned,
      xpEarned,
      cashierName,
      ingredientDeductions,
      createdAt: now
    };

    let updatedMember = null;
    setState((prev) => {
      const nextMembers = prev.members.map((m) => {
        if (!member || m.id !== member.id) return m;
        const nextXp = m.xp + xpEarned;
        const nextProg = { ...(m.missionProgress || {}) };
        for (const ms of prev.missions) {
          const cur = nextProg[ms.id] || { current: 0, claimed: false };
          if (cur.claimed) continue;
          if (ms.ruleType === "tx_count") {
            nextProg[ms.id] = { ...cur, current: Math.min(ms.targetValue, cur.current + 1) };
          } else if (ms.ruleType === "min_spend" && amount >= ms.targetValue) {
            nextProg[ms.id] = { ...cur, current: ms.targetValue };
          } else if (ms.ruleType === "category_combo" && cartItems.length > 0) {
            const hasCoffee = cartItems.some((c) => c.cat === "coffee");
            const hasPastry = cartItems.some((c) => c.cat === "pastry");
            if (hasCoffee && hasPastry) {
              nextProg[ms.id] = { ...cur, current: ms.targetValue };
            }
          }
        }
        updatedMember = {
          ...m,
          points: m.points + pointsEarned,
          xp: nextXp,
          passXp: (m.passXp || 0) + xpEarned,
          dailyXp: (m.dailyXp || 0) + xpEarned,
          monthlyXp: (m.monthlyXp || 0) + xpEarned,
          tier: tierFromXp(nextXp),
          visits: m.visits + 1,
          missionProgress: nextProg
        };
        return updatedMember;
      });
      const nextStaffs = prev.staffs.map((s) =>
        s.id === prev.session?.id ? { ...s, servedCount: (s.servedCount || 0) + 1 } : s
      );
      const nextIngredients = prev.ingredients.map((ing) => {
        const needed = neededByIngredient[ing.id];
        if (!needed) return ing;
        const nextBase = Math.max(0, Math.round((Number(ing.stockBase ?? 0) - needed) * 100) / 100);
        const factor = Math.max(1, Number(ing.conversionFactor) || 1);
        return {
          ...ing,
          stockBase: nextBase,
          currentStock: Number((nextBase / factor).toFixed(2))
        };
      });
      const newLogs = ingredientDeductions.map((d) => ({
        id: uid("ilog"),
        ingredientId: d.ingredientId,
        ingredientName: d.ingredientName,
        type: "usage",
        deltaBase: -d.deductedBase,
        afterBase: d.afterBase,
        baseUnit: d.baseUnit,
        note: `Pemakaian transaksi ${receiptNo} (${itemsSummary})`,
        actorName: cashierName,
        createdAt: now
      }));
      return {
        ...prev,
        members: nextMembers,
        staffs: nextStaffs,
        ingredients: nextIngredients,
        ingredientLogs: [...newLogs, ...(prev.ingredientLogs || [])].slice(0, 60),
        transactions: [tx, ...prev.transactions]
      };
    });

    pushToast(
      isGuest
        ? "Transaksi Non-Member berhasil dicatat."
        : `Transaksi berhasil. +${pointsEarned} Poin & +${xpEarned} XP masuk ke ${member.name}.`
    );

    if (lowAfterTxList.length > 0) {
      pushToast(`Peringatan stok menipis: ${lowAfterTxList.join(", ")}.`, "error");
    }

    return { ok: true, transaction: tx, memberAfter: updatedMember, ingredientDeductions };
  };

  const lookupVoucher = (rawInput) => {
    const parsed = parseIlmoraQR(rawInput);
    const code = parsed?.code ? parsed.code.toUpperCase() : String(rawInput || "").trim().toUpperCase();
    if (!code) return null;
    return state.vouchers.find((v) => v.code.toUpperCase() === code) || null;
  };

  const redeemVoucher = (rawInput) => {
    const voucher = lookupVoucher(rawInput);
    if (!voucher) return { ok: false, error: "Kode voucher tidak ditemukan di sistem." };
    if (voucher.used) return { ok: false, error: `Voucher ${voucher.code} sudah pernah dipakai.` };
    if (isVoucherExpired(voucher)) return { ok: false, error: `Voucher ${voucher.code} sudah kedaluwarsa.` };

    const updated = {
      ...voucher,
      used: true,
      usedAt: Date.now(),
      redeemedBy: state.session?.name || "Kasir"
    };

    setState((prev) => ({
      ...prev,
      vouchers: prev.vouchers.map((v) => (v.id === voucher.id ? updated : v))
    }));
    pushToast(`Voucher ${voucher.label} (${voucher.code}) berhasil digunakan.`);
    return { ok: true, voucher: updated };
  };

  const adjustMember = (memberId, { deltaPoints = 0, deltaXp = 0, active, newPassword }) => {
    const cleanPass = typeof newPassword === "string" ? newPassword.trim() : "";
    if (cleanPass && cleanPass.length < 6) {
      return { ok: false, error: "Kata sandi member minimal 6 karakter." };
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (m.id !== memberId) return m;
        const nextPoints = Math.max(0, m.points + Number(deltaPoints || 0));
        const nextXp = Math.max(0, m.xp + Number(deltaXp || 0));
        return {
          ...m,
          points: nextPoints,
          xp: nextXp,
          tier: tierFromXp(nextXp),
          active: typeof active === "boolean" ? active : m.active,
          pass: cleanPass || m.pass || "member123"
        };
      })
    }));
    pushToast(
      cleanPass
        ? `Data & kata sandi member ${memberId} diperbarui.`
        : `Data member ${memberId} diperbarui.`
    );
    return { ok: true };
  };

  const addStaff = ({ name, email, pass, role }) => {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!name.trim() || !cleanEmail.includes("@") || String(pass || "").length < 6) {
      return { ok: false, error: "Nama, email valid, dan kata sandi min. 6 karakter wajib diisi." };
    }
    if (state.staffs.some((s) => s.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: "Email staff sudah terdaftar." };
    }
    const newStaff = {
      id: uid("st"),
      code: String(state.staffs.length + 1).padStart(2, "0"),
      name: name.trim(),
      email: cleanEmail,
      pass,
      role: role === "admin" ? "admin" : "kasir",
      active: true,
      servedCount: 0
    };
    setState((prev) => ({ ...prev, staffs: [...prev.staffs, newStaff] }));
    pushToast(`Akun ${newStaff.role} untuk ${newStaff.name} ditambahkan.`);
    return { ok: true };
  };

  const updateStaff = (staffId, { name, pass, role }) => {
    const target = state.staffs.find((s) => s.id === staffId);
    if (!target) return { ok: false, error: "Akun staff tidak ditemukan." };

    const cleanName = String(name ?? target.name).trim();
    const cleanPass = String(pass ?? "").trim();

    if (!cleanName) {
      return { ok: false, error: "Nama lengkap staff wajib diisi." };
    }
    if (cleanPass && cleanPass.length < 6) {
      return { ok: false, error: "Kata sandi minimal 6 karakter." };
    }

    const nextRole =
      staffId === state.session?.id
        ? target.role
        : role === "admin"
        ? "admin"
        : role === "kasir"
        ? "kasir"
        : target.role;

    const nextPass = cleanPass || target.pass;

    setState((prev) => ({
      ...prev,
      staffs: prev.staffs.map((s) =>
        s.id === staffId
          ? { ...s, name: cleanName, pass: nextPass, role: nextRole }
          : s
      ),
      session:
        prev.session?.id === staffId
          ? { ...prev.session, name: cleanName }
          : prev.session
    }));

    pushToast(`Akun staff ${cleanName} berhasil diperbarui.`);
    return { ok: true };
  };

  const deleteStaff = (staffId) => {
    if (staffId === state.session?.id) {
      pushToast("Tidak dapat menghapus akun yang sedang dipakai login.", "error");
      return { ok: false, error: "Tidak dapat menghapus akun yang sedang dipakai login." };
    }
    const target = state.staffs.find((s) => s.id === staffId);
    if (!target) return { ok: false, error: "Akun staff tidak ditemukan." };
    setState((prev) => ({
      ...prev,
      staffs: prev.staffs.filter((s) => s.id !== staffId)
    }));
    pushToast(`Akun staff "${target.name}" dihapus.`);
    return { ok: true };
  };

  const toggleStaffActive = (staffId) => {
    if (staffId === state.session?.id) {
      pushToast("Tidak dapat menonaktifkan akun yang sedang dipakai login.", "error");
      return;
    }
    setState((prev) => ({
      ...prev,
      staffs: prev.staffs.map((s) => (s.id === staffId ? { ...s, active: !s.active } : s))
    }));
    pushToast("Status akun staff diperbarui.");
  };

  const updateBattlePass = (payload) => {
    if (!payload.name?.trim() || !payload.startDate || !payload.endDate) {
      return { ok: false, error: "Nama Season, tanggal mulai, dan deadline wajib diisi." };
    }
    if (payload.endDate <= payload.startDate) {
      return { ok: false, error: "Tanggal berakhir harus lebih besar dari tanggal mulai." };
    }
    setState((prev) => ({ ...prev, battlePass: { ...prev.battlePass, ...payload } }));
    pushToast("Pengaturan Season Battle Pass disimpan.");
    return { ok: true };
  };

  const savePassTier = (tier) => {
    if (!tier.level || Number(tier.level) < 1 || !tier.rewardLabel?.trim()) {
      return { ok: false, error: "Level dan label hadiah wajib diisi." };
    }
    setState((prev) => {
      const existing = prev.battlePass.tiers.some((t) => t.id === tier.id);
      const nextTiers = existing
        ? prev.battlePass.tiers.map((t) => (t.id === tier.id ? tier : t))
        : [...prev.battlePass.tiers, { ...tier, id: uid("tier") }];
      nextTiers.sort((a, b) => Number(a.level) - Number(b.level));
      return { ...prev, battlePass: { ...prev.battlePass, tiers: nextTiers } };
    });
    pushToast("Reward level Battle Pass disimpan.");
    return { ok: true };
  };

  const deletePassTier = (tierId) => {
    setState((prev) => ({
      ...prev,
      battlePass: {
        ...prev.battlePass,
        tiers: prev.battlePass.tiers.filter((t) => t.id !== tierId)
      }
    }));
    pushToast("Reward level Battle Pass dihapus.");
  };

  const saveMission = (mission) => {
    if (!mission.title?.trim() || Number(mission.targetValue) <= 0) {
      return { ok: false, error: "Judul misi dan target > 0 wajib diisi." };
    }
    setState((prev) => {
      const exists = prev.missions.some((m) => m.id === mission.id);
      const next = exists
        ? prev.missions.map((m) => (m.id === mission.id ? mission : m))
        : [...prev.missions, { ...mission, id: uid("m") }];
      return { ...prev, missions: next };
    });
    pushToast("Konfigurasi misi disimpan.");
    return { ok: true };
  };

  const deleteMission = (id) => {
    setState((prev) => ({ ...prev, missions: prev.missions.filter((m) => m.id !== id) }));
    pushToast("Misi dihapus.");
  };

  const saveReward = (reward) => {
    if (!reward.name?.trim() || Number(reward.cost) <= 0) {
      return { ok: false, error: "Nama reward dan biaya poin > 0 wajib diisi." };
    }
    setState((prev) => {
      const exists = prev.rewards.some((r) => r.id === reward.id);
      const next = exists
        ? prev.rewards.map((r) => (r.id === reward.id ? reward : r))
        : [...prev.rewards, { ...reward, id: uid("rw") }];
      return { ...prev, rewards: next };
    });
    pushToast("Katalog reward diperbarui.");
    return { ok: true };
  };

  const deleteReward = (id) => {
    setState((prev) => ({ ...prev, rewards: prev.rewards.filter((r) => r.id !== id) }));
    pushToast("Reward dihapus dari katalog.");
  };

  const saveRoulettePrize = (prize) => {
    if (!prize.label?.trim() || Number(prize.weight) <= 0) {
      return { ok: false, error: "Label hadiah dan bobot probabilitas > 0 wajib diisi." };
    }
    setState((prev) => {
      const exists = prev.roulettePrizes.some((p) => p.id === prize.id);
      const next = exists
        ? prev.roulettePrizes.map((p) => (p.id === prize.id ? prize : p))
        : [...prev.roulettePrizes, { ...prize, id: uid("rp") }];
      return { ...prev, roulettePrizes: next };
    });
    pushToast("Segmen hadiah Roulette disimpan.");
    return { ok: true };
  };

  const deleteRoulettePrize = (id) => {
    setState((prev) => ({
      ...prev,
      roulettePrizes: prev.roulettePrizes.filter((p) => p.id !== id)
    }));
    pushToast("Segmen Roulette dihapus.");
  };

  const updateConversionRatio = (ratio) => {
    if (Number(ratio.idrPerUnit) <= 0 || Number(ratio.pointsPerUnit) < 0 || Number(ratio.xpPerUnit) < 0) {
      return { ok: false, error: "Nilai rasio konversi tidak valid." };
    }
    setState((prev) => ({ ...prev, conversionRatio: ratio }));
    pushToast("Rasio perolehan Poin & XP diperbarui.");
    return { ok: true };
  };

  const savePromo = (promo) => {
    if (!promo.title?.trim() || !promo.code?.trim() || !promo.startDate || !promo.expiresAt) {
      return { ok: false, error: "Judul promo, kode, tanggal mulai, dan tanggal kedaluwarsa wajib diisi." };
    }
    if (promo.expiresAt < promo.startDate) {
      return { ok: false, error: "Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal mulai." };
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    if (!promo.id && promo.expiresAt < todayStr) {
      return { ok: false, error: "Tanggal kedaluwarsa promo baru tidak boleh sudah lewat." };
    }
    setState((prev) => {
      const exists = prev.promos.some((p) => p.id === promo.id);
      const clean = { ...promo, code: promo.code.trim().toUpperCase() };
      const next = exists
        ? prev.promos.map((p) => (p.id === promo.id ? clean : p))
        : [{ ...clean, id: uid("pr") }, ...prev.promos];
      return { ...prev, promos: next };
    });
    pushToast("Promo dan siaran informasi berhasil disimpan.");
    return { ok: true };
  };

  const deletePromo = (id) => {
    setState((prev) => ({ ...prev, promos: prev.promos.filter((p) => p.id !== id) }));
    pushToast("Promo dihapus.");
  };

  const updateIngredientStock = (id, nextStock) => {
    const val = Number(nextStock);
    if (Number.isNaN(val) || val < 0) {
      return { ok: false, error: "Stok tidak boleh negatif." };
    }
    setState((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing) => {
        if (ing.id !== id) return ing;
        const factor = Math.max(1, Number(ing.conversionFactor) || 1);
        return {
          ...ing,
          currentStock: val,
          stockBase: convertToBaseUnit(val, factor)
        };
      })
    }));
    pushToast("Simulasi stok bahan baku diperbarui.");
    return { ok: true };
  };

  const addIngredient = ({
    name,
    category = "Umum",
    purchaseUnit = "liter",
    baseUnit = "ml",
    conversionFactor = 1000,
    initialPurchaseQty = 0,
    initialBaseQty = null,
    minStockBase = 0
  }) => {
    const cleanName = String(name || "").trim();
    const factor = Number(conversionFactor);
    const minBase = Number(minStockBase);

    if (!cleanName) {
      return { ok: false, error: "Nama bahan baku wajib diisi." };
    }
    if (Number.isNaN(factor) || factor < 1) {
      return { ok: false, error: "Nilai konversi harus minimal 1." };
    }
    if (state.ingredients.some((i) => i.name.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, error: `Bahan baku "${cleanName}" sudah terdaftar.` };
    }

    const stockBase =
      initialBaseQty !== null && initialBaseQty !== "" && !Number.isNaN(Number(initialBaseQty))
        ? Math.max(0, Math.round(Number(initialBaseQty) * 100) / 100)
        : Math.max(0, convertToBaseUnit(initialPurchaseQty, factor));

    const newIng = normalizeIngredient({
      id: uid("ing"),
      name: cleanName,
      category: String(category || "Umum").trim() || "Umum",
      unit: forecastUnitFromPurchase(purchaseUnit),
      purchaseUnit,
      baseUnit,
      conversionFactor: factor,
      stockBase,
      minStockBase: Number.isNaN(minBase) || minBase < 0 ? 0 : minBase,
      avgDailyUsage: 1,
      weeklyNeedEstimate: 7,
      dailySeries: buildDefaultDailySeries(1)
    });

    const logEntry =
      stockBase > 0
        ? {
            id: uid("ilog"),
            ingredientId: newIng.id,
            ingredientName: newIng.name,
            type: "restock",
            deltaBase: stockBase,
            afterBase: stockBase,
            baseUnit: newIng.baseUnit,
            note: `Stok awal (${formatIngredientEquivalent(stockBase, newIng)})`,
            actorName: state.session?.name || "Staff",
            createdAt: Date.now()
          }
        : null;

    setState((prev) => ({
      ...prev,
      ingredients: [newIng, ...prev.ingredients],
      ingredientLogs: logEntry
        ? [logEntry, ...(prev.ingredientLogs || [])].slice(0, 60)
        : prev.ingredientLogs || []
    }));
    pushToast(`Bahan baku "${newIng.name}" ditambahkan (${formatBaseQuantity(stockBase, newIng.baseUnit)}).`);
    return { ok: true, ingredient: newIng };
  };

  const updateIngredient = (id, payload) => {
    const target = state.ingredients.find((i) => i.id === id);
    if (!target) return { ok: false, error: "Bahan baku tidak ditemukan." };

    const cleanName = String(payload.name ?? target.name).trim();
    const purchaseUnit = payload.purchaseUnit ?? target.purchaseUnit;
    const baseUnit = payload.baseUnit ?? target.baseUnit;
    const factor = Number(payload.conversionFactor ?? target.conversionFactor);
    const nextStockBase =
      payload.stockBase !== undefined ? Number(payload.stockBase) : Number(target.stockBase);
    const nextMinBase =
      payload.minStockBase !== undefined ? Number(payload.minStockBase) : Number(target.minStockBase);

    if (!cleanName) return { ok: false, error: "Nama bahan baku tidak boleh kosong." };
    if (Number.isNaN(factor) || factor < 1) {
      return { ok: false, error: "Nilai konversi harus minimal 1." };
    }
    if (Number.isNaN(nextStockBase) || nextStockBase < 0) {
      return { ok: false, error: "Stok tidak boleh bernilai negatif." };
    }
    if (Number.isNaN(nextMinBase) || nextMinBase < 0) {
      return { ok: false, error: "Batas stok minimum tidak boleh bernilai negatif." };
    }
    if (
      state.ingredients.some(
        (i) => i.id !== id && i.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      return { ok: false, error: `Nama bahan baku "${cleanName}" sudah digunakan.` };
    }

    const delta = Math.round((nextStockBase - Number(target.stockBase ?? 0)) * 100) / 100;
    const updated = normalizeIngredient({
      ...target,
      name: cleanName,
      category: String(payload.category ?? target.category ?? "Umum").trim() || "Umum",
      unit: forecastUnitFromPurchase(purchaseUnit),
      purchaseUnit,
      baseUnit,
      conversionFactor: factor,
      stockBase: Math.round(nextStockBase * 100) / 100,
      minStockBase: Math.round(nextMinBase * 100) / 100
    });

    const logEntry =
      delta !== 0
        ? {
            id: uid("ilog"),
            ingredientId: updated.id,
            ingredientName: updated.name,
            type: "adjustment",
            deltaBase: delta,
            afterBase: updated.stockBase,
            baseUnit: updated.baseUnit,
            note: payload.note?.trim() || "Penyesuaian data / stok bahan baku",
            actorName: state.session?.name || "Staff",
            createdAt: Date.now()
          }
        : null;

    setState((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((i) => (i.id === id ? updated : i)),
      ingredientLogs: logEntry
        ? [logEntry, ...(prev.ingredientLogs || [])].slice(0, 60)
        : prev.ingredientLogs || []
    }));
    pushToast(`Data bahan baku "${updated.name}" berhasil diperbarui.`);
    return { ok: true, ingredient: updated };
  };

  const restockIngredient = (id, { amount, inputMode = "purchase", note = "" }) => {
    const ing = state.ingredients.find((i) => i.id === id);
    if (!ing) return { ok: false, error: "Bahan baku tidak ditemukan." };

    const qty = Number(amount);
    if (Number.isNaN(qty) || qty <= 0) {
      return { ok: false, error: "Jumlah pembelian/restok harus lebih dari 0." };
    }

    const factor = Math.max(1, Number(ing.conversionFactor) || 1);
    const addedBase =
      inputMode === "base"
        ? Math.round(qty * 100) / 100
        : convertToBaseUnit(qty, factor);
    const nextBase = Math.round((Number(ing.stockBase ?? 0) + addedBase) * 100) / 100;
    const nextCurrent = Number((nextBase / factor).toFixed(2));

    const unitLabel = inputMode === "base" ? ing.baseUnit : ing.purchaseUnit;
    const defaultNote =
      inputMode === "base"
        ? `Restok +${formatBaseQuantity(addedBase, ing.baseUnit)}`
        : `Pembelian ${qty} ${unitLabel} (+${formatBaseQuantity(addedBase, ing.baseUnit)})`;

    const logEntry = {
      id: uid("ilog"),
      ingredientId: ing.id,
      ingredientName: ing.name,
      type: "restock",
      deltaBase: addedBase,
      afterBase: nextBase,
      baseUnit: ing.baseUnit,
      note: note.trim() || defaultNote,
      actorName: state.session?.name || "Staff",
      createdAt: Date.now()
    };

    setState((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item) =>
        item.id === id
          ? { ...item, stockBase: nextBase, currentStock: nextCurrent }
          : item
      ),
      ingredientLogs: [logEntry, ...(prev.ingredientLogs || [])].slice(0, 60)
    }));

    pushToast(
      `Restok ${ing.name} berhasil: +${formatBaseQuantity(addedBase, ing.baseUnit)} (Total: ${formatBaseQuantity(nextBase, ing.baseUnit)}).`
    );
    return { ok: true, addedBase, nextBase };
  };

  const deleteIngredient = (id) => {
    const ing = state.ingredients.find((i) => i.id === id);
    if (!ing) return;
    setState((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((i) => i.id !== id),
      menus: prev.menus.map((m) => ({
        ...m,
        recipe: Array.isArray(m.recipe)
          ? m.recipe.filter((r) => r.ingredientId !== id)
          : []
      }))
    }));
    pushToast(`Bahan baku "${ing.name}" dihapus.`);
  };

  const updateMenuRecipe = (menuId, recipeItems = []) => {
    const menu = state.menus.find((m) => m.id === menuId);
    if (!menu) return { ok: false, error: "Menu tidak ditemukan." };

    const mergedMap = new Map();
    for (const item of recipeItems) {
      if (!item?.ingredientId) continue;
      const amt = Number(item.amount);
      if (Number.isNaN(amt) || amt <= 0) {
        return { ok: false, error: "Takaran setiap bahan baku pada resep harus lebih dari 0." };
      }
      mergedMap.set(
        item.ingredientId,
        Math.round(((mergedMap.get(item.ingredientId) || 0) + amt) * 100) / 100
      );
    }

    const cleanRecipe = Array.from(mergedMap.entries()).map(([ingredientId, amount]) => ({
      ingredientId,
      amount
    }));

    setState((prev) => ({
      ...prev,
      menus: prev.menus.map((m) =>
        m.id === menuId ? { ...m, recipe: cleanRecipe } : m
      )
    }));
    pushToast(`Resep untuk menu "${menu.name}" berhasil disimpan.`);
    return { ok: true, recipe: cleanRecipe };
  };

  const submitOperationalClosing = ({ date, items = [], note = "", forceReopen = false }) => {
    const cleanDate = String(date || "").trim();
    if (!cleanDate) {
      return { ok: false, error: "Tanggal operasional wajib dipilih." };
    }
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: "Tidak ada bahan baku yang direkonsiliasi." };
    }

    const existing = (state.operationalClosings || []).find((c) => c.date === cleanDate);
    if (existing && !forceReopen) {
      return {
        ok: false,
        duplicate: true,
        existingClosing: existing,
        error: `Tutup operasional untuk tanggal ${cleanDate} sudah pernah dilakukan oleh ${existing.closedBy}. Konfirmasi tutup ulang jika ingin memperbarui rekonsiliasi.`
      };
    }

    const normalizedItems = [];
    for (const row of items) {
      const ing = state.ingredients.find((i) => i.id === row.ingredientId);
      if (!ing) continue;
      const systemStockBase = Math.max(0, Math.round(Number(ing.stockBase ?? 0) * 100) / 100);
      const actualStockBase = Number(row.actualStockBase);
      if (Number.isNaN(actualStockBase) || actualStockBase < 0) {
        return {
          ok: false,
          error: `Stok fisik aktual untuk "${ing.name}" harus berupa angka >= 0.`
        };
      }
      const roundedActual = Math.round(actualStockBase * 100) / 100;
      const varianceBase = Math.round((roundedActual - systemStockBase) * 100) / 100;
      const reason = varianceBase !== 0 ? String(row.reason || "").trim() : "";
      const reasonNote = varianceBase !== 0 ? String(row.reasonNote || "").trim() : "";

      if (varianceBase !== 0 && !reason) {
        return {
          ok: false,
          error: `Alasan selisih wajib dipilih untuk "${ing.name}" (selisih ${varianceBase > 0 ? "+" : ""}${formatBaseQuantity(varianceBase, ing.baseUnit)}).`
        };
      }
      if (varianceBase !== 0 && reason === "Lainnya" && !reasonNote) {
        return {
          ok: false,
          error: `Mohon isi catatan keterangan untuk alasan "Lainnya" pada "${ing.name}".`
        };
      }

      normalizedItems.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        baseUnit: ing.baseUnit,
        purchaseUnit: ing.purchaseUnit,
        conversionFactor: ing.conversionFactor,
        systemStockBase,
        actualStockBase: roundedActual,
        varianceBase,
        reason,
        reasonNote,
        restockToday: Number(row.restockToday || 0),
        usageToday: Number(row.usageToday || 0)
      });
    }

    const actorName = state.session?.name || "Staff";
    const actorRole = state.session?.role || "kasir";
    const now = Date.now();
    const discrepancyCount = normalizedItems.filter((i) => i.varianceBase !== 0).length;

    const closingRecord = {
      id: existing ? existing.id : uid("close"),
      date: cleanDate,
      closedAt: now,
      closedBy: actorName,
      closedByRole: actorRole,
      totalItems: normalizedItems.length,
      discrepancyCount,
      hasDiscrepancy: discrepancyCount > 0,
      note: String(note || "").trim(),
      revisionCount: existing ? (existing.revisionCount || 1) + 1 : 1,
      items: normalizedItems
    };

    const opnameLogs = normalizedItems
      .filter((i) => i.varianceBase !== 0)
      .map((i) => ({
        id: uid("ilog"),
        ingredientId: i.ingredientId,
        ingredientName: i.ingredientName,
        type: "opname",
        deltaBase: i.varianceBase,
        afterBase: i.actualStockBase,
        baseUnit: i.baseUnit,
        note: `Stock Opname (${cleanDate}): ${i.reason}${i.reasonNote ? ` · ${i.reasonNote}` : ""}`,
        actorName,
        createdAt: now
      }));

    setState((prev) => {
      const actualMap = new Map(normalizedItems.map((i) => [i.ingredientId, i.actualStockBase]));
      const nextIngredients = prev.ingredients.map((ing) => {
        if (!actualMap.has(ing.id)) return ing;
        const nextBase = actualMap.get(ing.id);
        const factor = Math.max(1, Number(ing.conversionFactor) || 1);
        return {
          ...ing,
          stockBase: nextBase,
          currentStock: Number((nextBase / factor).toFixed(2))
        };
      });

      const prevClosings = prev.operationalClosings || [];
      const nextClosings = existing
        ? prevClosings.map((c) => (c.date === cleanDate ? closingRecord : c))
        : [closingRecord, ...prevClosings];
      nextClosings.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

      return {
        ...prev,
        ingredients: nextIngredients,
        ingredientLogs: [...opnameLogs, ...(prev.ingredientLogs || [])].slice(0, 60),
        operationalClosings: nextClosings
      };
    });

    pushToast(
      discrepancyCount > 0
        ? `Tutup operasional ${cleanDate} disimpan (${discrepancyCount} bahan memiliki selisih stok).`
        : `Tutup operasional ${cleanDate} disimpan. Seluruh stok sesuai.`
    );
    return { ok: true, closing: closingRecord };
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState((prev) => ({
      ...DEFAULT_STATE,
      session: prev.session,
      customerSession: prev.customerSession
    }));
    pushToast("Data simulasi dikembalikan ke setelan awal.");
  };

  const currentMember = useMemo(() => {
    if (!state.customerSession?.memberId) return null;
    return state.members.find((m) => m.id === state.customerSession.memberId) || null;
  }, [state.members, state.customerSession]);

  const value = {
    ...state,
    currentMember,
    rouletteLogs: state.rouletteLogs || [],
    toasts,
    pushToast,
    loginStaff,
    logoutStaff,
    loginCustomer,
    registerCustomer,
    logoutCustomer,
    updateCustomerProfile,
    claimMission,
    claimBattlePassTier,
    spinRoulette,
    redeemCatalogReward,
    findMember,
    createTransaction,
    lookupVoucher,
    redeemVoucher,
    adjustMember,
    addStaff,
    updateStaff,
    deleteStaff,
    toggleStaffActive,
    updateBattlePass,
    savePassTier,
    deletePassTier,
    saveMission,
    deleteMission,
    saveReward,
    deleteReward,
    saveRoulettePrize,
    deleteRoulettePrize,
    updateConversionRatio,
    savePromo,
    deletePromo,
    updateIngredientStock,
    addIngredient,
    updateIngredient,
    restockIngredient,
    deleteIngredient,
    updateMenuRecipe,
    submitOperationalClosing,
    ingredientLogs: state.ingredientLogs || [],
    operationalClosings: state.operationalClosings || [],
    resetDemoData
  };

  return <LoyaltyContext.Provider value={value}>{children}</LoyaltyContext.Provider>;
}

export function useLoyalty() {
  const ctx = useContext(LoyaltyContext);
  if (!ctx) throw new Error("useLoyalty must be used inside LoyaltyProvider");
  return ctx;
}
