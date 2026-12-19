import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  UtensilsCrossed
} from "lucide-react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { RestockHistory } from "../../components/staff/RestockHistory";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SelectNative,
  StateBox
} from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import {
  BASE_UNIT_OPTIONS,
  convertToBaseUnit,
  fmtDateTime,
  fmtIDR,
  fmtNumber,
  formatBaseQuantity,
  formatIngredientEquivalent,
  getDefaultConversion,
  getIngredientStockStatus,
  getMenuMaxPortions,
  PURCHASE_UNIT_OPTIONS
} from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

const CATEGORY_OPTIONS = ["Dairy", "Kopi", "Pemanis", "Powder", "Teh", "Pastry", "Kemasan", "Umum"];

const EMPTY_FORM = {
  id: null,
  name: "",
  category: "Dairy",
  purchaseUnit: "liter",
  baseUnit: "ml",
  conversionFactor: "1000",
  stockInputMode: "purchase",
  initialQty: "1",
  stockBase: "1000",
  minStockBase: "1000"
};

export function StaffIngredientsPage() {
  const {
    ingredients,
    menus,
    ingredientLogs,
    addIngredient,
    updateIngredient,
    restockIngredient,
    deleteIngredient,
    updateMenuRecipe
  } = useLoyalty();

  // Tab & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [menuSearch, setMenuSearch] = useState("");
  const [menuCat, setMenuCat] = useState("all");

  // Add / Edit Ingredient Modal
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");

  // Restock Modal
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockMode, setRestockMode] = useState("purchase");
  const [restockAmount, setRestockAmount] = useState("1");
  const [restockNote, setRestockNote] = useState("");
  const [restockError, setRestockError] = useState("");
  const [restockHistoryVersion, setRestockHistoryVersion] = useState(0);
  const [savingRestock, setSavingRestock] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Menu Recipe Modal
  const [recipeMenu, setRecipeMenu] = useState(null);
  const [recipeDraft, setRecipeDraft] = useState([]);
  const [recipeError, setRecipeError] = useState("");

  // Enriched stats
  const enrichedIngredients = useMemo(
    () =>
      ingredients.map((ing) => {
        const status = getIngredientStockStatus(ing);
        const usedInMenus = menus.filter((m) =>
          (m.recipe || []).some((r) => r.ingredientId === ing.id)
        );
        return { ...ing, status, usedInMenus };
      }),
    [ingredients, menus]
  );

  const summary = useMemo(() => {
    const total = enrichedIngredients.length;
    const safe = enrichedIngredients.filter((i) => i.status.code === "OK").length;
    const attention = enrichedIngredients.filter((i) => i.status.code !== "OK").length;
    const menusWithRecipe = menus.filter((m) => Array.isArray(m.recipe) && m.recipe.length > 0).length;
    return { total, safe, attention, menusWithRecipe };
  }, [enrichedIngredients, menus]);

  const lowOrOutItems = useMemo(
    () => enrichedIngredients.filter((i) => i.status.code !== "OK"),
    [enrichedIngredients]
  );

  const filteredIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedIngredients.filter((ing) => {
      if (statusFilter !== "ALL" && ing.status.code !== statusFilter) return false;
      if (!q) return true;
      return (
        ing.name.toLowerCase().includes(q) ||
        (ing.category || "").toLowerCase().includes(q) ||
        ing.baseUnit.toLowerCase().includes(q) ||
        ing.purchaseUnit.toLowerCase().includes(q)
      );
    });
  }, [enrichedIngredients, searchQuery, statusFilter]);

  const filteredMenus = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menus.filter((m) => {
      if (menuCat !== "all" && m.cat !== menuCat) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || (m.desc || "").toLowerCase().includes(q);
    });
  }, [menus, menuCat, menuSearch]);

  // Handlers: Add / Edit Ingredient
  const openAddModal = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  };

  const openEditModal = (ing) => {
    setForm({
      id: ing.id,
      name: ing.name,
      category: ing.category || "Umum",
      purchaseUnit: ing.purchaseUnit || "liter",
      baseUnit: ing.baseUnit || "ml",
      conversionFactor: String(ing.conversionFactor || 1),
      stockInputMode: "base",
      initialQty: String(ing.currentStock ?? 0),
      stockBase: String(ing.stockBase ?? 0),
      minStockBase: String(ing.minStockBase ?? 0)
    });
    setFormError("");
    setFormOpen(true);
  };

  const handlePurchaseUnitChange = (nextPurchase) => {
    const preset = PURCHASE_UNIT_OPTIONS.find((u) => u.value === nextPurchase);
    const nextBase = preset ? preset.defaultBaseUnit : form.baseUnit;
    const nextFactor = preset ? preset.defaultFactor : getDefaultConversion(nextPurchase, nextBase);
    setForm((prev) => ({
      ...prev,
      purchaseUnit: nextPurchase,
      baseUnit: nextBase,
      conversionFactor: String(nextFactor)
    }));
  };

  const handleBaseUnitChange = (nextBase) => {
    const nextFactor = getDefaultConversion(form.purchaseUnit, nextBase);
    setForm((prev) => ({
      ...prev,
      baseUnit: nextBase,
      conversionFactor: String(nextFactor)
    }));
  };

  const previewNewStockBase = useMemo(() => {
    const factor = Math.max(1, Number(form.conversionFactor) || 1);
    if (form.id) {
      return Math.max(0, Number(form.stockBase) || 0);
    }
    if (form.stockInputMode === "base") {
      return Math.max(0, Number(form.stockBase) || 0);
    }
    return convertToBaseUnit(form.initialQty, factor);
  }, [form]);

  const handleSubmitIngredient = async (e) => {
    e.preventDefault();
    setFormError("");
    if (form.id) {
      const res = await updateIngredient(form.id, {
        name: form.name,
        category: form.category,
        purchaseUnit: form.purchaseUnit,
        baseUnit: form.baseUnit,
        conversionFactor: Number(form.conversionFactor),
        stockBase: Number(form.stockBase),
        minStockBase: Number(form.minStockBase)
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
    } else {
      const res = await addIngredient({
        name: form.name,
        category: form.category,
        purchaseUnit: form.purchaseUnit,
        baseUnit: form.baseUnit,
        conversionFactor: Number(form.conversionFactor),
        initialPurchaseQty: form.stockInputMode === "purchase" ? Number(form.initialQty) : 0,
        initialBaseQty: form.stockInputMode === "base" ? Number(form.stockBase) : null,
        minStockBase: Number(form.minStockBase)
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
    }
    setFormOpen(false);
  };

  // Handlers: Restock
  const openRestockModal = (ing) => {
    setRestockTarget(ing);
    setRestockMode("purchase");
    setRestockAmount("1");
    setRestockNote("");
    setRestockError("");
  };

  const restockAddedPreview = useMemo(() => {
    if (!restockTarget) return 0;
    const qty = Number(restockAmount) || 0;
    if (qty <= 0) return 0;
    if (restockMode === "base") return Math.round(qty * 100) / 100;
    return convertToBaseUnit(qty, restockTarget.conversionFactor);
  }, [restockTarget, restockAmount, restockMode]);

  const handleConfirmRestock = async (e) => {
    e.preventDefault();
    if (!restockTarget || savingRestock) return;
    setRestockError("");
    setSavingRestock(true);
    const res = await restockIngredient(restockTarget.id, {
      amount: Number(restockAmount),
      inputMode: restockMode,
      note: restockNote
    }).finally(() => setSavingRestock(false));
    if (!res.ok) {
      setRestockError(res.error);
      return;
    }
    setRestockTarget(null);
    setRestockHistoryVersion((version) => version + 1);
  };

  // Handlers: Recipe Editor
  const openRecipeModal = (menu) => {
    setRecipeMenu(menu);
    const existing = Array.isArray(menu.recipe) ? menu.recipe : [];
    setRecipeDraft(
      existing.length > 0
        ? existing.map((r) => ({ ingredientId: r.ingredientId, amount: String(r.amount) }))
        : ingredients[0]
        ? [{ ingredientId: ingredients[0].id, amount: "100" }]
        : []
    );
    setRecipeError("");
  };

  const addRecipeRow = () => {
    if (!ingredients.length) return;
    const usedIds = new Set(recipeDraft.map((r) => r.ingredientId));
    const nextIng = ingredients.find((i) => !usedIds.has(i.id)) || ingredients[0];
    setRecipeDraft((prev) => [...prev, { ingredientId: nextIng.id, amount: "10" }]);
    setRecipeError("");
  };

  const updateRecipeRow = (index, field, value) => {
    setRecipeDraft((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
    setRecipeError("");
  };

  const removeRecipeRow = (index) => {
    setRecipeDraft((prev) => prev.filter((_, idx) => idx !== index));
    setRecipeError("");
  };

  const draftRecipeCapacity = useMemo(() => {
    const clean = recipeDraft
      .filter((r) => r.ingredientId && Number(r.amount) > 0)
      .map((r) => ({ ingredientId: r.ingredientId, amount: Number(r.amount) }));
    if (clean.length === 0) return null;
    return getMenuMaxPortions({ recipe: clean }, ingredients);
  }, [recipeDraft, ingredients]);

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeMenu) return;
    setRecipeError("");
    const res = await updateMenuRecipe(
      recipeMenu.id,
      recipeDraft.map((r) => ({
        ingredientId: r.ingredientId,
        amount: Number(r.amount)
      }))
    );
    if (!res.ok) {
      setRecipeError(res.error);
      return;
    }
    setRecipeMenu(null);
  };

  return (
    <div className="space-y-6">
      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <Boxes className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Total Bahan Baku</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {summary.total}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Stok Aman</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {summary.safe}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Menipis / Habis</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {summary.attention}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cream text-espresso flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-mutedslate">Menu Punya Resep</p>
              <p className="font-jakarta font-extrabold text-xl text-espresso tabular-nums">
                {summary.menusWithRecipe}/{menus.length}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Warning Banner for Low / Out of Stock */}
      {lowOrOutItems.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <TriangleAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-jakarta font-bold text-sm text-amber-950">
                Perhatian: Ada {lowOrOutItems.length} bahan baku menipis atau habis
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {lowOrOutItems
                  .map(
                    (i) =>
                      `${i.name} (${formatBaseQuantity(i.stockBase, i.baseUnit)} / ${formatIngredientEquivalent(i.stockBase, i)})`
                  )
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Badge variant="warning" className="shrink-0 self-start sm:self-center">
            Perlu Restok
          </Badge>
        </div>
      )}

      <Tabs defaultValue="stok">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <TabsList>
            <TabsTrigger value="stok">Stok &amp; Pembelian Bahan Baku</TabsTrigger>
            <TabsTrigger value="resep">Resep &amp; Komposisi Menu</TabsTrigger>
          </TabsList>
          <p className="text-xs text-mutedslate">
            Stok otomatis berkurang saat transaksi menu diproses di kasir.
          </p>
        </div>

        {/* TAB 1: STOK & PEMBELIAN BAHAN BAKU */}
        <TabsContent value="stok" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <CardTitle>Daftar Stok Bahan Baku</CardTitle>
                  <CardDescription>
                    Catat pembelian dalam satuan beli (liter, kg, pack, pcs) yang otomatis terkonversi ke satuan dasar (ml, gram, pcs).
                  </CardDescription>
                </div>
                <Button onClick={openAddModal} className="shrink-0">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Tambah Bahan Baku
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-mutedslate absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Cari bahan baku"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama bahan baku, kategori, atau satuan..."
                    className="pl-10"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "ALL", label: "Semua" },
                    { id: "OK", label: "Aman" },
                    { id: "LOW", label: "Menipis" },
                    { id: "OUT", label: "Habis" }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-jakarta font-semibold transition-colors ${
                        statusFilter === f.id
                          ? "bg-primary text-white"
                          : "bg-primary-soft text-primary-dark hover:bg-primary/15"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredIngredients.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Bahan baku tidak ditemukan"
                  description="Ubah kata kunci pencarian atau tambahkan bahan baku baru."
                  action={
                    <Button variant="outline" size="sm" onClick={openAddModal}>
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Tambah Bahan Baku
                    </Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-primary/15 text-[11px] font-jakarta font-bold uppercase text-mutedslate">
                        <th className="py-2.5 pr-4">Bahan Baku</th>
                        <th className="py-2.5 pr-4">Stok Tersisa</th>
                        <th className="py-2.5 pr-4">Konversi Satuan</th>
                        <th className="py-2.5 pr-4">Min. Stok</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-primary/10">
                      {filteredIngredients.map((ing) => (
                        <tr key={ing.id} className="hover:bg-canvas/70">
                          <td className="py-3 pr-4">
                            <p className="font-jakarta font-bold text-espresso">{ing.name}</p>
                            <p className="text-[11px] text-mutedslate">
                              {ing.category || "Umum"} · Dipakai di {ing.usedInMenus.length} menu
                            </p>
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <p className="font-jakarta font-extrabold text-sm text-primary-dark tabular-nums">
                              {formatBaseQuantity(ing.stockBase, ing.baseUnit)}
                            </p>
                            {(ing.conversionFactor > 1 || ing.purchaseUnit !== ing.baseUnit) && (
                              <p className="text-[11px] text-mutedslate tabular-nums">
                                Setara {formatIngredientEquivalent(ing.stockBase, ing)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs text-mutedslate whitespace-nowrap tabular-nums">
                            1 {ing.purchaseUnit} = {fmtNumber(ing.conversionFactor)} {ing.baseUnit}
                          </td>
                          <td className="py-3 pr-4 text-xs text-mutedslate whitespace-nowrap tabular-nums">
                            {formatBaseQuantity(ing.minStockBase, ing.baseUnit)}
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <Badge variant={ing.status.variant}>{ing.status.label}</Badge>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openRestockModal(ing)}
                                className="h-9 min-h-[36px] px-3"
                              >
                                <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                Restok
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                aria-label={`Edit ${ing.name}`}
                                onClick={() => openEditModal(ing)}
                                className="h-9 min-h-[36px] px-2.5"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Hapus ${ing.name}`}
                                onClick={() => setDeleteTarget(ing)}
                                className="h-9 min-h-[36px] px-2.5 text-danger hover:bg-danger-soft/60"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <RestockHistory key={restockHistoryVersion} />

          {/* Riwayat Pergerakan Stok */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="w-4 h-4 text-primary" aria-hidden="true" />
                Riwayat Pergerakan Stok
              </CardTitle>
              <CardDescription>
                Catatan terbaru penambahan stok (pembelian/restok) maupun pengurangan otomatis dari transaksi kasir.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {ingredientLogs.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Belum ada log pergerakan stok"
                  description="Lakukan restok bahan baku atau catat transaksi menu di kasir untuk melihat riwayat stok."
                />
              ) : (
                <div className="divide-y divide-primary/10">
                  {ingredientLogs.slice(0, 12).map((log) => {
                    const isPositive = log.deltaBase > 0;
                    return (
                      <div
                        key={log.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant={
                                log.type === "restock"
                                  ? "success"
                                  : log.type === "usage"
                                  ? "primary"
                                  : log.type === "opname"
                                  ? "warning"
                                  : "outline"
                              }
                            >
                              {log.type === "restock"
                                ? "Pembelian / Restok"
                                : log.type === "usage"
                                ? "Pemakaian Kasir"
                                : log.type === "opname"
                                ? "Stock Opname"
                                : "Penyesuaian"}
                            </Badge>
                            <span className="font-jakarta font-bold text-espresso">
                              {log.ingredientName}
                            </span>
                          </div>
                          <p className="text-xs text-mutedslate">{log.note}</p>
                        </div>

                        <div className="text-left sm:text-right shrink-0 tabular-nums">
                          <p
                            className={`font-jakarta font-bold ${
                              isPositive ? "text-emerald-700" : "text-danger-foreground"
                            }`}
                          >
                            {isPositive ? "+" : ""}
                            {formatBaseQuantity(log.deltaBase, log.baseUnit)}
                          </p>
                          <p className="text-[11px] text-mutedslate">
                            Sisa: {formatBaseQuantity(log.afterBase, log.baseUnit)} ·{" "}
                            {fmtDateTime(log.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: RESEP & KOMPOSISI MENU */}
        <TabsContent value="resep" className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardList className="w-5 h-5 text-primary" aria-hidden="true" />
                    Pengaturan Resep &amp; Komposisi Bahan Menu
                  </CardTitle>
                  <CardDescription>
                    Tentukan takaran bahan baku per 1 porsi menu. Kasir otomatis mengurangi stok berdasarkan resep ini.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-mutedslate absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Cari menu untuk atur resep"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari nama menu (mis. Kopi Susu, Latte)..."
                    className="pl-10"
                  />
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

              {filteredMenus.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Menu tidak ditemukan"
                  description="Ubah filter kategori atau kata kunci pencarian."
                />
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredMenus.map((menu) => {
                    const recipe = Array.isArray(menu.recipe) ? menu.recipe : [];
                    const capacity = getMenuMaxPortions(menu, ingredients);
                    return (
                      <div
                        key={menu.id}
                        className="rounded-2xl border border-primary/15 bg-canvas p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={menu.img}
                              alt={menu.name}
                              width={52}
                              height={52}
                              className="w-13 h-13 rounded-xl object-cover shrink-0 bg-cream/40"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-jakarta font-bold text-sm text-espresso truncate">
                                  {menu.name}
                                </p>
                                <Badge variant="outline" className="text-[10px] shrink-0">
                                  {menu.cat === "coffee"
                                    ? "Coffee"
                                    : menu.cat === "pastry"
                                    ? "Pastry"
                                    : "Non-Coffee"}
                                </Badge>
                              </div>
                              <p className="text-xs font-bold text-primary tabular-nums mt-0.5">
                                {fmtIDR(menu.price)}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-white border border-primary/10 p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-jakarta font-bold uppercase tracking-wider text-mutedslate">
                                Komposisi Resep
                              </span>
                              {capacity !== null && (
                                <Badge
                                  variant={
                                    capacity.maxPortions === 0
                                      ? "danger"
                                      : capacity.hasLowIngredient || capacity.maxPortions <= 5
                                      ? "warning"
                                      : "success"
                                  }
                                  className="text-[10px]"
                                >
                                  {capacity.maxPortions === 0
                                    ? "Stok Habis"
                                    : `±${fmtNumber(capacity.maxPortions)} porsi`}
                                </Badge>
                              )}
                            </div>

                            {recipe.length === 0 ? (
                              <p className="text-xs text-mutedslate italic">
                                Belum ada resep bahan baku.
                              </p>
                            ) : (
                              <ul className="space-y-1 text-xs">
                                {recipe.map((comp) => {
                                  const ing = ingredients.find((i) => i.id === comp.ingredientId);
                                  if (!ing) return null;
                                  return (
                                    <li
                                      key={comp.ingredientId}
                                      className="flex items-center justify-between gap-2 text-espresso"
                                    >
                                      <span className="truncate">{ing.name}</span>
                                      <span className="font-jakarta font-bold text-primary-dark shrink-0 tabular-nums">
                                        {formatBaseQuantity(comp.amount, ing.baseUnit)}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openRecipeModal(menu)}
                          className="w-full"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          Atur Resep ({recipe.length} bahan)
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG TAMBAH / EDIT BAHAN BAKU */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent
          title={form.id ? "Edit Data Bahan Baku" : "Tambah Bahan Baku Baru"}
          description="Atur satuan beli, satuan pakai dasar, konversi otomatis, dan batas peringatan stok."
        >
          <form onSubmit={handleSubmitIngredient} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ing-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Nama Bahan Baku
                </label>
                <Input
                  id="ing-name"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Contoh: Susu Segar"
                  required
                />
              </div>

              <div>
                <label htmlFor="ing-cat" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Kategori
                </label>
                <SelectNative
                  id="ing-cat"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectNative>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="ing-punit" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Satuan Beli / Besar
                </label>
                <SelectNative
                  id="ing-punit"
                  value={form.purchaseUnit}
                  onChange={(e) => handlePurchaseUnitChange(e.target.value)}
                >
                  {PURCHASE_UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div>
                <label htmlFor="ing-bunit" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Satuan Dasar / Pakai
                </label>
                <SelectNative
                  id="ing-bunit"
                  value={form.baseUnit}
                  onChange={(e) => handleBaseUnitChange(e.target.value)}
                >
                  {BASE_UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div>
                <label htmlFor="ing-factor" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Konversi (1 {form.purchaseUnit} = ? {form.baseUnit})
                </label>
                <Input
                  id="ing-factor"
                  type="number"
                  min="1"
                  step="any"
                  value={form.conversionFactor}
                  onChange={(e) => setForm((p) => ({ ...p, conversionFactor: e.target.value }))}
                  required
                />
              </div>
            </div>

            {!form.id ? (
              <div className="rounded-2xl border border-primary/15 bg-canvas p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-jakarta font-bold text-espresso">
                    Stok Awal Pembelian
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, stockInputMode: "purchase" }))}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-jakarta font-semibold ${
                        form.stockInputMode === "purchase"
                          ? "bg-primary text-white"
                          : "bg-white border border-primary/20 text-espresso"
                      }`}
                    >
                      Input per {form.purchaseUnit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, stockInputMode: "base" }))}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-jakarta font-semibold ${
                        form.stockInputMode === "base"
                          ? "bg-primary text-white"
                          : "bg-white border border-primary/20 text-espresso"
                      }`}
                    >
                      Input per {form.baseUnit}
                    </button>
                  </div>
                </div>

                {form.stockInputMode === "purchase" ? (
                  <div>
                    <label htmlFor="ing-init-purchase" className="block text-xs text-mutedslate mb-1">
                      Jumlah ({form.purchaseUnit})
                    </label>
                    <Input
                      id="ing-init-purchase"
                      type="number"
                      min="0"
                      step="any"
                      value={form.initialQty}
                      onChange={(e) => setForm((p) => ({ ...p, initialQty: e.target.value }))}
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="ing-init-base" className="block text-xs text-mutedslate mb-1">
                      Jumlah ({form.baseUnit})
                    </label>
                    <Input
                      id="ing-init-base"
                      type="number"
                      min="0"
                      step="any"
                      value={form.stockBase}
                      onChange={(e) => setForm((p) => ({ ...p, stockBase: e.target.value }))}
                    />
                  </div>
                )}

                <p className="text-xs font-semibold text-primary-dark bg-primary-soft/70 rounded-xl px-3 py-2 tabular-nums">
                  Stok tersimpan: {formatBaseQuantity(previewNewStockBase, form.baseUnit)} (setara{" "}
                  {formatIngredientEquivalent(previewNewStockBase, {
                    baseUnit: form.baseUnit,
                    purchaseUnit: form.purchaseUnit,
                    conversionFactor: form.conversionFactor
                  })}
                  )
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="ing-edit-stock" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Stok Saat Ini ({form.baseUnit})
                </label>
                <Input
                  id="ing-edit-stock"
                  type="number"
                  min="0"
                  step="any"
                  value={form.stockBase}
                  onChange={(e) => setForm((p) => ({ ...p, stockBase: e.target.value }))}
                  required
                />
                <p className="text-[11px] text-mutedslate mt-1 tabular-nums">
                  Setara{" "}
                  {formatIngredientEquivalent(form.stockBase, {
                    baseUnit: form.baseUnit,
                    purchaseUnit: form.purchaseUnit,
                    conversionFactor: form.conversionFactor
                  })}
                </p>
              </div>
            )}

            <div>
              <label htmlFor="ing-min-stock" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                Batas Peringatan Stok Menipis ({form.baseUnit})
              </label>
              <Input
                id="ing-min-stock"
                type="number"
                min="0"
                step="any"
                value={form.minStockBase}
                onChange={(e) => setForm((p) => ({ ...p, minStockBase: e.target.value }))}
                required
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
              >
                <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                Batal
              </Button>
              <Button type="submit">{form.id ? "Simpan Perubahan" : "Tambah Bahan Baku"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG RESTOK / PEMBELIAN BAHAN BAKU */}
      <Dialog open={Boolean(restockTarget)} onOpenChange={(open) => !open && setRestockTarget(null)}>
        <DialogContent
          title="Restok / Pembelian Bahan Baku"
          description="Catat pembelian baru. Jumlah dalam satuan beli otomatis dikonversi ke satuan dasar."
        >
          {restockTarget && (
            <form onSubmit={handleConfirmRestock} className="space-y-4">
              <div className="rounded-2xl bg-espresso text-white p-4 space-y-1">
                <p className="text-xs text-cream/85">{restockTarget.category || "Bahan Baku"}</p>
                <p className="font-jakarta font-bold text-base">{restockTarget.name}</p>
                <p className="text-xs text-cream/90 tabular-nums">
                  Stok saat ini: {formatBaseQuantity(restockTarget.stockBase, restockTarget.baseUnit)} (
                  {formatIngredientEquivalent(restockTarget.stockBase, restockTarget)})
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-jakarta font-bold text-espresso">Satuan Input Pembelian</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRestockMode("purchase")}
                    className={`px-3 py-1.5 rounded-full text-xs font-jakarta font-semibold ${
                      restockMode === "purchase"
                        ? "bg-primary text-white"
                        : "bg-primary-soft text-primary-dark"
                    }`}
                  >
                    {restockTarget.purchaseUnit} (1 {restockTarget.purchaseUnit} = {fmtNumber(restockTarget.conversionFactor)}{" "}
                    {restockTarget.baseUnit})
                  </button>
                  {restockTarget.purchaseUnit !== restockTarget.baseUnit && (
                    <button
                      type="button"
                      onClick={() => setRestockMode("base")}
                      className={`px-3 py-1.5 rounded-full text-xs font-jakarta font-semibold ${
                        restockMode === "base"
                          ? "bg-primary text-white"
                          : "bg-primary-soft text-primary-dark"
                      }`}
                    >
                      {restockTarget.baseUnit}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="restock-amount" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Jumlah Pembelian ({restockMode === "purchase" ? restockTarget.purchaseUnit : restockTarget.baseUnit})
                </label>
                <Input
                  id="restock-amount"
                  type="number"
                  min="0.01"
                  step="any"
                  value={restockAmount}
                  onChange={(e) => {
                    setRestockAmount(e.target.value);
                    setRestockError("");
                  }}
                  required
                />
              </div>

              <div className="rounded-xl bg-primary-soft/80 border border-primary/20 p-3.5 text-xs space-y-1 tabular-nums">
                <p className="font-jakarta font-bold text-primary-dark">
                  Konversi Otomatis: +{formatBaseQuantity(restockAddedPreview, restockTarget.baseUnit)}
                </p>
                <p className="text-espresso">
                  Total stok baru:{" "}
                  <strong>
                    {formatBaseQuantity(
                      Number(restockTarget.stockBase || 0) + restockAddedPreview,
                      restockTarget.baseUnit
                    )}
                  </strong>{" "}
                  (setara{" "}
                  {formatIngredientEquivalent(
                    Number(restockTarget.stockBase || 0) + restockAddedPreview,
                    restockTarget
                  )}
                  )
                </p>
              </div>

              <div>
                <label htmlFor="restock-note" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Catatan Pembelian / Supplier (Opsional)
                </label>
                <Input
                  id="restock-note"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Contoh: Beli susu UHT 1 karton / nota #104"
                />
              </div>

              {restockError && (
                <div
                  role="alert"
                  className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                >
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{restockError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setRestockTarget(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={savingRestock}>
                  <PackagePlus className="w-4 h-4" aria-hidden="true" />
                  {savingRestock ? "Menyimpan…" : "Simpan Restok"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG KONFIRMASI HAPUS BAHAN BAKU */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent
          title="Hapus Bahan Baku?"
          description="Bahan baku yang dihapus juga akan dilepaskan dari komposisi resep menu terkait."
        >
          {deleteTarget && (
            <div className="space-y-4">
              <div className="rounded-xl border border-danger/25 bg-danger-soft/50 p-3.5 text-xs text-danger-foreground space-y-1">
                <p className="font-jakarta font-bold text-sm">{deleteTarget.name}</p>
                <p>
                  Stok tersisa: {formatBaseQuantity(deleteTarget.stockBase, deleteTarget.baseUnit)}
                  {deleteTarget.usedInMenus.length > 0
                    ? ` · Terhubung ke ${deleteTarget.usedInMenus.length} menu (${deleteTarget.usedInMenus
                        .map((m) => m.name)
                        .join(", ")}).`
                    : "."}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                  Batal
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    deleteIngredient(deleteTarget.id);
                    setDeleteTarget(null);
                  }}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Ya, Hapus
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG PENGATURAN RESEP MENU */}
      <Dialog open={Boolean(recipeMenu)} onOpenChange={(open) => !open && setRecipeMenu(null)}>
        <DialogContent
          title={recipeMenu ? `Resep Menu: ${recipeMenu.name}` : "Atur Resep Menu"}
          description="Pilih satu atau beberapa bahan baku beserta takaran pemakaian per 1 porsi menu."
        >
          {recipeMenu && (
            <form onSubmit={handleSaveRecipe} className="space-y-4">
              {ingredients.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Belum ada bahan baku"
                  description="Tambahkan bahan baku terlebih dahulu pada tab Stok & Pembelian."
                />
              ) : (
                <>
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {recipeDraft.length === 0 ? (
                      <p className="text-xs text-mutedslate rounded-xl border border-dashed border-primary/20 p-3 text-center">
                        Menu ini belum memiliki bahan baku. Klik &ldquo;Tambah Bahan&rdquo; di bawah.
                      </p>
                    ) : (
                      recipeDraft.map((row, idx) => {
                        const selectedIng = ingredients.find((i) => i.id === row.ingredientId);
                        return (
                          <div
                            key={`${idx}-${row.ingredientId}`}
                            className="grid grid-cols-12 gap-2 items-center rounded-xl border border-primary/15 bg-canvas p-2.5"
                          >
                            <div className="col-span-6">
                              <SelectNative
                                aria-label={`Bahan baku ke-${idx + 1}`}
                                value={row.ingredientId}
                                onChange={(e) => updateRecipeRow(idx, "ingredientId", e.target.value)}
                                className="min-h-[40px] text-xs"
                              >
                                {ingredients.map((ing) => (
                                  <option key={ing.id} value={ing.id}>
                                    {ing.name} ({ing.baseUnit})
                                  </option>
                                ))}
                              </SelectNative>
                            </div>
                            <div className="col-span-4 flex items-center gap-1.5">
                              <Input
                                aria-label={`Takaran bahan ke-${idx + 1}`}
                                type="number"
                                min="0.01"
                                step="any"
                                value={row.amount}
                                onChange={(e) => updateRecipeRow(idx, "amount", e.target.value)}
                                className="min-h-[40px] text-xs"
                                required
                              />
                              <span className="text-xs font-semibold text-mutedslate shrink-0">
                                {selectedIng?.baseUnit || "unit"}
                              </span>
                            </div>
                            <div className="col-span-2 flex justify-end">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label="Hapus baris bahan"
                                onClick={() => removeRecipeRow(idx)}
                                className="h-9 min-h-[36px] px-2 text-danger hover:bg-danger-soft/60"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={addRecipeRow}>
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Tambah Bahan
                    </Button>
                    {draftRecipeCapacity !== null && (
                      <span className="text-xs font-semibold text-primary-dark tabular-nums">
                        Estimasi kapasitas stok: ±{fmtNumber(draftRecipeCapacity.maxPortions)} porsi
                      </span>
                    )}
                  </div>
                </>
              )}

              {recipeError && (
                <div
                  role="alert"
                  className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                >
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{recipeError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setRecipeMenu(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={ingredients.length === 0}>
                  Simpan Resep Menu
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
