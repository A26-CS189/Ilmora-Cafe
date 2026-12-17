export const INITIAL_STAFFS = [
  {
    id: "st-admin-1",
    code: "01",
    name: "Pak Faisal",
    email: "admin@ilmora.id",
    pass: "admin123",
    role: "admin",
    active: true,
    servedCount: 14
  },
  {
    id: "st-kasir-1",
    code: "02",
    name: "Rina Kartika",
    email: "kasir@ilmora.id",
    pass: "kasir123",
    role: "kasir",
    active: true,
    servedCount: 38
  }
];

export const INITIAL_MEMBERS = [
  {
    id: "ILM-001",
    name: "Andara Prameswari",
    email: "andara@student.ac.id",
    pass: "member123",
    phone: "0812-3401-8871",
    tier: "Gold",
    points: 1240,
    xp: 2840,
    passXp: 820,
    dailyXp: 320,
    monthlyXp: 2840,
    visits: 42,
    joinDate: "12 Sep 2026",
    active: true,
    claimedTierIds: ["tier-1"],
    missionProgress: {
      "m-1": { current: 1, claimed: false },
      "m-2": { current: 45000, claimed: false },
      "m-3": { current: 2, claimed: false },
      "m-4": { current: 2, claimed: false }
    },
    unlockedAchievements: ["ach-1", "ach-2"]
  },
  {
    id: "ILM-002",
    name: "Rizky Ramadhan",
    email: "rizky.r@student.ac.id",
    pass: "member123",
    phone: "0813-2209-4410",
    tier: "Platinum",
    points: 2310,
    xp: 5420,
    passXp: 1450,
    dailyXp: 410,
    monthlyXp: 5420,
    visits: 78,
    joinDate: "03 Sep 2026",
    active: true,
    claimedTierIds: ["tier-1", "tier-2", "tier-3"],
    missionProgress: {},
    unlockedAchievements: ["ach-1", "ach-2", "ach-3"]
  },
  {
    id: "ILM-003",
    name: "Sinta Maharani",
    email: "sinta.m@student.ac.id",
    pass: "member123",
    phone: "0821-7788-1122",
    tier: "Gold",
    points: 980,
    xp: 2610,
    passXp: 680,
    dailyXp: 280,
    monthlyXp: 2610,
    visits: 39,
    joinDate: "20 Sep 2026",
    active: true,
    claimedTierIds: ["tier-1"],
    missionProgress: {},
    unlockedAchievements: ["ach-1"]
  },
  {
    id: "ILM-004",
    name: "Bagus Aditya",
    email: "bagus.aditya@gmail.com",
    pass: "member123",
    phone: "0857-9912-3304",
    tier: "Silver",
    points: 620,
    xp: 1780,
    passXp: 460,
    dailyXp: 150,
    monthlyXp: 1780,
    visits: 25,
    joinDate: "05 Okt 2026",
    active: true,
    claimedTierIds: ["tier-1"],
    missionProgress: {},
    unlockedAchievements: ["ach-1"]
  },
  {
    id: "ILM-005",
    name: "Maya Putri",
    email: "maya.putri@gmail.com",
    pass: "member123",
    phone: "0819-4455-6677",
    tier: "Silver",
    points: 540,
    xp: 1420,
    passXp: 340,
    dailyXp: 190,
    monthlyXp: 1420,
    visits: 21,
    joinDate: "18 Okt 2026",
    active: true,
    claimedTierIds: [],
    missionProgress: {},
    unlockedAchievements: ["ach-1"]
  },
  {
    id: "ILM-006",
    name: "Dimas Prasetyo",
    email: "dimas.p@gmail.com",
    pass: "member123",
    phone: "0822-3344-5566",
    tier: "Bronze",
    points: 210,
    xp: 640,
    passXp: 180,
    dailyXp: 90,
    monthlyXp: 640,
    visits: 9,
    joinDate: "02 Nov 2026",
    active: true,
    claimedTierIds: [],
    missionProgress: {},
    unlockedAchievements: []
  }
];

export const MENU_CATALOG = [
  {
    id: "c-kopsus",
    cat: "coffee",
    name: "Kopi Susu",
    desc: "Signature creamy + gula aren, favorit semua kalangan.",
    price: 25000,
    poin: 25,
    popularRank: 1,
    img: "/images/hero-kopisusu.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 100 },
      { ingredientId: "ing-beans", amount: 18 },
      { ingredientId: "ing-sugar", amount: 25 }
    ]
  },
  {
    id: "c-vietnam",
    cat: "coffee",
    name: "Vietnam Drip",
    desc: "Tetesan robusta + susu kental manis. Legit.",
    price: 23000,
    poin: 23,
    popularRank: 2,
    img: "/images/menu-card-vietnam.jpg",
    recipe: [
      { ingredientId: "ing-beans", amount: 18 },
      { ingredientId: "ing-milk", amount: 40 }
    ]
  },
  {
    id: "p-butter",
    cat: "pastry",
    name: "Butter Croissant",
    desc: "Renyah berlapis dengan mentega pilihan.",
    price: 20000,
    poin: 20,
    popularRank: 3,
    img: "/images/menu-card-butter.jpg",
    recipe: [{ ingredientId: "ing-croissant", amount: 1 }]
  },
  {
    id: "n-chocolate",
    cat: "non",
    name: "Chocolate",
    desc: "Cokelat hangat atau dingin yang rich & creamy.",
    price: 22000,
    poin: 22,
    popularRank: 4,
    img: "/images/menu-card-choco.jpg",
    recipe: [
      { ingredientId: "ing-cocoa", amount: 25 },
      { ingredientId: "ing-milk", amount: 150 }
    ]
  },
  {
    id: "c-latte",
    cat: "coffee",
    name: "Coffee Latte",
    desc: "Espresso lembut + susu creamy yang milky.",
    price: 23000,
    poin: 23,
    popularRank: 5,
    img: "/images/menu-card-latte.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 150 },
      { ingredientId: "ing-beans", amount: 18 }
    ]
  },
  {
    id: "c-cappuccino",
    cat: "coffee",
    name: "Cappuccino",
    desc: "Espresso + susu steamed + foam tebal.",
    price: 23000,
    poin: 23,
    popularRank: 6,
    img: "/images/menu-cappuccino.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 120 },
      { ingredientId: "ing-beans", amount: 18 }
    ]
  },
  {
    id: "c-v60",
    cat: "coffee",
    name: "V60",
    desc: "Manual brew pour-over. Bersih & aromatik.",
    price: 25000,
    poin: 25,
    popularRank: 7,
    img: "/images/menu-v60.jpg",
    recipe: [{ ingredientId: "ing-beans", amount: 15 }]
  },
  {
    id: "c-americano",
    cat: "coffee",
    name: "Americano",
    desc: "Espresso + air panas. Pahit bersih, aroma bold.",
    price: 18000,
    poin: 18,
    popularRank: 8,
    img: "/images/menu-coffee.jpg",
    recipe: [{ ingredientId: "ing-beans", amount: 18 }]
  },
  {
    id: "c-tubruk",
    cat: "coffee",
    name: "Tubruk",
    desc: "Kopi tubruk klasik diseduh langsung.",
    price: 20000,
    poin: 20,
    popularRank: 9,
    img: "/images/menu-card-tubruk.jpg",
    recipe: [
      { ingredientId: "ing-beans", amount: 15 },
      { ingredientId: "ing-sugar", amount: 15 }
    ]
  },
  {
    id: "n-redvelvet",
    cat: "non",
    name: "Red Velvet",
    desc: "Manis lembut dengan aroma kakao khas.",
    price: 22000,
    poin: 22,
    popularRank: 10,
    img: "/images/menu-card-redvelvet.jpg",
    recipe: [
      { ingredientId: "ing-cocoa", amount: 20 },
      { ingredientId: "ing-milk", amount: 150 }
    ]
  },
  {
    id: "n-greentea",
    cat: "non",
    name: "Green Tea",
    desc: "Matcha milky yang segar & menenangkan.",
    price: 22000,
    poin: 22,
    popularRank: 11,
    img: "/images/menu-greentea.jpg",
    recipe: [
      { ingredientId: "ing-matcha", amount: 15 },
      { ingredientId: "ing-milk", amount: 150 }
    ]
  },
  {
    id: "n-caramel",
    cat: "non",
    name: "Caramel",
    desc: "Susu + karamel dengan rasa manis seimbang.",
    price: 22000,
    poin: 22,
    popularRank: 12,
    img: "/images/menu-caramel.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 150 },
      { ingredientId: "ing-sugar", amount: 20 }
    ]
  },
  {
    id: "n-hazelnut",
    cat: "non",
    name: "Hazelnut",
    desc: "Susu creamy dengan sentuhan hazelnut.",
    price: 22000,
    poin: 22,
    popularRank: 13,
    img: "/images/menu-hazelnut.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 150 },
      { ingredientId: "ing-sugar", amount: 20 }
    ]
  },
  {
    id: "n-avocado",
    cat: "non",
    name: "Avocado",
    desc: "Jus alpukat + susu + cokelat.",
    price: 25000,
    poin: 25,
    popularRank: 14,
    img: "/images/menu-card-avo.jpg",
    recipe: [
      { ingredientId: "ing-milk", amount: 100 },
      { ingredientId: "ing-cocoa", amount: 15 }
    ]
  },
  {
    id: "n-jasmine",
    cat: "non",
    name: "Jasmine Tea",
    desc: "Teh melati ringan & wangi, menyegarkan.",
    price: 16000,
    poin: 16,
    popularRank: 15,
    img: "/images/menu-card-jasmine.jpg",
    recipe: [{ ingredientId: "ing-tea", amount: 5 }]
  },
  {
    id: "n-lychee",
    cat: "non",
    name: "Lychee Tea",
    desc: "Teh buah leci, manis segar.",
    price: 20000,
    poin: 20,
    popularRank: 16,
    img: "/images/menu-card-lychee.jpg",
    recipe: [
      { ingredientId: "ing-tea", amount: 5 },
      { ingredientId: "ing-sugar", amount: 15 }
    ]
  },
  {
    id: "p-croissant",
    cat: "pastry",
    name: "Croissant",
    desc: "Renyah di luar, lembut di dalam. Teman ngopi.",
    price: 25000,
    poin: 25,
    popularRank: 17,
    img: "/images/menu-croissant.jpg",
    recipe: [{ ingredientId: "ing-croissant", amount: 1 }]
  },
  {
    id: "p-danish",
    cat: "pastry",
    name: "Danish Pastry",
    desc: "Pastry Denmark manis dengan isian.",
    price: 25000,
    poin: 25,
    popularRank: 18,
    img: "/images/menu-card-danish.jpg",
    recipe: [{ ingredientId: "ing-danish", amount: 1 }]
  }
];

export const INITIAL_BATTLE_PASS = {
  id: "pass-s1",
  name: "Season 1: Seduh Kampus",
  description: "Program loyalty musiman 3 bulan (dapat disesuaikan Admin) dengan misi harian & mingguan.",
  startDate: "2026-12-01",
  endDate: "2027-02-28",
  maxLevel: 10,
  xpPerLevel: 250,
  isActive: true,
  tiers: [
    { id: "tier-1", level: 1, requiredXp: 250, rewardType: "points", rewardLabel: "+50 Poin Bonus", rewardValue: 50 },
    { id: "tier-2", level: 2, requiredXp: 500, rewardType: "voucher", rewardLabel: "Voucher Diskon 15%", rewardValue: 15 },
    { id: "tier-3", level: 3, requiredXp: 750, rewardType: "points", rewardLabel: "+100 Poin Bonus", rewardValue: 100 },
    { id: "tier-5", level: 5, requiredXp: 1250, rewardType: "voucher", rewardLabel: "Free Butter Croissant", rewardValue: 20000 },
    { id: "tier-8", level: 8, requiredXp: 2000, rewardType: "voucher", rewardLabel: "Free Kopi Susu Ilmora", rewardValue: 25000 },
    { id: "tier-10", level: 10, requiredXp: 2500, rewardType: "voucher", rewardLabel: "Voucher Diskon 50%", rewardValue: 50 }
  ]
};

export const INITIAL_MISSIONS = [
  {
    id: "m-1",
    passId: "pass-s1",
    cadence: "daily",
    title: "Pesan 1 Kopi Susu Ilmora",
    desc: "Lakukan minimal 1 transaksi kopi hari ini di kasir.",
    ruleType: "tx_count",
    targetValue: 1,
    rewardPoints: 30,
    rewardXp: 60,
    isActive: true
  },
  {
    id: "m-2",
    passId: "pass-s1",
    cadence: "daily",
    title: "Belanja Minimal Rp 25.000",
    desc: "Selesaikan transaksi minimal Rp 25.000 dalam satu struk.",
    ruleType: "min_spend",
    targetValue: 25000,
    rewardPoints: 40,
    rewardXp: 80,
    isActive: true
  },
  {
    id: "m-3",
    passId: "pass-s1",
    cadence: "weekly",
    title: "Kunjungi Ilmora 3x Minggu Ini",
    desc: "Scan QR Member di kasir sebanyak 3 kali dalam minggu berjalan.",
    ruleType: "tx_count",
    targetValue: 3,
    rewardPoints: 100,
    rewardXp: 180,
    isActive: true
  },
  {
    id: "m-4",
    passId: "pass-s1",
    cadence: "weekly",
    title: "Pasangan Coffee + Pastry",
    desc: "Nikmati 1 menu Coffee dan 1 Pastry dalam minggu berjalan.",
    ruleType: "category_combo",
    targetValue: 2,
    rewardPoints: 80,
    rewardXp: 150,
    isActive: true
  }
];

export const INITIAL_ACHIEVEMENTS = [
  { id: "ach-1", title: "Tegukan Pertama", desc: "Menyelesaikan transaksi member pertama di Ilmora Cafe.", badge: "Pemula" },
  { id: "ach-2", title: "Pencinta Kopi Susu", desc: "Mengumpulkan minimal 2.500 XP untuk mencapai Tier Gold.", badge: "Tier Gold" },
  { id: "ach-3", title: "Pelanggan Setia WFA", desc: "Mencatat lebih dari 50 kunjungan di Ilmora Cafe.", badge: "50+ Kunjungan" },
  { id: "ach-4", title: "Penakluk Season 1", desc: "Mencapai Level 10 pada Season Battle Pass aktif.", badge: "Pass Master" }
];

export const INITIAL_REWARDS = [
  { id: "rw-1", name: "Free Espresso / Americano", cost: 200, validDays: 14, isActive: true },
  { id: "rw-2", name: "Voucher Diskon 20%", cost: 250, validDays: 14, isActive: true },
  { id: "rw-3", name: "Free Butter Croissant", cost: 350, validDays: 14, isActive: true },
  { id: "rw-4", name: "Voucher Diskon 50% (Maks. Rp 25rb)", cost: 600, validDays: 30, isActive: true }
];

export const INITIAL_ROULETTE_PRIZES = [
  { id: "rp-1", label: "+50 Poin", type: "points", value: 50, weight: 25, colorHex: "#286B80", textColor: "#FFFFFF" },
  { id: "rp-2", label: "Voucher 15%", type: "voucher", value: 15, weight: 20, colorHex: "#5CAAC4", textColor: "#001F28" },
  { id: "rp-3", label: "Free Kopi Susu", type: "voucher", value: 25000, weight: 10, colorHex: "#E8D2B5", textColor: "#2C1810" },
  { id: "rp-4", label: "+100 Poin", type: "points", value: 100, weight: 15, colorHex: "#2C1810", textColor: "#FFFFFF" },
  { id: "rp-5", label: "Free Croissant", type: "voucher", value: 20000, weight: 10, colorHex: "#005367", textColor: "#FFFFFF" },
  { id: "rp-6", label: "Coba Lagi", type: "none", value: 0, weight: 20, colorHex: "#CBD5E1", textColor: "#1E293B" }
];

export const INITIAL_VOUCHERS = [
  {
    id: "vc-1",
    code: "ILM-20-8X2K",
    label: "Voucher Diskon 20%",
    memberId: "ILM-001",
    memberName: "Andara Prameswari",
    sourceType: "redeem",
    used: false,
    expiresAt: Date.now() + 7 * 86400000,
    usedAt: null,
    redeemedBy: null
  },
  {
    id: "vc-2",
    code: "ILM-KOPI-99M1",
    label: "Free Kopi Susu",
    memberId: "ILM-002",
    memberName: "Rizky Ramadhan",
    sourceType: "roulette",
    used: false,
    expiresAt: Date.now() + 5 * 86400000,
    usedAt: null,
    redeemedBy: null
  },
  {
    id: "vc-3",
    code: "ILM-PAST-11A0",
    label: "Free Butter Croissant",
    memberId: "ILM-003",
    memberName: "Sinta Maharani",
    sourceType: "battle_pass",
    used: true,
    expiresAt: Date.now() + 3 * 86400000,
    usedAt: Date.now() - 86400000,
    redeemedBy: "Rina Kartika"
  },
  {
    id: "vc-4",
    code: "ILM-EXP-00Z9",
    label: "Voucher Diskon 15%",
    memberId: "ILM-004",
    memberName: "Bagus Aditya",
    sourceType: "redeem",
    used: false,
    expiresAt: Date.now() - 2 * 86400000,
    usedAt: null,
    redeemedBy: null
  }
];

export const INITIAL_PROMOS = [
  {
    id: "pr-1",
    tag: "Happy Hour",
    code: "HAPPY15",
    title: "Happy Hour WFA Mahasiswa (15.00 - 17.00)",
    desc: "Tunjukkan QR Member di kasir untuk bonus +25 Poin pada pembelian kopi pilihan.",
    bonusPoints: 25,
    startDate: "2026-12-01",
    expiresAt: "2027-01-31",
    isActive: true
  },
  {
    id: "pr-2",
    tag: "Double XP",
    code: "WEEKEND2X",
    title: "Akhir Pekan Double Pass XP",
    desc: "Transaksi hari Sabtu & Minggu memberikan 2x Pass XP untuk naik level Season 1 lebih cepat.",
    bonusPoints: 0,
    startDate: "2026-12-01",
    expiresAt: "2027-02-28",
    isActive: true
  },
  {
    id: "pr-3",
    tag: "Event Kampus",
    code: "UPNJATIM",
    title: "Komunitas Study & Bootcamp Ilmora",
    desc: "Pemesanan ruang study kelompok minimal 5 orang berhak atas voucher pastry gratis.",
    bonusPoints: 50,
    startDate: "2026-12-05",
    expiresAt: "2027-02-15",
    isActive: true
  }
];

export const INITIAL_TRANSACTIONS = [
  {
    id: "tx-1",
    receiptNo: "TRX-261206-01",
    memberId: "ILM-001",
    memberName: "Andara Prameswari",
    isGuest: false,
    itemsSummary: "1x Kopi Susu, 1x Butter Croissant",
    amount: 45000,
    pointsEarned: 45,
    xpEarned: 90,
    cashierName: "Rina Kartika",
    createdAt: Date.now() - 2 * 3600 * 1000
  },
  {
    id: "tx-2",
    receiptNo: "TRX-261206-02",
    memberId: "ILM-002",
    memberName: "Rizky Ramadhan",
    isGuest: false,
    itemsSummary: "2x V60",
    amount: 50000,
    pointsEarned: 50,
    xpEarned: 100,
    cashierName: "Rina Kartika",
    createdAt: Date.now() - 5 * 3600 * 1000
  },
  {
    id: "tx-3",
    receiptNo: "TRX-261205-09",
    memberId: "ILM-003",
    memberName: "Sinta Maharani",
    isGuest: false,
    itemsSummary: "1x Vietnam Drip, 1x Danish Pastry",
    amount: 48000,
    pointsEarned: 48,
    xpEarned: 96,
    cashierName: "Rina Kartika",
    createdAt: Date.now() - 26 * 3600 * 1000
  },
  {
    id: "tx-4",
    receiptNo: "TRX-261204-04",
    memberId: null,
    memberName: "Pelanggan Non-Member",
    isGuest: true,
    itemsSummary: "1x Americano",
    amount: 18000,
    pointsEarned: 0,
    xpEarned: 0,
    cashierName: "Pak Faisal",
    createdAt: Date.now() - 48 * 3600 * 1000
  }
];

export const INITIAL_INGREDIENTS_FORECAST = [
  {
    id: "ing-beans",
    name: "Biji Kopi Arabika & Robusta",
    category: "Kopi",
    unit: "kg",
    purchaseUnit: "kg",
    baseUnit: "gram",
    conversionFactor: 1000,
    stockBase: 18500,
    minStockBase: 3000,
    currentStock: 18.5,
    avgDailyUsage: 3.4,
    weeklyNeedEstimate: 24.5,
    dailySeries: [
      { day: "Sen", forecast: 3.1 },
      { day: "Sel", forecast: 3.0 },
      { day: "Rab", forecast: 3.2 },
      { day: "Kam", forecast: 3.4 },
      { day: "Jum", forecast: 3.9 },
      { day: "Sab", forecast: 4.1 },
      { day: "Min", forecast: 3.8 }
    ]
  },
  {
    id: "ing-milk",
    name: "Susu Segar (Fresh Milk)",
    category: "Dairy",
    unit: "L",
    purchaseUnit: "liter",
    baseUnit: "ml",
    conversionFactor: 1000,
    stockBase: 14000,
    minStockBase: 3000,
    currentStock: 14.0,
    avgDailyUsage: 9.2,
    weeklyNeedEstimate: 66.0,
    dailySeries: [
      { day: "Sen", forecast: 8.5 },
      { day: "Sel", forecast: 8.4 },
      { day: "Rab", forecast: 8.9 },
      { day: "Kam", forecast: 9.2 },
      { day: "Jum", forecast: 10.4 },
      { day: "Sab", forecast: 10.8 },
      { day: "Min", forecast: 9.8 }
    ]
  },
  {
    id: "ing-oat",
    name: "Oat Milk Barista",
    category: "Dairy",
    unit: "L",
    purchaseUnit: "liter",
    baseUnit: "ml",
    conversionFactor: 1000,
    stockBase: 5000,
    minStockBase: 2000,
    currentStock: 5.0,
    avgDailyUsage: 4.2,
    weeklyNeedEstimate: 30.0,
    dailySeries: [
      { day: "Sen", forecast: 3.8 },
      { day: "Sel", forecast: 3.9 },
      { day: "Rab", forecast: 4.0 },
      { day: "Kam", forecast: 4.2 },
      { day: "Jum", forecast: 4.8 },
      { day: "Sab", forecast: 4.9 },
      { day: "Min", forecast: 4.4 }
    ]
  },
  {
    id: "ing-sugar",
    name: "Gula Aren Cair",
    category: "Pemanis",
    unit: "kg",
    purchaseUnit: "kg",
    baseUnit: "gram",
    conversionFactor: 1000,
    stockBase: 11500,
    minStockBase: 2000,
    currentStock: 11.5,
    avgDailyUsage: 2.1,
    weeklyNeedEstimate: 15.0,
    dailySeries: [
      { day: "Sen", forecast: 1.9 },
      { day: "Sel", forecast: 1.9 },
      { day: "Rab", forecast: 2.0 },
      { day: "Kam", forecast: 2.1 },
      { day: "Jum", forecast: 2.4 },
      { day: "Sab", forecast: 2.5 },
      { day: "Min", forecast: 2.2 }
    ]
  },
  {
    id: "ing-cocoa",
    name: "Bubuk Cokelat Premium",
    category: "Powder",
    unit: "kg",
    purchaseUnit: "kg",
    baseUnit: "gram",
    conversionFactor: 1000,
    stockBase: 3000,
    minStockBase: 500,
    currentStock: 3.0,
    avgDailyUsage: 0.6,
    weeklyNeedEstimate: 4.2,
    dailySeries: [
      { day: "Sen", forecast: 0.5 },
      { day: "Sel", forecast: 0.5 },
      { day: "Rab", forecast: 0.6 },
      { day: "Kam", forecast: 0.6 },
      { day: "Jum", forecast: 0.7 },
      { day: "Sab", forecast: 0.7 },
      { day: "Min", forecast: 0.6 }
    ]
  },
  {
    id: "ing-matcha",
    name: "Matcha Powder",
    category: "Powder",
    unit: "pack",
    purchaseUnit: "pack",
    baseUnit: "gram",
    conversionFactor: 500,
    stockBase: 1500,
    minStockBase: 300,
    currentStock: 3.0,
    avgDailyUsage: 0.4,
    weeklyNeedEstimate: 2.8,
    dailySeries: [
      { day: "Sen", forecast: 0.3 },
      { day: "Sel", forecast: 0.3 },
      { day: "Rab", forecast: 0.4 },
      { day: "Kam", forecast: 0.4 },
      { day: "Jum", forecast: 0.5 },
      { day: "Sab", forecast: 0.5 },
      { day: "Min", forecast: 0.4 }
    ]
  },
  {
    id: "ing-tea",
    name: "Daun Teh Melati",
    category: "Teh",
    unit: "pack",
    purchaseUnit: "pack",
    baseUnit: "gram",
    conversionFactor: 250,
    stockBase: 1000,
    minStockBase: 250,
    currentStock: 4.0,
    avgDailyUsage: 0.3,
    weeklyNeedEstimate: 2.1,
    dailySeries: [
      { day: "Sen", forecast: 0.3 },
      { day: "Sel", forecast: 0.2 },
      { day: "Rab", forecast: 0.3 },
      { day: "Kam", forecast: 0.3 },
      { day: "Jum", forecast: 0.4 },
      { day: "Sab", forecast: 0.3 },
      { day: "Min", forecast: 0.3 }
    ]
  },
  {
    id: "ing-croissant",
    name: "Butter Croissant (Ready to Bake)",
    category: "Pastry",
    unit: "pack",
    purchaseUnit: "pack",
    baseUnit: "pcs",
    conversionFactor: 10,
    stockBase: 30,
    minStockBase: 8,
    currentStock: 3.0,
    avgDailyUsage: 0.8,
    weeklyNeedEstimate: 5.6,
    dailySeries: [
      { day: "Sen", forecast: 0.7 },
      { day: "Sel", forecast: 0.7 },
      { day: "Rab", forecast: 0.8 },
      { day: "Kam", forecast: 0.8 },
      { day: "Jum", forecast: 0.9 },
      { day: "Sab", forecast: 0.9 },
      { day: "Min", forecast: 0.8 }
    ]
  },
  {
    id: "ing-danish",
    name: "Danish Pastry (Ready to Bake)",
    category: "Pastry",
    unit: "pack",
    purchaseUnit: "pack",
    baseUnit: "pcs",
    conversionFactor: 10,
    stockBase: 20,
    minStockBase: 6,
    currentStock: 2.0,
    avgDailyUsage: 0.5,
    weeklyNeedEstimate: 3.5,
    dailySeries: [
      { day: "Sen", forecast: 0.4 },
      { day: "Sel", forecast: 0.4 },
      { day: "Rab", forecast: 0.5 },
      { day: "Kam", forecast: 0.5 },
      { day: "Jum", forecast: 0.6 },
      { day: "Sab", forecast: 0.6 },
      { day: "Min", forecast: 0.5 }
    ]
  }
];

function yesterdayDateStr() {
  const d = new Date(Date.now() - 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const INITIAL_OPERATIONAL_CLOSINGS = [
  {
    id: "close-seed-1",
    date: yesterdayDateStr(),
    closedAt: Date.now() - 86400000,
    closedBy: "Rina Kartika",
    closedByRole: "kasir",
    totalItems: 4,
    discrepancyCount: 2,
    hasDiscrepancy: true,
    note: "Rekonsiliasi akhir shift malam cabang utama.",
    items: [
      {
        ingredientId: "ing-milk",
        ingredientName: "Susu Segar (Fresh Milk)",
        baseUnit: "ml",
        purchaseUnit: "liter",
        conversionFactor: 1000,
        systemStockBase: 14250,
        actualStockBase: 14000,
        varianceBase: -250,
        reason: "Tumpah / Salah Takar",
        reasonNote: "Ada 1 pitcher susu tumpah saat jam sibuk sore.",
        restockToday: 2000,
        usageToday: 1750
      },
      {
        ingredientId: "ing-beans",
        ingredientName: "Biji Kopi Arabika & Robusta",
        baseUnit: "gram",
        purchaseUnit: "kg",
        conversionFactor: 1000,
        systemStockBase: 18500,
        actualStockBase: 18500,
        varianceBase: 0,
        reason: "",
        reasonNote: "",
        restockToday: 0,
        usageToday: 540
      },
      {
        ingredientId: "ing-oat",
        ingredientName: "Oat Milk Barista",
        baseUnit: "ml",
        purchaseUnit: "liter",
        conversionFactor: 1000,
        systemStockBase: 5000,
        actualStockBase: 5000,
        varianceBase: 0,
        reason: "",
        reasonNote: "",
        restockToday: 0,
        usageToday: 300
      },
      {
        ingredientId: "ing-croissant",
        ingredientName: "Butter Croissant (Ready to Bake)",
        baseUnit: "pcs",
        purchaseUnit: "pack",
        conversionFactor: 10,
        systemStockBase: 31,
        actualStockBase: 30,
        varianceBase: -1,
        reason: "Reject / Kadaluarsa",
        reasonNote: "1 pcs gosong saat dipanggang di oven.",
        restockToday: 10,
        usageToday: 9
      }
    ]
  }
];
