import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles, Store, TriangleAlert, UserCheck, UserPlus } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "../../components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useLoyalty } from "../../services/loyaltyStore";

export function CustomerAuthPage() {
  const { customerSession, staffs, loginCustomer, loginStaff, registerCustomer } = useLoyalty();
  const navigate = useNavigate();

  const [tab, setTab] = useState("login");
  const [loginForm, setLoginForm] = useState({ email: "", pass: "" });
  const [regForm, setRegForm] = useState({ name: "", email: "", phone: "", pass: "", pass2: "" });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");

  // Akun demo seed: members/staffs publik tidak memuat email (leaderboard
  // menyamarkan nama dan mengosongkan email, staffs kosong sebelum login),
  // jadi kartu demo memakai kredensial seed yang tetap agar selalu tampil
  // dan klik benar-benar mengisi form.
  const demoMember = { id: "ILM-001", name: "Andara Prameswari", email: "andara@student.ac.id", pass: "member123" };
  const demoKasir = { name: "Rina Kartika", email: "kasir@ilmora.id", pass: "kasir123", role: "kasir" };
  const demoAdmin = { name: "Pak Faisal", email: "admin@ilmora.id", pass: "admin123", role: "admin" };

  const matchedStaff = useMemo(() => {
    const clean = loginForm.email.trim().toLowerCase();
    if (!clean) return null;
    return (
      staffs.find((s) => s.email.toLowerCase() === clean) ||
      [demoKasir, demoAdmin].find((s) => s.email === clean) ||
      null
    );
  }, [loginForm.email, staffs]);

  useEffect(() => {
    if (customerSession?.memberId) {
      navigate("/app/beranda", { replace: true });
    }
  }, [customerSession, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    if (matchedStaff) {
      const staffRes = await loginStaff(loginForm.email, loginForm.pass);
      if (!staffRes.ok) {
        setError(staffRes.error);
        return;
      }
      navigate(staffRes.session.role === "admin" ? "/staff/admin/gamifikasi" : "/staff/kasir");
      return;
    }
    const res = await loginCustomer(loginForm.email, loginForm.pass);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate("/app/beranda");
  };

  const fillDemoAccount = (demoEmail, demoPass) => {
    setLoginForm({ email: demoEmail, pass: demoPass });
    setError("");
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (regForm.pass !== regForm.pass2) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    const res = await registerCustomer({
      name: regForm.name,
      email: regForm.email,
      phone: regForm.phone,
      password: regForm.pass
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate("/app/beranda");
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
              Selamat Datang di Ilmora Loyalty
            </h1>
            <p className="text-sm text-mutedslate mt-1 max-w-sm mx-auto">
              Kumpulkan Poin dari setiap transaksi, naikkan level Season Battle Pass, dan tukar voucher hadiah.
            </p>
          </div>
        </div>

        <Card className="rounded-3xl shadow-elevated border-primary/15">
          <CardHeader className="pb-2">
            <CardTitle>Akun Member Ilmora Cafe</CardTitle>
            <CardDescription>Masuk atau daftar akun baru dengan email dan kata sandi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs
              value={tab}
              onValueChange={(v) => {
                setTab(v);
                setError("");
              }}
            >
              <TabsList className="w-full grid grid-cols-2">
                <TabsTrigger value="login">Masuk</TabsTrigger>
                <TabsTrigger value="register">Daftar Baru</TabsTrigger>
              </TabsList>

              {error && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2 font-medium"
                >
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-3.5" noValidate>
                  <div>
                    <label htmlFor="cust-login-email" className="block text-xs font-jakarta font-semibold text-espresso mb-1.5">
                      Email
                    </label>
                    <Input
                      id="cust-login-email"
                      type="email"
                      autoComplete="username"
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                      placeholder="nama@email.com"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="cust-login-pass" className="block text-xs font-jakarta font-semibold text-espresso mb-1.5">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Input
                        id="cust-login-pass"
                        type={showPass ? "text" : "password"}
                        autoComplete="current-password"
                        value={loginForm.pass}
                        onChange={(e) => setLoginForm({ ...loginForm, pass: e.target.value })}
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
                        {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" size="lg" className="w-full">
                    <LockKeyhole className="w-4 h-4" aria-hidden="true" />
                    {matchedStaff
                      ? matchedStaff.role === "admin"
                        ? "Masuk ke Portal Admin"
                        : "Masuk ke Portal Kasir"
                      : "Masuk ke Akun Member"}
                  </Button>
                </form>

                <div className="mt-4 pt-3 border-t border-primary/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-jakarta font-bold uppercase tracking-wide text-mutedslate">
                      Akun Simulasi Demo MVP
                    </span>
                    <Badge variant="cream" className="text-[10px]">3 Peran</Badge>
                  </div>
                  <div className="space-y-2">
                    {demoMember && (
                      <button
                        type="button"
                        onClick={() => fillDemoAccount(demoMember.email, demoMember.pass || "member123")}
                        className="w-full min-h-[44px] rounded-xl border border-primary/20 bg-canvas px-3 py-2 text-left hover:bg-primary-soft transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-jakarta font-bold text-xs text-espresso">
                            <UserCheck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {demoMember.name} ({demoMember.id})
                            </span>
                          </div>
                          <p className="text-[11px] text-mutedslate truncate mt-0.5">
                            {demoMember.email} · Klik untuk isi otomatis
                          </p>
                        </div>
                        <Badge variant="cream" className="text-[10px] shrink-0">Member</Badge>
                      </button>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {demoKasir && (
                        <button
                          type="button"
                          onClick={() => fillDemoAccount(demoKasir.email, demoKasir.pass || "kasir123")}
                          className="min-h-[44px] rounded-xl border border-primary/20 bg-canvas px-3 py-2 text-left hover:bg-primary-soft transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 font-jakarta font-bold text-xs text-espresso truncate">
                              <Store className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                              <span className="truncate">{demoKasir.name}</span>
                            </span>
                            <Badge variant="secondary" className="text-[10px] shrink-0">Kasir</Badge>
                          </div>
                          <p className="text-[11px] text-mutedslate truncate mt-0.5">
                            {demoKasir.email}
                          </p>
                        </button>
                      )}

                      {demoAdmin && (
                        <button
                          type="button"
                          onClick={() => fillDemoAccount(demoAdmin.email, demoAdmin.pass || "admin123")}
                          className="min-h-[44px] rounded-xl border border-primary/20 bg-canvas px-3 py-2 text-left hover:bg-primary-soft transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 font-jakarta font-bold text-xs text-espresso truncate">
                              <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                              <span className="truncate">{demoAdmin.name}</span>
                            </span>
                            <Badge variant="primary" className="text-[10px] shrink-0">Admin</Badge>
                          </div>
                          <p className="text-[11px] text-mutedslate truncate mt-0.5">
                            {demoAdmin.email}
                          </p>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-3" noValidate>
                  <div>
                    <label htmlFor="cust-reg-name" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                      Nama Lengkap
                    </label>
                    <Input
                      id="cust-reg-name"
                      value={regForm.name}
                      onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                      placeholder="Nama panggilan atau lengkap"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cust-reg-email" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Email
                      </label>
                      <Input
                        id="cust-reg-email"
                        type="email"
                        value={regForm.email}
                        onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                        placeholder="nama@email.com"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="cust-reg-phone" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        No. WhatsApp / HP
                      </label>
                      <Input
                        id="cust-reg-phone"
                        value={regForm.phone}
                        onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                        placeholder="0812..."
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cust-reg-pass" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Kata Sandi (Min. 6)
                      </label>
                      <Input
                        id="cust-reg-pass"
                        type="password"
                        value={regForm.pass}
                        onChange={(e) => setRegForm({ ...regForm, pass: e.target.value })}
                        placeholder="Minimal 6 karakter"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="cust-reg-pass2" className="block text-xs font-jakarta font-semibold text-espresso mb-1">
                        Ulangi Sandi
                      </label>
                      <Input
                        id="cust-reg-pass2"
                        type="password"
                        value={regForm.pass2}
                        onChange={(e) => setRegForm({ ...regForm, pass2: e.target.value })}
                        placeholder="Ketik ulang sandi"
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" size="lg" className="w-full">
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    Daftar Member (+100 Poin Awal)
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="rounded-2xl bg-primary-soft/80 border border-primary/15 px-4 py-3 flex items-center gap-3 text-xs text-espresso">
          <Sparkles className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span>Member baru langsung memperoleh ID QR unik dan bonus +100 Poin awal.</span>
        </div>

        <p className="text-center text-xs text-mutedslate">
          Anda kasir atau admin kafe?{" "}
          <Link to="/staff/login" className="font-jakarta font-bold text-primary hover:underline">
            Masuk ke Portal Staff
          </Link>
        </p>
      </div>
    </div>
  );
}
