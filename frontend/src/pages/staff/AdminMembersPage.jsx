import React, { useMemo, useState } from "react";
import { Edit3, Eye, EyeOff, Plus, Search, SlidersHorizontal, Trash2, TriangleAlert, UserCog } from "lucide-react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, SelectNative, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtNumber, TIER_ORDER, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function AdminMembersPage() {
  const {
    session,
    members,
    staffs,
    adjustMember,
    addStaff,
    updateStaff,
    deleteStaff,
    toggleStaffActive
  } = useLoyalty();

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [revealedMemberPass, setRevealedMemberPass] = useState({});
  const [editingMember, setEditingMember] = useState(null);
  const [deltaPoints, setDeltaPoints] = useState("0");
  const [deltaXp, setDeltaXp] = useState("0");
  const [memberActive, setMemberActive] = useState(true);
  const [memberPassword, setMemberPassword] = useState("");
  const [showMemberPassInput, setShowMemberPassInput] = useState(false);
  const [memberEditError, setMemberEditError] = useState("");

  // Staff list password visibility & edit modal
  const [revealedStaffPass, setRevealedStaffPass] = useState({});
  const [editingStaff, setEditingStaff] = useState(null);
  const [editStaffForm, setEditStaffForm] = useState({ name: "", pass: "", role: "kasir" });
  const [showEditStaffPass, setShowEditStaffPass] = useState(false);
  const [editStaffError, setEditStaffError] = useState("");

  // Add staff form
  const [staffForm, setStaffForm] = useState({ name: "", email: "", pass: "", role: "kasir" });
  const [showNewStaffPass, setShowNewStaffPass] = useState(false);
  const [staffError, setStaffError] = useState("");

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchTier = tierFilter === "ALL" || m.tier === tierFilter;
      const matchSearch =
        !q ||
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q);
      return matchTier && matchSearch;
    });
  }, [members, search, tierFilter]);

  const openEditMember = (m) => {
    setEditingMember(m);
    setDeltaPoints("0");
    setDeltaXp("0");
    setMemberActive(m.active !== false);
    setMemberPassword(m.pass || "member123");
    setShowMemberPassInput(false);
    setMemberEditError("");
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!editingMember) return;
    setMemberEditError("");
    const res = adjustMember(editingMember.id, {
      deltaPoints: Number(deltaPoints) || 0,
      deltaXp: Number(deltaXp) || 0,
      active: memberActive,
      newPassword: memberPassword
    });
    if (res && !res.ok) {
      setMemberEditError(res.error);
      return;
    }
    setEditingMember(null);
  };

  const openEditStaff = (s) => {
    setEditingStaff(s);
    setEditStaffForm({
      name: s.name || "",
      pass: s.pass || "",
      role: s.role || "kasir"
    });
    setShowEditStaffPass(false);
    setEditStaffError("");
  };

  const handleSaveStaffEdit = (e) => {
    e.preventDefault();
    if (!editingStaff) return;
    setEditStaffError("");
    const res = updateStaff(editingStaff.id, editStaffForm);
    if (!res.ok) {
      setEditStaffError(res.error);
      return;
    }
    setEditingStaff(null);
  };

  const handleAddStaff = (e) => {
    e.preventDefault();
    setStaffError("");
    const res = addStaff(staffForm);
    if (!res.ok) {
      setStaffError(res.error);
      return;
    }
    setStaffForm({ name: "", email: "", pass: "", role: "kasir" });
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Data Member ({members.length})</TabsTrigger>
          <TabsTrigger value="staffs">Akun Staff &amp; Kasir ({staffs.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: DATA MEMBER */}
        <TabsContent value="members" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <CardTitle>Daftar Member Loyalitas</CardTitle>
                  <CardDescription>
                    Pantau saldo poin, XP, tier loyalitas, serta penyesuaian manual oleh Admin.
                  </CardDescription>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-mutedslate absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <Input
                      aria-label="Cari member"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari ID, nama, atau email..."
                      className="pl-10 sm:w-64"
                    />
                  </div>
                  <SelectNative
                    aria-label="Filter tier member"
                    value={tierFilter}
                    onChange={(e) => setTierFilter(e.target.value)}
                    className="sm:w-40"
                  >
                    <option value="ALL">Semua Tier</option>
                    {TIER_ORDER.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </SelectNative>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredMembers.length === 0 ? (
                <StateBox
                  state="empty"
                  title="Tidak ada member yang cocok"
                  description="Ubah kata kunci pencarian atau pilih filter Semua Tier."
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setTierFilter("ALL");
                      }}
                    >
                      Reset Filter
                    </Button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-primary/15 text-[11px] font-jakarta font-bold uppercase text-mutedslate">
                        <th className="py-2.5 pr-4">Member ID</th>
                        <th className="py-2.5 pr-4">Nama &amp; Kontak</th>
                        <th className="py-2.5 pr-4">Tier</th>
                        <th className="py-2.5 pr-4 text-right">Saldo Poin</th>
                        <th className="py-2.5 pr-4 text-right">Total XP</th>
                        <th className="py-2.5 pr-4 text-right">Kunjungan</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-primary/10">
                      {filteredMembers.map((m) => {
                        const isRevealed = Boolean(revealedMemberPass[m.id]);
                        const currentPass = m.pass || "member123";
                        return (
                          <tr key={m.id} className="hover:bg-canvas/70">
                            <td className="py-3 pr-4 font-jakarta font-bold text-primary-dark whitespace-nowrap">
                              {m.id}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-jakarta font-semibold text-espresso">{m.name}</p>
                              <p className="text-[11px] text-mutedslate">{m.email} · {m.phone}</p>
                              <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-mutedslate">
                                <span>Pass:</span>
                                <span className="font-mono text-espresso">
                                  {isRevealed ? currentPass : "•".repeat(Math.min(10, currentPass.length))}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedMemberPass((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                                  }
                                  aria-label={isRevealed ? `Sembunyikan password ${m.name}` : `Lihat password ${m.name}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-mutedslate hover:bg-primary-soft hover:text-primary"
                                >
                                  {isRevealed ? (
                                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              <Badge variant={tierBadgeVariant(m.tier)}>{m.tier}</Badge>
                            </td>
                            <td className="py-3 pr-4 text-right font-jakarta font-bold tabular-nums">
                              {fmtNumber(m.points)}
                            </td>
                            <td className="py-3 pr-4 text-right tabular-nums text-mutedslate">
                              {fmtNumber(m.xp)} XP
                            </td>
                            <td className="py-3 pr-4 text-right tabular-nums">{m.visits}x</td>
                            <td className="py-3 pr-4">
                              <Badge variant={m.active !== false ? "success" : "danger"}>
                                {m.active !== false ? "Aktif" : "Nonaktif"}
                              </Badge>
                            </td>
                            <td className="py-3 text-right">
                              <Button variant="outline" size="sm" onClick={() => openEditMember(m)}>
                                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                Kelola
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: AKUN STAFF & KASIR */}
        <TabsContent value="staffs">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Daftar Akun Kasir &amp; Admin</CardTitle>
                <CardDescription>
                  Akun kasir hanya memiliki akses ke Transaksi &amp; Redeem Voucher. Akun admin memiliki akses penuh.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {staffs.map((s) => {
                  const isPassVisible = Boolean(revealedStaffPass[s.id]);
                  const isSelfSession = s.id === session?.id;
                  return (
                    <div
                      key={s.id}
                      className="rounded-xl border border-primary/15 bg-canvas p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-espresso text-cream flex items-center justify-center font-jakarta font-bold text-xs shrink-0">
                          {s.code}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-jakarta font-bold text-sm text-espresso">{s.name}</p>
                            <Badge variant={s.role === "admin" ? "primary" : "cream"}>
                              {s.role.toUpperCase()}
                            </Badge>
                            <Badge variant={s.active ? "success" : "danger"}>
                              {s.active ? "Aktif" : "Nonaktif"}
                            </Badge>
                            {isSelfSession && (
                              <Badge variant="outline" className="text-[10px]">
                                Sedang Login
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-mutedslate mt-0.5">
                            {s.email} · {s.servedCount || 0} transaksi dilayani
                          </p>
                          <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-mutedslate">
                            <span>Password:</span>
                            <span className="font-mono text-espresso">
                              {isPassVisible ? s.pass : "•".repeat(Math.min(10, (s.pass || "").length || 6))}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedStaffPass((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                              }
                              aria-label={isPassVisible ? `Sembunyikan password ${s.name}` : `Lihat password ${s.name}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-mutedslate hover:bg-primary-soft hover:text-primary"
                            >
                              {isPassVisible ? (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditStaff(s)}
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleStaffActive(s.id)}
                        >
                          {s.active ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        {!isSelfSession && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Hapus akun ${s.name}`}
                            onClick={() => deleteStaff(s.id)}
                            className="text-danger hover:bg-danger-soft/60 px-2.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Tambah Akun Staff Baru</CardTitle>
                <CardDescription>Buat kredensial kasir atau admin baru untuk portal staff.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddStaff} className="space-y-3" noValidate>
                  {staffError && (
                    <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground flex items-start gap-2">
                      <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{staffError}</span>
                    </div>
                  )}
                  <div>
                    <label htmlFor="new-staff-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Nama Lengkap
                    </label>
                    <Input
                      id="new-staff-name"
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      placeholder="Contoh: Bima Pratama"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-staff-email" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Email Staff
                    </label>
                    <Input
                      id="new-staff-email"
                      type="email"
                      value={staffForm.email}
                      onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                      placeholder="bima@ilmora.id"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-staff-pass" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Kata Sandi Awal (Min. 6 Karakter)
                    </label>
                    <div className="relative">
                      <Input
                        id="new-staff-pass"
                        type={showNewStaffPass ? "text" : "password"}
                        value={staffForm.pass}
                        onChange={(e) => setStaffForm({ ...staffForm, pass: e.target.value })}
                        placeholder="Minimal 6 karakter"
                        className="pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewStaffPass((v) => !v)}
                        aria-label={showNewStaffPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-mutedslate hover:text-primary hover:bg-primary-soft"
                      >
                        {showNewStaffPass ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="new-staff-role" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Peran (Role RBAC)
                    </label>
                    <SelectNative
                      id="new-staff-role"
                      value={staffForm.role}
                      onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                    >
                      <option value="kasir">Kasir (Hanya Transaksi &amp; Voucher)</option>
                      <option value="admin">Admin (Akses Penuh)</option>
                    </SelectNative>
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Tambah Akun Staff
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Penyesuaian Poin, Status & Password Member */}
      <Dialog open={Boolean(editingMember)} onOpenChange={(open) => !open && setEditingMember(null)}>
        <DialogContent
          title={editingMember ? `Kelola Member ${editingMember.id}` : "Kelola Member"}
          description={editingMember ? `${editingMember.name} · Saldo saat ini ${fmtNumber(editingMember.points)} Poin` : ""}
        >
          {editingMember && (
            <form onSubmit={handleSaveMember} className="space-y-4">
              {memberEditError && (
                <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground flex items-start gap-2">
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{memberEditError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adj-points" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                    Penyesuaian Poin (+/-)
                  </label>
                  <Input
                    id="adj-points"
                    type="number"
                    value={deltaPoints}
                    onChange={(e) => setDeltaPoints(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="adj-xp" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                    Penyesuaian XP (+/-)
                  </label>
                  <Input
                    id="adj-xp"
                    type="number"
                    value={deltaXp}
                    onChange={(e) => setDeltaXp(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="adj-member-pass" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Password Akun Member (Min. 6 Karakter)
                </label>
                <div className="relative">
                  <Input
                    id="adj-member-pass"
                    type={showMemberPassInput ? "text" : "password"}
                    value={memberPassword}
                    onChange={(e) => {
                      setMemberPassword(e.target.value);
                      setMemberEditError("");
                    }}
                    placeholder="Minimal 6 karakter"
                    className="pr-11 font-mono"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowMemberPassInput((v) => !v)}
                    aria-label={showMemberPassInput ? "Sembunyikan password member" : "Tampilkan password member"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-mutedslate hover:text-primary hover:bg-primary-soft"
                  >
                    {showMemberPassInput ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-mutedslate mt-1">
                  Klik ikon mata untuk melihat password saat ini, atau ketik password baru untuk mengatur ulang.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-primary/15 bg-canvas p-3">
                <div>
                  <p className="text-xs font-jakarta font-bold text-espresso">Status Keanggotaan</p>
                  <p className="text-[11px] text-mutedslate">Member nonaktif tidak bisa klaim voucher atau spin.</p>
                </div>
                <SelectNative
                  aria-label="Status keanggotaan"
                  value={memberActive ? "active" : "inactive"}
                  onChange={(e) => setMemberActive(e.target.value === "active")}
                  className="w-32"
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </SelectNative>
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setEditingMember(null)}>Batal</Button>
                <Button type="submit">
                  <UserCog className="w-4 h-4" aria-hidden="true" />
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Edit Nama & Password Staff / Kasir */}
      <Dialog open={Boolean(editingStaff)} onOpenChange={(open) => !open && setEditingStaff(null)}>
        <DialogContent
          title={editingStaff ? `Edit Akun ${editingStaff.role === "admin" ? "Admin" : "Kasir"}` : "Edit Akun Staff"}
          description={editingStaff ? `${editingStaff.email} · Kode Staff #${editingStaff.code}` : ""}
        >
          {editingStaff && (
            <form onSubmit={handleSaveStaffEdit} className="space-y-4">
              {editStaffError && (
                <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground flex items-start gap-2">
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{editStaffError}</span>
                </div>
              )}

              <div>
                <label htmlFor="edit-staff-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Nama Lengkap
                </label>
                <Input
                  id="edit-staff-name"
                  value={editStaffForm.name}
                  onChange={(e) => setEditStaffForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nama lengkap staff / kasir"
                  required
                />
              </div>

              <div>
                <label htmlFor="edit-staff-pass" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Password Akun (Min. 6 Karakter)
                </label>
                <div className="relative">
                  <Input
                    id="edit-staff-pass"
                    type={showEditStaffPass ? "text" : "password"}
                    value={editStaffForm.pass}
                    onChange={(e) => {
                      setEditStaffForm((p) => ({ ...p, pass: e.target.value }));
                      setEditStaffError("");
                    }}
                    placeholder="Minimal 6 karakter"
                    className="pr-11 font-mono"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditStaffPass((v) => !v)}
                    aria-label={showEditStaffPass ? "Sembunyikan password staff" : "Tampilkan password staff"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-mutedslate hover:text-primary hover:bg-primary-soft"
                  >
                    {showEditStaffPass ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="edit-staff-role" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Peran (Role RBAC)
                </label>
                <SelectNative
                  id="edit-staff-role"
                  value={editStaffForm.role}
                  disabled={editingStaff.id === session?.id}
                  onChange={(e) => setEditStaffForm((p) => ({ ...p, role: e.target.value }))}
                >
                  <option value="kasir">Kasir (Transaksi, Voucher &amp; Bahan Baku)</option>
                  <option value="admin">Admin (Akses Penuh)</option>
                </SelectNative>
                {editingStaff.id === session?.id && (
                  <p className="text-[11px] text-mutedslate mt-1">
                    Peran akun yang sedang dipakai login tidak dapat diubah.
                  </p>
                )}
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setEditingStaff(null)}>Batal</Button>
                <Button type="submit">
                  <UserCog className="w-4 h-4" aria-hidden="true" />
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
