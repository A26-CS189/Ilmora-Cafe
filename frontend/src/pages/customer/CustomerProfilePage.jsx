import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Save, TriangleAlert } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../../components/ui/primitives";
import { fmtNumber, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerProfilePage() {
  const { currentMember, updateCustomerProfile, logoutCustomer } = useLoyalty();
  const navigate = useNavigate();

  const [name, setName] = useState(currentMember?.name || "");
  const [phone, setPhone] = useState(currentMember?.phone || "");
  const [error, setError] = useState("");

  if (!currentMember) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    const res = await updateCustomerProfile({ name, phone });
    if (!res.ok) setError(res.error);
  };

  const handleLogout = () => {
    logoutCustomer();
    navigate("/login");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
          Profil &amp; Kartu Member
        </h1>
        <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
          Kelola informasi identitas member Ilmora Cafe Anda.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Kartu Digital Member</CardTitle>
            <CardDescription>Bergabung sejak {currentMember.joinDate}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center text-center gap-3">
            <div className="p-4 rounded-2xl bg-white border border-primary/20 shadow-card">
              <QRCodeSVG value={`ILMORA-MEMBER:${currentMember.id}`} size={160} />
            </div>
            <div>
              <p className="font-jakarta font-extrabold text-lg text-espresso">{currentMember.name}</p>
              <p className="font-jakarta font-bold text-sm text-primary">{currentMember.id}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Badge variant={tierBadgeVariant(currentMember.tier)}>Tier {currentMember.tier}</Badge>
              <Badge variant="cream">{fmtNumber(currentMember.points)} Poin</Badge>
              <Badge variant="outline">{fmtNumber(currentMember.xp)} XP</Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Detail Kontak &amp; Pengaturan Akun</CardTitle>
            <CardDescription>Perbarui nama tampilan atau nomor WhatsApp aktif.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSave} className="space-y-3.5" noValidate>
              {error && (
                <div role="alert" className="rounded-xl bg-danger-soft border border-danger/30 px-3 py-2 text-xs text-danger-foreground flex items-start gap-2">
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="prof-email" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Email Terdaftar
                </label>
                <Input id="prof-email" value={currentMember.email} disabled className="bg-canvas" />
              </div>

              <div>
                <label htmlFor="prof-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Nama Lengkap
                </label>
                <Input
                  id="prof-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                  Nomor HP / WhatsApp
                </label>
                <Input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <Button type="submit">
                <Save className="w-4 h-4" aria-hidden="true" />
                Simpan Perubahan Profil
              </Button>
            </form>

            <div className="pt-4 border-t border-primary/10 flex flex-wrap items-center justify-between gap-3">
              <Link to="/staff/login" className="text-xs font-jakarta font-bold text-primary hover:underline">
                Masuk sebagai Kasir / Admin
              </Link>
              <Button variant="ghost" onClick={handleLogout} className="text-danger hover:bg-danger-soft/50">
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Keluar dari Akun
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
