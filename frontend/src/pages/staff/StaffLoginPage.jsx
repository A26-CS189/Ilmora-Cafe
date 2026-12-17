import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, ShieldCheck, Store, TriangleAlert } from "lucide-react";
import { useLoyalty } from "../../services/loyaltyStore";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../../components/ui/primitives";

export function StaffLoginPage() {
  const { session, loginStaff } = useLoyalty();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session?.role === "admin") navigate("/staff/admin/gamifikasi", { replace: true });
    if (session?.role === "kasir") navigate("/staff/kasir", { replace: true });
  }, [session, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const res = await loginStaff(email, password);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.session.role === "admin") {
      navigate("/staff/admin/gamifikasi");
    } else {
      navigate("/staff/kasir");
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError("");
  };

  return (
    <div className="min-h-screen bg-canvas-warm flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center gap-3">
          <img
            src="/logo-ilmora.png"
            alt="Logo Ilmora Cafe"
            width={56}
            height={56}
            className="w-14 h-14 rounded-2xl object-contain bg-white p-1.5 shadow-card border border-primary/15"
          />
          <div>
            <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
              Portal Staff Ilmora Cafe
            </h1>
            <p className="text-sm text-mutedslate mt-1">
              Otentikasi Kasir dan Admin dalam satu pintu (RBAC)
            </p>
          </div>
        </div>

        <Card className="rounded-3xl shadow-elevated border-primary/15">
          <CardHeader className="pb-2">
            <CardTitle>Masuk Terminal Operasional</CardTitle>
            <CardDescription>
              Gunakan kredensial staff terdaftar. Hak akses menu menyesuaikan peran akun.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
              >
                <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="staff-email" className="block text-xs font-jakarta font-semibold text-espresso mb-1.5">
                  Email Staff
                </label>
                <Input
                  id="staff-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@ilmora.id"
                  required
                />
              </div>

              <div>
                <label htmlFor="staff-password" className="block text-xs font-jakarta font-semibold text-espresso mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Input
                    id="staff-password"
                    type={showPass ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-mutedslate hover:text-primary hover:bg-primary-soft"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full">
                <LockKeyhole className="w-4 h-4" aria-hidden="true" />
                Masuk ke Portal Staff
              </Button>
            </form>

            <div className="pt-3 border-t border-primary/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-jakarta font-bold uppercase tracking-wide text-mutedslate">
                  Akun Simulasi Demo MVP
                </span>
                <Badge variant="cream" className="text-[10px]">Mode Lokal</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo("kasir@ilmora.id", "kasir123")}
                  className="min-h-[44px] rounded-xl border border-primary/20 bg-canvas px-3 py-2 text-left hover:bg-primary-soft transition-colors"
                >
                  <div className="flex items-center gap-1.5 font-jakarta font-bold text-xs text-espresso">
                    <Store className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    Kasir (Rina)
                  </div>
                  <p className="text-[11px] text-mutedslate mt-0.5">kasir@ilmora.id · Transaksi &amp; Voucher</p>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("admin@ilmora.id", "admin123")}
                  className="min-h-[44px] rounded-xl border border-primary/20 bg-canvas px-3 py-2 text-left hover:bg-primary-soft transition-colors"
                >
                  <div className="flex items-center gap-1.5 font-jakarta font-bold text-xs text-espresso">
                    <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    Admin (Pak Faisal)
                  </div>
                  <p className="text-[11px] text-mutedslate mt-0.5">admin@ilmora.id · Akses Penuh</p>
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-mutedslate">
          Ingin melihat tampilan prototipe portal member?{" "}
          <Link to="/customer-preview" className="font-jakarta font-bold text-primary hover:underline">
            Buka Pratinjau Customer
          </Link>
        </p>
      </div>
    </div>
  );
}
