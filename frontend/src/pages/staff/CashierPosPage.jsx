import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  TicketCheck,
  Trash2,
  TriangleAlert,
  UserCheck,
  UserX
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { PosHistoryTable } from "../../components/staff/PosHistoryTable";
import { QrScannerModal } from "../../components/staff/QrScannerModal";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  calculateRecipeNeeds,
  fmtDate,
  fmtIDR,
  fmtNumber,
  formatBaseQuantity,
  getMenuMaxPortions,
  isVoucherExpired,
  parseIlmoraQR,
  tierBadgeVariant,
  tierFromXp
} from "../../lib/utils";
import { getPosHistory, useLoyalty } from "../../services/loyaltyStore";

// Angka rupiah di label voucher bisa memakai singkatan: "25rb", "25 ribu",
// "1,5jt". Tanpa pengali ini batas "Maks. Rp 25rb" terbaca 25 rupiah.
const parseLabelRupiah = (num, suffix) => {
  const base = Number(String(num).replace(/\./g, "").replace(",", "."));
  const mult = /^(rb|ribu|k)$/.test(suffix || "") ? 1000
    : /^(jt|juta)$/.test(suffix || "") ? 1000000 : 1;
  return base * mult;
};

export function CashierPosPage() {
  const {
    members,
    menus,
    ingredients,
    promos,
    vouchers,
    conversionRatio,
    findMember,
    createTransaction,
    lookupVoucher,
    redeemVoucher
  } = useLoyalty();

  // Transaction state
  const [memberQuery, setMemberQuery] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id || "ILM-001");
  const [isGuest, setIsGuest] = useState(false);
  const [menuCat, setMenuCat] = useState("all");
  const [cart, setCart] = useState([]);
  const [customAmount, setCustomAmount] = useState("");
  const [txError, setTxError] = useState("");
  const [txVoucherCode, setTxVoucherCode] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [receiptModal, setReceiptModal] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState("transaksi");

  useEffect(() => {
    let cancelled = false;
    getPosHistory().then((rows) => {
      if (cancelled) return;
      setTransactions((current) => [
        ...current.filter((transaction) => !rows.some((row) => row.id === transaction.id)),
        ...rows
      ].sort((a, b) => b.createdAt - a.createdAt || Number(b.id) - Number(a.id)).slice(0, 8));
    }).catch((error) => {
      if (!cancelled) setHistoryError(error.message);
    }).finally(() => {
      if (!cancelled) setHistoryLoading(false);
    });
    return () => { cancelled = true; };
  }, [historyAttempt]);

  // QR Scanner modal
  const [scanOpen, setScanOpen] = useState(false);
  const [scanMode, setScanMode] = useState("member");

  // Voucher redeem state
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherMsg, setVoucherMsg] = useState({ type: "", text: "" });

  const selectedMember = useMemo(
    () => (!isGuest ? members.find((m) => m.id === selectedMemberId) || null : null),
    [members, selectedMemberId, isGuest]
  );

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return members.slice(0, 6);
    return members.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  }, [members, memberQuery]);

  const filteredMenus = useMemo(() => {
    if (menuCat === "all") return menus;
    return menus.filter((m) => m.cat === menuCat);
  }, [menus, menuCat]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );

  const cartIngredientReport = useMemo(() => {
    const needs = calculateRecipeNeeds(cart, menus);
    return Object.entries(needs).map(([ingredientId, needed]) => {
      const ing = ingredients.find((i) => i.id === ingredientId);
      const available = Number(ing?.stockBase ?? 0);
      const after = Math.round((available - needed) * 100) / 100;
      const minStock = Number(ing?.minStockBase ?? 0);
      return {
        ingredientId,
        name: ing?.name || ingredientId,
        baseUnit: ing?.baseUnit || "unit",
        needed,
        available,
        after,
        isInsufficient: !ing || available < needed,
        isWillBeLow: Boolean(ing) && available >= needed && (after === 0 || (minStock > 0 && after <= minStock))
      };
    });
  }, [cart, menus, ingredients]);

  const hasInsufficientStock = useMemo(
    () => cartIngredientReport.some((r) => r.isInsufficient),
    [cartIngredientReport]
  );

  const lowAfterCartItems = useMemo(
    () => cartIngredientReport.filter((r) => !r.isInsufficient && r.isWillBeLow),
    [cartIngredientReport]
  );

  const txVoucher = useMemo(
    () => (txVoucherCode.trim() ? lookupVoucher(txVoucherCode) : null),
    [txVoucherCode, vouchers]
  );
  const subtotalAmount = Number(customAmount) > 0 ? Number(customAmount) : cartTotal;
  const voucherDiscount = useMemo(() => {
    if (!txVoucher || txVoucher.used || isVoucherExpired(txVoucher) || isGuest) return 0;
    if (selectedMember && txVoucher.memberId && txVoucher.memberId !== selectedMember.id) return 0;
    const low = String(txVoucher.label || "").toLowerCase();
    if (/\b(gratis|free)\b/.test(low)) {
      const normalizeMenu = (name) => name.trim().replace(/\s+ilmora$/, "").replace(/\s+/g, " ").replace(/^es kopi susu$/, "kopi susu");
      const eligible = low.replace(/\b(gratis|free)\b/g, "").split("/").map(normalizeMenu);
      const hit = cart.find((item) => eligible.includes(normalizeMenu(String(item.name || "").toLowerCase())));
      return hit ? Math.min(hit.price, subtotalAmount) : 0;
    }
    const pct = low.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (pct) {
      let d = Math.floor(subtotalAmount * Number(pct[1].replace(",", ".")) / 100);
      const cap = low.match(/maks[^0-9]*([0-9][0-9.,]*)\s*(rb|ribu|k|jt|juta)?/);
      if (cap) d = Math.min(d, parseLabelRupiah(cap[1], cap[2]));
      return Math.min(d, subtotalAmount);
    }
    const rp = low.match(/rp\s*([0-9][0-9.,]*)\s*(rb|ribu|k|jt|juta)?/);
    if (rp) return Math.min(parseLabelRupiah(rp[1], rp[2]), subtotalAmount);
    if (txVoucher.value != null && txVoucher.value > 100) return Math.min(txVoucher.value, subtotalAmount);
    if (txVoucher.value != null && txVoucher.value > 0) return Math.min(Math.floor(subtotalAmount * txVoucher.value / 100), subtotalAmount);
    return 0;
  }, [txVoucher, subtotalAmount, cart, isGuest, selectedMember]);
  const effectiveAmount = Math.max(0, subtotalAmount - voucherDiscount);
  const estUnits = Math.floor(Math.max(0, effectiveAmount) / Math.max(1, conversionRatio.idrPerUnit));
  const estPoints = isGuest ? 0 : estUnits * conversionRatio.pointsPerUnit;
  const estXp = isGuest ? 0 : estUnits * conversionRatio.xpPerUnit;
  const nextTier = selectedMember ? tierFromXp(selectedMember.xp + estXp) : null;

  const addToCart = (menu) => {
    setTxError("");
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.id === menu.id);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { ...menu, qty: 1 }];
    });
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (checkingOut) return;
    setTxError("");
    if (!isGuest && !selectedMember) {
      setTxError("Pilih member atau aktifkan mode Non-Member.");
      return;
    }
    if (customAmount !== "" && Number(customAmount) <= 0) {
      setTxError("Nominal transaksi harus lebih dari Rp 0.");
      return;
    }
    setCheckingOut(true);
    const res = await createTransaction({
      memberId: selectedMemberId,
      isGuest,
      cartItems: cart,
      customAmount: customAmount ? Number(customAmount) : 0,
      voucherCode: txVoucherCode.trim() || null,
      promoCode: promoCode.trim() || null
    }).finally(() => setCheckingOut(false));
    if (!res.ok) {
      setTxError(res.error);
      return;
    }
    setTransactions((current) => [res.transaction, ...current.filter((tx) => tx.id !== res.transaction.id)].slice(0, 8));
    setReceiptModal(res);
    // Reset otomatis seluruh state transaksi kasir setelah selesai
    setCart([]);
    setCustomAmount("");
    setTxVoucherCode("");
    setPromoCode("");
    setMemberQuery("");
    setSelectedMemberId("");
    setIsGuest(false);
    setMenuCat("all");
  };

  const handleQrDetected = (raw) => {
    const parsed = parseIlmoraQR(raw);
    if (scanMode === "member") {
      const found = findMember(raw);
      if (found) {
        setIsGuest(false);
        setSelectedMemberId(found.id);
        setMemberQuery(found.id);
        setTxError("");
      } else {
        setTxError(`QR Member tidak dikenali (${parsed?.code || raw}).`);
      }
    } else {
      const code = parsed?.code || raw;
      setVoucherInput(code);
      setVoucherMsg({ type: "", text: "" });
    }
  };

  const previewVoucher = useMemo(() => lookupVoucher(voucherInput), [voucherInput, vouchers]);
  const enteredPromo = promos.find((promo) => promo.code.toUpperCase() === voucherInput.trim().toUpperCase());

  const handleRedeemVoucher = async (e) => {
    e.preventDefault();
    if (enteredPromo && !previewVoucher) {
      setPromoCode(enteredPromo.code);
      setVoucherMsg({ type: "", text: "" });
      setActiveTab("transaksi");
      return;
    }
    const res = await redeemVoucher(voucherInput);
    if (!res.ok) {
      setVoucherMsg({ type: "error", text: res.error });
      return;
    }
    setVoucherMsg({
      type: "success",
      text: `Voucher ${res.voucher.label} (${res.voucher.code}) milik ${res.voucher.memberName} berhasil diverifikasi dan ditandai terpakai.`
    });
  };

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <TabsList>
            <TabsTrigger value="transaksi">Simulasi Transaksi Kasir</TabsTrigger>
            <TabsTrigger value="voucher">Redeem Voucher QR</TabsTrigger>
          </TabsList>
          <p className="text-xs text-mutedslate">
            Rasio aktif: <span className="font-jakarta font-bold text-espresso">{conversionRatio.pointsPerUnit} Poin</span> &amp;{" "}
            <span className="font-jakarta font-bold text-espresso">{conversionRatio.xpPerUnit} XP</span> per {fmtIDR(conversionRatio.idrPerUnit)}
          </p>
        </div>

        {/* TAB 1: TRANSAKSI KASIR */}
        <TabsContent value="transaksi" className="space-y-6">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Kolom Kiri: Pilih Member & Item Menu */}
            <div className="lg:col-span-7 space-y-5">
              {/* Identifikasi Member */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>1. Identifikasi Pelanggan</CardTitle>
                      <CardDescription>Cari ID Member, pindai QR, atau pilih mode Non-Member.</CardDescription>
                    </div>
                    <Button
                      variant={isGuest ? "espresso" : "outline"}
                      size="sm"
                      onClick={() => {
                        setIsGuest((v) => !v);
                        setTxError("");
                      }}
                    >
                      {isGuest ? <UserCheck className="w-4 h-4" aria-hidden="true" /> : <UserX className="w-4 h-4" aria-hidden="true" />}
                      {isGuest ? "Kembali ke Mode Member" : "Non-Member / Guest"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!isGuest ? (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-mutedslate absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                          <Input
                            aria-label="Cari ID, nama, atau nomor HP member"
                            value={memberQuery}
                            onChange={(e) => setMemberQuery(e.target.value)}
                            placeholder="Cari ID (ILM-001), nama, atau no HP..."
                            className="pl-10"
                          />
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setScanMode("member");
                            setScanOpen(true);
                          }}
                          className="shrink-0"
                        >
                          <QrCode className="w-4 h-4" aria-hidden="true" />
                          Scan QR Member
                        </Button>
                      </div>

                      {filteredMembers.length === 0 ? (
                        <StateBox
                          state="empty"
                          title="Member tidak ditemukan"
                          description="Periksa kembali ID Member atau ubah ke mode Non-Member."
                        />
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2">
                          {filteredMembers.map((m) => {
                            const active = m.id === selectedMemberId;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setSelectedMemberId(m.id);
                                  setTxError("");
                                }}
                                className={`min-h-[54px] p-3 rounded-xl border text-left transition-all ${
                                  active
                                    ? "border-primary bg-primary-soft/80 shadow-card"
                                    : "border-primary/15 bg-canvas hover:bg-white"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-jakarta font-bold text-xs text-primary-dark">{m.id}</span>
                                  <Badge variant={tierBadgeVariant(m.tier)} className="text-[10px]">
                                    {m.tier}
                                  </Badge>
                                </div>
                                <p className="font-jakarta font-semibold text-sm text-espresso truncate mt-0.5">
                                  {m.name}
                                </p>
                                <p className="text-[11px] text-mutedslate tabular-nums">
                                  {fmtNumber(m.points)} Poin · {fmtNumber(m.xp)} XP
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                      Mode <strong>Pelanggan Non-Member / Guest</strong> aktif. Transaksi tetap dicatat sebagai simulasi penjualan, tanpa penambahan Poin atau XP.
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Pilihan Menu */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>2. Pilih Menu Pesanan</CardTitle>
                      <CardDescription>Klik item menu untuk menambah ke keranjang simulasi kasir.</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: "all", label: "Semua" },
                        { id: "coffee", label: "Coffee" },
                        { id: "non", label: "Non-Coffee" },
                        { id: "pastry", label: "Pastry" }
                      ].map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setMenuCat(c.id)}
                          className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-jakarta font-semibold transition-colors ${
                            menuCat === c.id
                              ? "bg-primary text-white"
                              : "bg-primary-soft text-primary-dark hover:bg-primary/15"
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {filteredMenus.map((menu) => {
                      const capacity = getMenuMaxPortions(menu, ingredients);
                      const isOut = capacity !== null && capacity.maxPortions === 0;
                      const isLow =
                        capacity !== null &&
                        !isOut &&
                        (capacity.hasLowIngredient || capacity.maxPortions <= 5);
                      return (
                        <button
                          key={menu.id}
                          type="button"
                          disabled={isOut}
                          onClick={() => addToCart(menu)}
                          className={`group rounded-xl border p-2.5 text-left transition-all flex items-center gap-2.5 ${
                            isOut
                              ? "border-danger/25 bg-danger-soft/30 opacity-65 cursor-not-allowed"
                              : "border-primary/15 bg-canvas hover:bg-white hover:border-primary/40"
                          }`}
                        >
                          <img
                            src={menu.img}
                            alt={menu.name}
                            width={48}
                            height={48}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 bg-cream/40"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-jakarta font-semibold text-xs text-espresso truncate">
                              {menu.name}
                            </p>
                            <p className="text-xs font-bold text-primary tabular-nums mt-0.5">
                              {fmtIDR(menu.price)}
                            </p>
                            {capacity !== null && (
                              <p
                                className={`text-[10px] font-semibold mt-0.5 tabular-nums ${
                                  isOut
                                    ? "text-danger-foreground"
                                    : isLow
                                    ? "text-amber-700"
                                    : "text-mutedslate"
                                }`}
                              >
                                {isOut
                                  ? "Stok bahan habis"
                                  : isLow
                                  ? `Stok menipis (${capacity.maxPortions} porsi)`
                                  : `±${fmtNumber(capacity.maxPortions)} porsi`}
                              </p>
                            )}
                          </div>
                          <Plus
                            className="w-4 h-4 text-primary shrink-0 opacity-75 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Kolom Kanan: Ringkasan & Simulasi Earning */}
            <div className="lg:col-span-5 space-y-5">
              <Card className="border-primary/20 shadow-soft">
                <CardHeader>
                  <CardTitle>3. Ringkasan &amp; Simulasi Earning</CardTitle>
                  <CardDescription>
                    Perhitungan Poin &amp; XP otomatis secara real-time saat transaksi disimpan.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCheckout} className="space-y-4">
                    {/* Member summary banner */}
                    <div className="rounded-2xl bg-espresso text-white p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-cream/90 font-jakarta font-semibold">
                          {isGuest ? "Pelanggan Non-Member" : selectedMember?.id || "-"}
                        </span>
                        {selectedMember && (
                          <Badge variant="cream" className="text-[11px]">
                            {selectedMember.tier}
                          </Badge>
                        )}
                      </div>
                      <p className="font-jakarta font-bold text-base">
                        {isGuest ? "Guest (Tanpa Poin)" : selectedMember?.name || "Pilih member"}
                      </p>
                      {selectedMember && (
                        <div className="flex items-center gap-4 text-xs text-cream/90 tabular-nums pt-1">
                          <span>Saldo: {fmtNumber(selectedMember.points)} Poin</span>
                          <span>Total XP: {fmtNumber(selectedMember.xp)}</span>
                        </div>
                      )}
                    </div>

                    {/* Cart Items */}
                    <div className="space-y-2">
                      <p className="text-xs font-jakarta font-bold text-espresso">Item Pesanan</p>
                      {cart.length === 0 ? (
                        <p className="text-xs text-mutedslate rounded-xl bg-canvas p-3 border border-dashed border-primary/20">
                          Belum ada menu dipilih. Pilih menu di sebelah kiri atau isi nominal langsung di bawah.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {cart.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-2 border border-primary/10"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-jakarta font-semibold text-espresso truncate">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-mutedslate tabular-nums">
                                  {fmtIDR(item.price)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Kurangi ${item.name}`}
                                  onClick={() => updateCartQty(item.id, -1)}
                                  className="h-8 w-8 rounded-lg border border-primary/20 bg-white flex items-center justify-center hover:bg-primary-soft"
                                >
                                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <span className="w-5 text-center text-xs font-bold tabular-nums">
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tambah ${item.name}`}
                                  onClick={() => updateCartQty(item.id, 1)}
                                  className="h-8 w-8 rounded-lg border border-primary/20 bg-white flex items-center justify-center hover:bg-primary-soft"
                                >
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${item.name}`}
                                  onClick={() => updateCartQty(item.id, -item.qty)}
                                  className="h-8 w-8 rounded-lg text-danger hover:bg-danger-soft/60 flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Optional manual amount */}
                    <div>
                      <label htmlFor="kasir-custom-amount" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Nominal Transaksi Manual (Opsional, Rp)
                      </label>
                      <Input
                        id="kasir-custom-amount"
                        type="number"
                        value={customAmount}
                        onChange={(e) => {
                          setCustomAmount(e.target.value);
                          setTxError("");
                        }}
                        placeholder={cartTotal > 0 ? `Otomatis dari keranjang (${fmtIDR(cartTotal)})` : "Contoh: 50000"}
                      />
                    </div>

                    <div>
                      <label htmlFor="kasir-promo-code" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Kode Promo Member (Opsional)
                      </label>
                      <Input
                        id="kasir-promo-code"
                        value={promoCode}
                        onChange={(e) => { setPromoCode(e.target.value); setTxError(""); }}
                        placeholder="Contoh: WEEKEND2X"
                      />
                      {promoCode.trim() && (
                        <p className="text-[11px] mt-1 text-mutedslate">
                          {isGuest ? "Pilih member untuk memakai kode promo." : "Syarat promo diperiksa saat transaksi dicatat."}
                        </p>
                      )}
                    </div>

                    {/* Voucher potongan transaksi */}
                    <div>
                      <label htmlFor="kasir-voucher-code" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Kode Voucher Member (Opsional)
                      </label>
                      <Input
                        id="kasir-voucher-code"
                        value={txVoucherCode}
                        onChange={(e) => { setTxVoucherCode(e.target.value); setTxError(""); }}
                        placeholder="Contoh: ILM-CAT-XXXX"
                      />
                      {txVoucherCode.trim() && (
                        txVoucher ? (
                          <p className="text-[11px] mt-1 font-semibold text-emerald-800">
                            {txVoucher.label} milik {txVoucher.memberName || txVoucher.memberId}
                            {voucherDiscount > 0 ? ` — potongan ${fmtIDR(voucherDiscount)}` : " — belum memberi potongan untuk keranjang ini"}
                          </p>
                        ) : (
                          <p className="text-[11px] mt-1 text-mutedslate">Kode voucher diperiksa ke server saat transaksi dicatat.</p>
                        )
                      )}
                    </div>

                    {/* Earning preview */}
                    <div className="rounded-2xl bg-primary-soft/80 border border-primary/20 p-4 space-y-2">
                      {voucherDiscount > 0 && (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-mutedslate">Subtotal</span>
                            <span className="tabular-nums">{fmtIDR(subtotalAmount)}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                            <span>Potongan voucher {txVoucher?.label}</span>
                            <span className="tabular-nums">-{fmtIDR(voucherDiscount)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-mutedslate font-medium">Total Bayar</span>
                        <span className="font-jakarta font-extrabold text-lg text-espresso tabular-nums">
                          {fmtIDR(effectiveAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-primary/15">
                        <span className="text-primary-dark font-semibold">Estimasi Reward Member</span>
                        <span className="font-jakarta font-bold text-primary-dark tabular-nums">
                          +{fmtNumber(estPoints)} Poin · +{fmtNumber(estXp)} XP
                        </span>
                      </div>
                      {selectedMember && nextTier && nextTier !== selectedMember.tier && (
                        <p className="text-xs font-semibold text-emerald-800 bg-emerald-100 rounded-lg px-2.5 py-1.5">
                          Transaksi ini menaikkan tier member dari {selectedMember.tier} ke {nextTier}.
                        </p>
                      )}
                    </div>

                    {/* Kebutuhan Stok Bahan Baku */}
                    {cartIngredientReport.length > 0 && (
                      <div className="rounded-2xl border border-primary/15 bg-canvas p-3.5 space-y-2">
                        <p className="text-xs font-jakarta font-bold text-espresso">
                          Kebutuhan Stok Bahan Baku (Otomatis Berkurang)
                        </p>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {cartIngredientReport.map((item) => (
                            <div
                              key={item.ingredientId}
                              className={`flex items-center justify-between gap-2 text-xs rounded-lg px-2.5 py-1.5 ${
                                item.isInsufficient
                                  ? "bg-danger-soft text-danger-foreground font-semibold"
                                  : item.isWillBeLow
                                  ? "bg-amber-50 text-amber-900"
                                  : "bg-white text-espresso"
                              }`}
                            >
                              <span className="truncate">{item.name}</span>
                              <span className="tabular-nums shrink-0">
                                -{formatBaseQuantity(item.needed, item.baseUnit)} (sisa{" "}
                                {item.isInsufficient
                                  ? `${formatBaseQuantity(item.available, item.baseUnit)} · Kurang`
                                  : formatBaseQuantity(item.after, item.baseUnit)}
                                )
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasInsufficientStock && (
                      <div
                        role="alert"
                        className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                      >
                        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Stok bahan baku tidak mencukupi untuk pesanan di keranjang. Kurangi jumlah item atau lakukan restok di menu Bahan Baku.
                        </span>
                      </div>
                    )}

                    {!hasInsufficientStock && lowAfterCartItems.length > 0 && (
                      <div
                        role="status"
                        className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2 font-medium"
                      >
                        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                        <span>
                          Peringatan stok menipis setelah transaksi:{" "}
                          {lowAfterCartItems
                            .map((i) => `${i.name} (sisa ${formatBaseQuantity(i.after, i.baseUnit)})`)
                            .join(", ")}
                          .
                        </span>
                      </div>
                    )}

                    {txError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                      >
                        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{txError}</span>
                      </div>
                    )}

                    <Button type="submit" size="lg" className="w-full" disabled={hasInsufficientStock || checkingOut}>
                      <Receipt className="w-4 h-4" aria-hidden="true" />
                      {checkingOut ? "Mencatat transaksi…" : "Catat Transaksi Simulasi"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Riwayat Transaksi Kasir */}
          <Card>
            <CardHeader>
              <CardTitle>Riwayat Transaksi Terakhir</CardTitle>
              <CardDescription>Daftar pencatatan transaksi simulasi terbaru pada cabang utama.</CardDescription>
            </CardHeader>
            <CardContent>
              {historyError && (
                <div role="alert" className="mb-3 flex items-center gap-3 text-sm text-danger-foreground">
                  <span>{historyError}</span>
                  <Button variant="outline" size="sm" onClick={() => {
                    setHistoryError("");
                    setHistoryLoading(true);
                    setHistoryAttempt((value) => value + 1);
                  }}>Muat ulang</Button>
                </div>
              )}
              {historyLoading && <StateBox state="loading" title="Memuat riwayat transaksi" />}
              {!historyLoading && !historyError && transactions.length === 0 && (
                <StateBox
                  state="empty"
                  title="Belum ada transaksi tercatat"
                  description="Input transaksi pertama menggunakan formulir kasir di atas."
                />
              )}
              {transactions.length > 0 && (
                <PosHistoryTable transactions={transactions} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: REDEEM VOUCHER QR */}
        <TabsContent value="voucher">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>Verifikasi &amp; Redeem Voucher Member</CardTitle>
                <CardDescription>
                  Pindai QR Voucher pelanggan atau masukkan kode (contoh: ILM-20-8X2K) untuk menandai voucher terpakai.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleRedeemVoucher} className="space-y-3">
                  <div>
                    <label htmlFor="voucher-code-input" className="block text-xs font-jakarta font-semibold text-espresso mb-1.5">
                      Kode Voucher / Payload QR
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        id="voucher-code-input"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value);
                          setVoucherMsg({ type: "", text: "" });
                        }}
                        placeholder="Masukkan kode voucher (mis. ILM-20-8X2K)"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setScanMode("voucher");
                          setScanOpen(true);
                        }}
                        className="shrink-0"
                      >
                        <QrCode className="w-4 h-4" aria-hidden="true" />
                        Scan QR
                      </Button>
                    </div>
                  </div>

                  {voucherInput.trim() && (
                    <div className="rounded-xl border border-primary/15 bg-canvas p-3.5 text-xs space-y-1.5">
                      {previewVoucher ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-jakarta font-bold text-sm text-espresso">{previewVoucher.label}</span>
                            <Badge
                              variant={
                                previewVoucher.used
                                  ? "outline"
                                  : isVoucherExpired(previewVoucher)
                                  ? "danger"
                                  : "success"
                              }
                            >
                              {previewVoucher.used
                                ? "Sudah Terpakai"
                                : isVoucherExpired(previewVoucher)
                                ? "Kedaluwarsa"
                                : "Aktif"}
                            </Badge>
                          </div>
                          <p className="text-mutedslate">
                            Pemilik: <strong>{previewVoucher.memberName}</strong> ({previewVoucher.memberId})
                          </p>
                          <p className="text-mutedslate">
                            Berlaku hingga: {fmtDate(previewVoucher.expiresAt)}
                          </p>
                        </>
                      ) : enteredPromo ? (
                        <p className="text-mutedslate">Kode promo {enteredPromo.code} dapat dipakai saat mencatat transaksi member.</p>
                      ) : (
                        <p className="text-danger-foreground font-medium">
                          Gunakan tombol di bawah untuk memeriksa kode voucher ke server.
                        </p>
                      )}
                    </div>
                  )}

                  {voucherMsg.text && (
                    <div
                      role={voucherMsg.type === "error" ? "alert" : "status"}
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 border ${
                        voucherMsg.type === "error"
                          ? "bg-danger-soft border-danger/30 text-danger-foreground"
                          : "bg-emerald-50 border-emerald-200 text-emerald-900"
                      }`}
                    >
                      {voucherMsg.type === "error" ? (
                        <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{voucherMsg.text}</span>
                    </div>
                  )}

                  <Button type="submit" size="lg" className="w-full">
                    <TicketCheck className="w-4 h-4" aria-hidden="true" />
                    {enteredPromo && !previewVoucher ? "Gunakan di Transaksi" : "Verifikasi & Gunakan Voucher"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle>Daftar Voucher Simulasi (Untuk Pengujian)</CardTitle>
                <CardDescription>Klik kode voucher di bawah untuk menguji skenario aktif, terpakai, dan kedaluwarsa.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {vouchers.map((v) => {
                  const expired = isVoucherExpired(v);
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl border border-primary/15 bg-canvas p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-jakarta font-bold text-sm text-espresso">{v.code}</span>
                          <Badge variant={v.used ? "outline" : expired ? "danger" : "success"}>
                            {v.used ? "Terpakai" : expired ? "Kedaluwarsa" : "Aktif"}
                          </Badge>
                        </div>
                        <p className="text-xs text-mutedslate mt-0.5">
                          {v.label} · {v.memberName} ({v.memberId})
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setVoucherInput(v.code);
                          setVoucherMsg({ type: "", text: "" });
                        }}
                      >
                        Pilih Kode
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Konfirmasi Transaksi Sukses */}
      <Dialog open={Boolean(receiptModal)} onOpenChange={(open) => !open && setReceiptModal(null)}>
        <DialogContent
          title="Transaksi Berhasil & Poin Terkreditkan"
          description="Ringkasan pencatatan transaksi simulasi kasir Ilmora Cafe."
        >
          {receiptModal && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-primary-soft/80 border border-primary/20 p-4 text-center space-y-1">
                <p className="text-xs font-jakarta font-bold uppercase text-primary-dark">
                  {receiptModal.transaction.receiptNo}
                </p>
                <p className="font-jakarta font-extrabold text-2xl text-espresso tabular-nums">
                  {fmtIDR(receiptModal.transaction.amount)}
                </p>
                <p className="text-xs text-mutedslate">{receiptModal.transaction.itemsSummary}</p>
                {receiptModal.transaction.discount > 0 && (
                  <p className="text-xs font-semibold text-emerald-800">
                    Subtotal {fmtIDR(receiptModal.transaction.subtotal)} · Potongan voucher {receiptModal.transaction.voucher?.label} -{fmtIDR(receiptModal.transaction.discount)}
                  </p>
                )}
              </div>

              {receiptModal.memberAfter ? (
                <div className="rounded-2xl border border-primary/15 p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-jakarta font-bold text-sm text-espresso">
                      {receiptModal.memberAfter.name} ({receiptModal.memberAfter.id})
                    </p>
                    <p className="text-xs font-semibold text-primary tabular-nums">
                      +{receiptModal.transaction.pointsEarned} Poin · +{receiptModal.transaction.xpEarned} XP
                    </p>
                    {receiptModal.transaction.promoCodes.length > 0 && (
                      <p className="text-xs text-mutedslate">
                        Promo {receiptModal.transaction.promoCodes.join(", ")} · +{receiptModal.transaction.passXpEarned} Pass XP
                      </p>
                    )}
                    <p className="text-xs text-mutedslate tabular-nums">
                      Saldo terbaru: {fmtNumber(receiptModal.memberAfter.points)} Poin · Tier {receiptModal.memberAfter.tier}
                    </p>
                  </div>
                  <div className="p-2 bg-white rounded-xl border border-primary/10 shrink-0">
                    <QRCodeSVG value={`ILMORA-MEMBER:${receiptModal.memberAfter.id}`} size={64} />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-mutedslate text-center">
                  Transaksi dicatat sebagai Pelanggan Non-Member.
                </p>
              )}

              {receiptModal.ingredientDeductions?.length > 0 && (
                <div className="rounded-2xl border border-primary/15 bg-canvas p-3.5 space-y-1.5">
                  <p className="text-xs font-jakarta font-bold text-espresso">
                    Stok Bahan Baku Terpakai
                  </p>
                  {receiptModal.ingredientDeductions.map((d) => (
                    <div
                      key={d.ingredientId}
                      className="flex items-center justify-between gap-2 text-xs text-mutedslate tabular-nums"
                    >
                      <span className="text-espresso font-medium">{d.ingredientName}</span>
                      <span>
                        -{formatBaseQuantity(d.deductedBase, d.baseUnit)} (sisa{" "}
                        {formatBaseQuantity(d.afterBase, d.baseUnit)})
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <Button onClick={() => setReceiptModal(null)} className="w-full">
                Selesai &amp; Kembali ke Kasir
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QrScannerModal
        open={scanOpen}
        onOpenChange={setScanOpen}
        onDetected={handleQrDetected}
        mode={scanMode}
      />
    </div>
  );
}
