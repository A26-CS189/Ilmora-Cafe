import React, { useMemo, useState } from "react";
import { Plus, Search, SlidersHorizontal, TriangleAlert, UserCog } from "lucide-react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, SelectNative, StateBox } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { fmtNumber, TIER_ORDER, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function AdminMembersPage() {
  const { members, staffs, adjustMember, addStaff, toggleStaffActive } = useLoyalty();

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [editingMember, setEditingMember] = useState(null);
  const [deltaPoints, setDeltaPoints] = useState("0");
  const [deltaXp, setDeltaXp] = useState("0");
  const [memberActive, setMemberActive] = useState(true);

  // Add staff form
  const [staffForm, setStaffForm] = useState({ name: "", email: "", pass: "", role: "kasir" });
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
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!editingMember) return;
    adjustMember(editingMember.id, {
      deltaPoints: Number(deltaPoints) || 0,
      deltaXp: Number(deltaXp) || 0,
      active: memberActive
    });
    setEditingMember(null);
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setStaffError("");
    const res = await addStaff(staffForm);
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
                      {filteredMembers.map((m) => (
                        <tr key={m.id} className="hover:bg-canvas/70">
                          <td className="py-3 pr-4 font-jakarta font-bold text-primary-dark whitespace-nowrap">
                            {m.id}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-jakarta font-semibold text-espresso">{m.name}</p>
                            <p className="text-[11px] text-mutedslate">{m.email} · {m.phone}</p>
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
                      ))}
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
                {staffs.map((s) => (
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
                        </div>
                        <p className="text-xs text-mutedslate mt-0.5">
                          {s.email} · {s.servedCount || 0} transaksi dilayani
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleStaffActive(s.id)}
                    >
                      {s.active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  </div>
                ))}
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
                    <Input
                      id="new-staff-pass"
                      type="password"
                      value={staffForm.pass}
                      onChange={(e) => setStaffForm({ ...staffForm, pass: e.target.value })}
                      placeholder="Minimal 6 karakter"
                    />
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

      {/* Dialog Penyesuaian Poin & Status Member */}
      <Dialog open={Boolean(editingMember)} onOpenChange={(open) => !open && setEditingMember(null)}>
        <DialogContent
          title={editingMember ? `Kelola Member ${editingMember.id}` : "Kelola Member"}
          description={editingMember ? `${editingMember.name} · Saldo saat ini ${fmtNumber(editingMember.points)} Poin` : ""}
        >
          {editingMember && (
            <form onSubmit={handleSaveMember} className="space-y-4">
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
    </div>
  );
}
