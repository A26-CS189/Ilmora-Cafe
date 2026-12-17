import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Crown,
  Gift,
  LogIn,
  QrCode,
  Sparkles,
  Tag,
  Trophy,
  UserCheck,
} from "lucide-react";
import { useLoyalty } from "../../services/loyaltyStore";
import { formatLeaderboardName } from "../../lib/utils";

const HERO_SHOWCASE = [
  {
    menuId: "c-kopsus",
    tag: "Menu Andalan",
    headline: "Kopi Susu Ilmora",
    subtitle: "Espresso house blend dengan susu segar dan gula aren pilihan.",
    img: "/images/hero-glass-kopsus.jpg",
  },
  {
    menuId: "c-vietnam",
    tag: "Klasik Seduh",
    headline: "Vietnam Drip",
    subtitle: "Seduhan robusta pekat berpadu kental manis yang seimbang.",
    img: "/images/hero-glass-vietnam.jpg",
  },
  {
    menuId: "c-latte",
    tag: "Favorit Harian",
    headline: "Coffee Latte",
    subtitle: "Espresso lembut dan steamed milk dengan tekstur creamy.",
    img: "/images/hero-glass-latte.jpg",
  },
  {
    menuId: "n-chocolate",
    tag: "Non-Kopi",
    headline: "Signature Chocolate",
    subtitle: "Cokelat hitam pekat disajikan dingin atau hangat.",
    img: "/images/hero-glass-choco.jpg",
  },
  {
    menuId: "n-avocado",
    tag: "Segar & Lembut",
    headline: "Avocado Blend",
    subtitle: "Alpukat segar berpadu susu lembut dan sentuhan cokelat.",
    img: "/images/hero-glass-avo.jpg",
  },
  {
    menuId: "p-croissant",
    tag: "Teman Ngopi",
    headline: "Butter Croissant",
    subtitle: "Pastry renyah berlapis mentega yang dipanggang segar.",
    img: "/images/hero-ani-croissant.jpg",
  },
  {
    menuId: "p-danish",
    tag: "Pastry Pilihan",
    headline: "Cinnamon Danish",
    subtitle: "Roti lipat kayu manis hangat untuk menemani sore hari.",
    img: "/images/hero-ani-danish.jpg",
  },
];

const ITEMS_PER_PAGE = 6;

const CATEGORY_LABELS = {
  coffee: "Coffee",
  non: "Non-Coffee",
  pastry: "Pastry",
};

function formatCategoryLabel(cat) {
  return CATEGORY_LABELS[cat] || cat || "Menu";
}

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

export default function CustomerLandingPage() {
  const { customerSession, menus, promos, battlePass, members } = useLoyalty();

  const [heroIdx, setHeroIdx] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [menuPage, setMenuPage] = useState(0);
  const [boardTab, setBoardTab] = useState("harian");

  const activeSlide = HERO_SHOWCASE[heroIdx] || HERO_SHOWCASE[0];

  const activeSlideMenu = useMemo(() => {
    return (menus || []).find((m) => m.id === activeSlide.menuId) || null;
  }, [menus, activeSlide.menuId]);

  const categories = useMemo(() => {
    const set = new Set((menus || []).map((m) => m.cat || m.category).filter(Boolean));
    return ["Semua", ...Array.from(set)];
  }, [menus]);

  const filteredMenus = useMemo(() => {
    const list = menus || [];
    if (selectedCategory === "Semua") return list;
    return list.filter((m) => (m.cat || m.category) === selectedCategory);
  }, [menus, selectedCategory]);

  const totalMenuPages = Math.max(1, Math.ceil(filteredMenus.length / ITEMS_PER_PAGE));
  const safeMenuPage = Math.min(menuPage, totalMenuPages - 1);
  const pagedMenus = useMemo(() => {
    const start = safeMenuPage * ITEMS_PER_PAGE;
    return filteredMenus.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredMenus, safeMenuPage]);

  const isAuthenticated = Boolean(customerSession?.memberId);

  const rankedMembers = useMemo(() => {
    const list = [...(members || [])];
    if (boardTab === "harian") {
      return list
        .sort((a, b) => (b.dailyXp || 0) - (a.dailyXp || 0))
        .slice(0, 6);
    }
    return list
      .sort(
        (a, b) =>
          (b.monthlyXp ?? b.seasonXp ?? b.xp ?? 0) - (a.monthlyXp ?? a.seasonXp ?? a.xp ?? 0)
      )
      .slice(0, 6);
  }, [members, boardTab]);

  const topThree = rankedMembers.slice(0, 3);
  const nextRanks = rankedMembers.slice(3, 6);

  const handlePrevHero = () => {
    setHeroIdx((prev) => (prev - 1 + HERO_SHOWCASE.length) % HERO_SHOWCASE.length);
  };

  const handleNextHero = () => {
    setHeroIdx((prev) => (prev + 1) % HERO_SHOWCASE.length);
  };

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    setMenuPage(0);
  };

  const memberDestination = customerSession ? "/app/beranda" : "/login";
  const memberCtaLabel = customerSession ? "Buka Dashboard" : "Masuk Member";

  return (
    <div className="min-h-screen bg-[#F7FAFB] text-[#2C1810] font-sans">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[#286B80]/15 bg-[#F7FAFB]/95 backdrop-blur">
        <div className="flex items-center justify-between max-w-6xl gap-4 px-4 py-3 mx-auto sm:px-6">
          <Link
            to="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 text-[#2C1810] focus-visible:outline-2 focus-visible:outline-[#286B80]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#286B80] text-white">
              <Coffee className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block font-jakarta text-base font-extrabold tracking-tight text-[#2C1810]">
                Ilmora Cafe
              </span>
              <span className="block text-xs font-medium text-[#286B80]">
                Program Loyalitas Member
              </span>
            </div>
          </Link>

          <nav aria-label="Navigasi landing page" className="items-center hidden gap-1 md:flex">
            <a
              href="#promo"
              className="min-h-[44px] inline-flex items-center rounded-xl px-3.5 text-sm font-semibold text-[#2C1810] hover:bg-[#E8D2B5]/50"
            >
              Promo
            </a>
            <a
              href="#battle-pass"
              className="min-h-[44px] inline-flex items-center rounded-xl px-3.5 text-sm font-semibold text-[#2C1810] hover:bg-[#E8D2B5]/50"
            >
              Battle Pass
            </a>
            <a
              href="#menu"
              className="min-h-[44px] inline-flex items-center rounded-xl px-3.5 text-sm font-semibold text-[#2C1810] hover:bg-[#E8D2B5]/50"
            >
              Menu
            </a>
            <a
              href="#peringkat"
              className="min-h-[44px] inline-flex items-center rounded-xl px-3.5 text-sm font-semibold text-[#2C1810] hover:bg-[#E8D2B5]/50"
            >
              Peringkat
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={memberDestination}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B80] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#005367]"
            >
              {customerSession ? (
                <UserCheck className="w-4 h-4" aria-hidden="true" />
              ) : (
                <LogIn className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{memberCtaLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#286B80]/15 bg-[#FFF8F6]">
          <div className="grid items-center max-w-6xl gap-8 px-4 py-10 mx-auto sm:px-6 lg:grid-cols-12 lg:py-14">
            {/* Left Copy */}
            <div className="space-y-5 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#286B80]/25 bg-[#E8D2B5]/60 px-3.5 py-1.5 text-xs font-bold text-[#2C1810]">
                <Sparkles className="h-3.5 w-3.5 text-[#005367]" aria-hidden="true" />
                <span>{battlePass?.name || battlePass?.seasonName || "Season Aktif Ilmora Loyalty"}</span>
              </div>

              <h1 className="font-jakarta text-3xl font-extrabold leading-tight tracking-tight text-[#2C1810] sm:text-4xl lg:text-[42px]">
                Ngopi di Ilmora, Kumpulkan Poin dan XP Setiap Transaksi
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#4A3228]">
                Pindai QR member Anda di kasir untuk mengumpulkan Poin yang bisa ditukar
                voucher menu serta XP untuk menaikkan level Battle Pass dan bersaing di
                papan peringkat.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={memberDestination}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#286B80] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#005367]"
                >
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  <span>{customerSession ? "Masuk ke Dashboard Saya" : "Daftar atau Masuk Member"}</span>
                </Link>
                <a
                  href="#menu"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#286B80] bg-white px-5 py-3 text-sm font-bold text-[#005367] transition hover:bg-[#E8D2B5]/35"
                >
                  Jelajahi Menu
                </a>
              </div>

              {/* How It Works Pills */}
              <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#286B80]/15 bg-white p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#005367]">
                    <QrCode className="w-4 h-4" aria-hidden="true" />
                    <span>1. Tunjukkan QR</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A3228]">
                    Scan QR member saat pembayaran di kasir Ilmora Cafe.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#286B80]/15 bg-white p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#005367]">
                    <Award className="w-4 h-4" aria-hidden="true" />
                    <span>2. Raih Poin & XP</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A3228]">
                    Setiap menu memberi Poin tukar hadiah dan XP naik level.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#286B80]/15 bg-white p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#005367]">
                    <Gift className="w-4 h-4" aria-hidden="true" />
                    <span>3. Klaim Hadiah</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A3228]">
                    Tukarkan Poin dengan voucher menu atau putar roulette.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Interactive Drink Showcase (adapted from LegacyCustomerPreview) */}
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-3xl border border-[#286B80]/20 bg-[#286B80] p-5 text-white shadow-lg sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center rounded-full bg-[#E8D2B5] px-3 py-1 text-xs font-bold text-[#2C1810]">
                    {activeSlide.tag}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrevHero}
                      aria-label="Menu unggulan sebelumnya"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-[#005367] text-white transition hover:bg-[#00677F]"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextHero}
                      aria-label="Menu unggulan berikutnya"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-[#005367] text-white transition hover:bg-[#00677F]"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid items-center gap-5 mt-5 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <div className="overflow-hidden rounded-2xl border border-white/20 bg-[#005367]">
                      <img
                        src={activeSlide.img}
                        alt={activeSlide.headline}
                        className="object-cover w-full h-60 sm:h-64"
                      />
                    </div>
                  </div>
                  <div className="space-y-3 sm:col-span-5">
                    <h2 className="text-2xl font-extrabold text-white font-jakarta">
                      {activeSlideMenu?.name || activeSlide.headline}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#E8D2B5]">
                      {activeSlide.subtitle}
                    </p>
                    {activeSlideMenu && (
                      <div className="space-y-2 rounded-2xl bg-[#005367] p-3.5">
                        <p className="text-lg font-extrabold text-white font-jakarta tabular-nums">
                          {formatRupiah(activeSlideMenu.price)}
                        </p>
                        <div className="flex flex-wrap gap-2 text-xs font-bold">
                          <span className="rounded-lg bg-[#E8D2B5] px-2.5 py-1 text-[#2C1810] tabular-nums">
                            +{activeSlideMenu.poin ?? activeSlideMenu.pointsReward ?? 0} Poin
                          </span>
                          <span className="rounded-lg bg-white/15 px-2.5 py-1 text-white tabular-nums">
                            +{activeSlideMenu.xpReward ?? (activeSlideMenu.poin || 0) * 2} XP
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Slide indicators */}
                <div className="flex items-center justify-center gap-2 mt-5" role="tablist" aria-label="Pilih menu unggulan">
                  {HERO_SHOWCASE.map((slide, idx) => (
                    <button
                      key={slide.menuId}
                      type="button"
                      role="tab"
                      aria-selected={idx === heroIdx}
                      aria-label={`Tampilkan ${slide.headline}`}
                      onClick={() => setHeroIdx(idx)}
                      className={`h-3 rounded-full transition-all ${
                        idx === heroIdx ? "w-8 bg-[#E8D2B5]" : "w-3 bg-white/40 hover:bg-white/70"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Info & Promo Section */}
        <section id="promo" className="max-w-6xl px-4 py-12 mx-auto sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#005367]">
                Info & Promo Terbaru
              </p>
              <h2 className="mt-1 font-jakarta text-2xl font-extrabold text-[#2C1810]">
                Penawaran Spesial untuk Member Ilmora
              </h2>
            </div>
            <Link
              to={memberDestination}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-[#005367] hover:underline"
            >
              <span>{customerSession ? "Cek Kotak Masuk" : "Masuk untuk Klaim Promo"}</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {!promos || promos.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#286B80]/30 bg-white p-8 text-center">
              <Tag className="mx-auto h-7 w-7 text-[#286B80]" aria-hidden="true" />
              <p className="mt-2 font-jakarta text-base font-bold text-[#2C1810]">
                Belum ada promo aktif saat ini
              </p>
              <p className="mt-1 text-sm text-[#4A3228]">
                Promo musiman dan bonus XP akan tampil di sini saat dipublikasikan admin.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 mt-6 md:grid-cols-3">
              {promos.map((promo, idx) => (
                <article
                  key={promo.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#286B80]/15 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                          idx % 2 === 0
                            ? "bg-[#E8D2B5] text-[#2C1810]"
                            : "bg-[#286B80]/12 text-[#005367]"
                        }`}
                      >
                        {promo.tag || "Promo Member"}
                      </span>
                      {(promo.expiresAt || promo.validUntil) && (
                        <span className="text-xs font-medium text-[#4A3228]">
                          s.d. {promo.expiresAt || promo.validUntil}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 font-jakarta text-lg font-bold text-[#2C1810]">
                      {promo.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4A3228]">
                      {promo.desc || promo.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Battle Pass Highlights */}
        <section id="battle-pass" className="border-y border-[#286B80]/15 bg-[#E8D2B5]/35">
          <div className="max-w-6xl px-4 py-12 mx-auto sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#286B80] px-3 py-1 text-xs font-bold text-white">
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unified Season Battle Pass</span>
                </span>
                <h2 className="font-jakarta text-2xl font-extrabold text-[#2C1810] sm:text-3xl">
                  {battlePass?.name || battlePass?.seasonName || "Season Battle Pass Ilmora"}
                </h2>
                <p className="text-sm leading-relaxed text-[#4A3228]">
                  Setiap transaksi dan misi harian menyumbang XP untuk membuka tier hadiah
                  Battle Pass. Semua member mengikuti jalur progres yang sama dalam satu season
                  aktif tanpa biaya langganan berbayar.
                </p>
                <div className="pt-1">
                  <Link
                    to={customerSession ? "/app/battle-pass" : "/login"}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2C1810] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#3F2419]"
                  >
                    <span>{customerSession ? "Lihat Progres Battle Pass" : "Mulai Kumpulkan XP"}</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7">
                {!battlePass?.tiers || battlePass.tiers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#286B80]/30 bg-white p-6 text-center text-sm text-[#4A3228]">
                    Daftar tier Battle Pass belum tersedia.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {battlePass.tiers.slice(0, 4).map((tier) => (
                      <div
                        key={tier.id || tier.level || tier.tier}
                        className="rounded-2xl border border-[#286B80]/20 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-lg bg-[#286B80] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
                            Level {tier.level ?? tier.tier}
                          </span>
                          <span className="text-xs font-bold text-[#005367] tabular-nums">
                            {tier.requiredXp ?? tier.xpRequired} XP
                          </span>
                        </div>
                        <p className="mt-2.5 font-jakarta text-sm font-bold text-[#2C1810]">
                          {tier.rewardLabel || tier.rewardName}
                        </p>
                        {(tier.rewardDescription || tier.desc) && (
                          <p className="mt-1 text-xs leading-relaxed text-[#4A3228]">
                            {tier.rewardDescription || tier.desc}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Paginated Menu Catalog Section (adapted from LegacyCustomerPreview) */}
        <section id="menu" className="max-w-6xl px-4 py-12 mx-auto sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#005367]">
                Katalog Menu & Hadiah Poin
              </p>
              <h2 className="mt-1 font-jakarta text-2xl font-extrabold text-[#2C1810]">
                Pilih Menu Favorit Anda
              </h2>
            </div>

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter kategori menu">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectCategory(cat)}
                    className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold transition ${
                      active
                        ? "bg-[#286B80] text-white shadow-sm"
                        : "border border-[#286B80]/20 bg-white text-[#2C1810] hover:bg-[#E8D2B5]/40"
                    }`}
                  >
                    {cat === "Semua" ? "Semua" : formatCategoryLabel(cat)}
                  </button>
                );
              })}
            </div>
          </div>

          {pagedMenus.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#286B80]/30 bg-white p-10 text-center">
              <Coffee className="mx-auto h-7 w-7 text-[#286B80]" aria-hidden="true" />
              <p className="mt-2 font-jakarta text-base font-bold text-[#2C1810]">
                Tidak ada menu pada kategori ini
              </p>
              <p className="mt-1 text-sm text-[#4A3228]">
                Pilih kategori lain untuk melihat menu yang tersedia.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 mt-6 sm:grid-cols-2 lg:grid-cols-3">
                {pagedMenus.map((item) => (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-[#286B80]/15 bg-white shadow-sm transition hover:border-[#286B80]/40"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#E8D2B5]/30">
                      <img
                        src={item.img || item.image}
                        alt={item.name}
                        className="object-cover w-full h-full"
                        loading="lazy"
                      />
                    </div>
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-[#E8D2B5]/65 px-2.5 py-1 text-xs font-bold text-[#2C1810]">
                          {formatCategoryLabel(item.cat || item.category)}
                        </span>
                        <span className="font-jakarta text-sm font-extrabold tabular-nums text-[#005367]">
                          {formatRupiah(item.price)}
                        </span>
                      </div>
                      <h3 className="mt-2.5 font-jakarta text-base font-bold text-[#2C1810]">
                        {item.name}
                      </h3>
                      <div className="flex flex-wrap gap-2 mt-3 text-xs font-bold tabular-nums">
                        <span className="rounded-lg bg-[#286B80] px-2.5 py-1 text-white">
                          +{item.poin ?? item.pointsReward ?? 0} Poin
                        </span>
                        <span className="rounded-lg border border-[#286B80]/25 bg-[#F7FAFB] px-2.5 py-1 text-[#005367]">
                          +{item.xpReward ?? (item.poin || 0) * 2} XP
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {totalMenuPages > 1 && (
                <div className="flex items-center justify-center gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setMenuPage((p) => Math.max(0, p - 1))}
                    disabled={safeMenuPage === 0}
                    aria-label="Halaman menu sebelumnya"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#286B80]/25 bg-white text-[#2C1810] transition hover:bg-[#E8D2B5]/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <span className="text-sm font-bold tabular-nums text-[#2C1810]">
                    Halaman {safeMenuPage + 1} dari {totalMenuPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuPage((p) => Math.min(totalMenuPages - 1, p + 1))}
                    disabled={safeMenuPage >= totalMenuPages - 1}
                    aria-label="Halaman menu berikutnya"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#286B80]/25 bg-white text-[#2C1810] transition hover:bg-[#E8D2B5]/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Public Leaderboard Preview (adapted from LegacyCustomerPreview, aligned with SDD Harian/Bulanan) */}
        <section id="peringkat" className="border-t border-[#286B80]/15 bg-[#FFF8F6]">
          <div className="max-w-6xl px-4 py-12 mx-auto sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#005367]">
                  Kompetisi Member
                </p>
                <h2 className="mt-1 font-jakarta text-2xl font-extrabold text-[#2C1810]">
                  Papan Peringkat Ilmora
                </h2>
                <p className="mt-1 text-xs text-[#4A3228]">
                  {isAuthenticated
                    ? "Nama member lain disamarkan sebagian untuk menjaga privasi."
                    : "Masuk sebagai member untuk melihat nama Anda sendiri secara penuh."}
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#286B80]/20 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setBoardTab("harian")}
                  className={`min-h-[44px] rounded-lg px-4 text-sm font-bold transition ${
                    boardTab === "harian"
                      ? "bg-[#286B80] text-white"
                      : "text-[#2C1810] hover:bg-[#E8D2B5]/40"
                  }`}
                >
                  Harian
                </button>
                <button
                  type="button"
                  onClick={() => setBoardTab("bulanan")}
                  className={`min-h-[44px] rounded-lg px-4 text-sm font-bold transition ${
                    boardTab === "bulanan"
                      ? "bg-[#286B80] text-white"
                      : "text-[#2C1810] hover:bg-[#E8D2B5]/40"
                  }`}
                >
                  Bulanan
                </button>
              </div>
            </div>

            {rankedMembers.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-[#286B80]/30 bg-white p-8 text-center">
                <Trophy className="mx-auto h-7 w-7 text-[#286B80]" aria-hidden="true" />
                <p className="mt-2 font-jakarta text-base font-bold text-[#2C1810]">
                  Belum ada data peringkat
                </p>
                <p className="mt-1 text-sm text-[#4A3228]">
                  Data peringkat akan muncul setelah member mulai mengumpulkan XP.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  {topThree.map((member, index) => {
                    const xpValue =
                      boardTab === "harian"
                        ? member.dailyXp || 0
                        : member.monthlyXp ?? member.seasonXp ?? member.xp ?? 0;
                    const isFirst = index === 0;
                    const isSelf = isAuthenticated && member.id === customerSession?.memberId;
                    const displayName = formatLeaderboardName(member.name, { isAuthenticated, isSelf });
                    return (
                      <div
                        key={member.id}
                        className={`rounded-2xl border p-5 shadow-sm ${
                          isFirst
                            ? "border-[#286B80] bg-[#286B80] text-white"
                            : "border-[#286B80]/15 bg-white text-[#2C1810]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                              isFirst
                                ? "bg-[#E8D2B5] text-[#2C1810]"
                                : "bg-[#E8D2B5]/60 text-[#2C1810]"
                            }`}
                          >
                            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Peringkat #{index + 1}</span>
                          </span>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              isFirst ? "text-[#E8D2B5]" : "text-[#005367]"
                            }`}
                          >
                            {member.tier ? `Tier ${member.tier}` : `Level ${member.level || 1}`}
                          </span>
                        </div>
                        <p className="mt-3 text-lg font-extrabold font-jakarta">
                          {displayName}
                          {isSelf ? " (Anda)" : ""}
                        </p>
                        <p
                          className={`mt-1 text-sm font-bold tabular-nums ${
                            isFirst ? "text-white" : "text-[#005367]"
                          }`}
                        >
                          {xpValue.toLocaleString("id-ID")} XP
                        </p>
                      </div>
                    );
                  })}
                </div>

                {nextRanks.length > 0 && (
                  <div className="overflow-hidden rounded-2xl border border-[#286B80]/15 bg-white">
                    {nextRanks.map((member, idx) => {
                      const xpValue =
                        boardTab === "harian"
                          ? member.dailyXp || 0
                          : member.monthlyXp ?? member.seasonXp ?? member.xp ?? 0;
                      const isSelf = isAuthenticated && member.id === customerSession?.memberId;
                      const displayName = formatLeaderboardName(member.name, { isAuthenticated, isSelf });
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-4 border-b border-[#286B80]/10 px-5 py-3.5 last:border-b-0"
                        >
                          <div className="flex items-center gap-3">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8D2B5]/60 text-xs font-extrabold tabular-nums text-[#2C1810]">
                              #{idx + 4}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-[#2C1810]">
                                {displayName}
                                {isSelf ? " (Anda)" : ""}
                              </p>
                              <p className="text-xs text-[#4A3228]">
                                {member.tier ? `Tier ${member.tier}` : `Level ${member.level || 1}`}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-extrabold tabular-nums text-[#005367]">
                            {xpValue.toLocaleString("id-ID")} XP
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 text-center">
                  <Link
                    to={customerSession ? "/app/leaderboard" : "/login"}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#286B80] bg-white px-5 py-2.5 text-sm font-bold text-[#005367] transition hover:bg-[#E8D2B5]/40"
                  >
                    <span>
                      {customerSession ? "Buka Papan Peringkat Lengkap" : "Masuk untuk Lihat Posisi Anda"}
                    </span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#286B80]/15 bg-[#2C1810] text-white">
        <div className="flex flex-col max-w-6xl gap-4 px-4 py-8 mx-auto sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-base font-extrabold text-white font-jakarta">Ilmora Cafe</p>
            <p className="mt-1 text-xs text-[#E8D2B5]">
              Program Loyalitas Member & Gamifikasi Pelanggan
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              to={memberDestination}
              className="inline-flex min-h-[44px] items-center font-semibold text-white hover:text-[#E8D2B5]"
            >
              {memberCtaLabel}
            </Link>
            <Link
              to="/staff/login"
              className="inline-flex min-h-[44px] items-center font-semibold text-[#E8D2B5] hover:text-white"
            >
              Portal Kasir & Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
