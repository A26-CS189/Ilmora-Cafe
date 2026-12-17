import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  CheckCircle2,
  Coins,
  Compass,
  Disc3,
  Gift,
  History,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Swords,
  TriangleAlert,
  Trophy,
  UserCircle2
} from "lucide-react";
import { cn, fmtNumber, tierBadgeVariant } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";
import { Dialog, DialogContent } from "../ui/dialog";
import { Badge, Button } from "../ui/primitives";

const PRIMARY_NAV = [
  { to: "/app/beranda", label: "Beranda", icon: Home },
  { to: "/app/battle-pass", label: "Battle Pass", icon: Swords },
  { to: "/app/roulette", label: "Putar Roda", icon: Disc3 },
  { to: "/app/rewards", label: "Reward", icon: Gift },
  { to: "/app/leaderboard", label: "Leaderboard", icon: Trophy }
];

const SECONDARY_NAV = [
  { to: "/app/rekomendasi", label: "Menu & Rekomendasi", icon: Compass },
  { to: "/app/chat", label: "Chat Asisten AI", icon: MessageCircle },
  { to: "/app/riwayat", label: "Riwayat Transaksi", icon: History },
  { to: "/app/inbox", label: "Inbox Promo", icon: Bell },
  { to: "/app/profil", label: "Profil & Akun", icon: UserCircle2 }
];

export function CustomerLayout() {
  const { currentMember, logoutCustomer, toasts } = useLoyalty();
  const [moreOpen, setMoreOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logoutCustomer();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-primary/10">
        <div className="max-w-[1200px] mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link to="/app/beranda" className="flex items-center gap-2 shrink-0">
            <img
              src="/logo-ilmora.png"
              alt="Ilmora Cafe"
              width={36}
              height={36}
              className="w-9 h-9 rounded-xl object-contain bg-canvas-warm p-1 border border-primary/15"
            />
            <div>
              <span className="font-jakarta font-extrabold text-sm sm:text-base text-espresso block leading-tight">
                Ilmora Loyalty
              </span>
              <span className="text-[10px] text-mutedslate font-medium hidden sm:block">
                Membership &amp; Battle Pass
              </span>
            </div>
          </Link>

          {/* Desktop Primary Nav */}
          <nav
            aria-label="Navigasi Member"
            className="hidden lg:flex items-center gap-0.5 rounded-full bg-canvas-warm/90 border border-primary/12 p-1"
          >
            {[...PRIMARY_NAV, ...SECONDARY_NAV.slice(0, 3)].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "inline-flex items-center justify-center h-8 px-2.5 rounded-full text-xs font-jakarta font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary",
                    isActive
                      ? "bg-primary text-white shadow-sm"
                      : "text-espresso/85 hover:bg-cream/65 hover:text-primary-dark"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Status & Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {currentMember && (
              <div className="flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1.5 border border-cream-dark/20">
                <Coins className="w-3.5 h-3.5 text-espresso" aria-hidden="true" />
                <span className="font-jakarta font-extrabold text-xs text-espresso tabular-nums">
                  {fmtNumber(currentMember.points)} Poin
                </span>
                <Badge variant={tierBadgeVariant(currentMember.tier)} className="hidden xl:inline-flex py-0 px-2 text-[10px]">
                  {currentMember.tier}
                </Badge>
              </div>
            )}

            <NavLink
              to="/app/profil"
              title="Profil Member"
              aria-label="Profil Member"
              className={({ isActive }) =>
                cn(
                  "hidden sm:inline-flex h-9 w-9 rounded-full items-center justify-center border transition-colors",
                  isActive
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-espresso border-primary/20 hover:bg-primary-soft"
                )
              }
            >
              <UserCircle2 className="w-4 h-4" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar Akun"
              aria-label="Keluar Akun"
              className="hidden lg:inline-flex h-9 w-9 rounded-full items-center justify-center border border-danger/25 bg-white text-danger hover:bg-danger-soft/50 transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>

            <Button
              variant="outline"
              size="sm"
              className="lg:hidden rounded-full px-3"
              aria-label="Buka menu lengkap"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content (Reserve bottom space for mobile dock) */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 py-5 pb-24 lg:pb-10">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Dock */}
      <nav
        aria-label="Navigasi Bawah Mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-primary/15 px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-jakarta transition-colors",
                    isActive
                      ? "bg-primary-soft text-primary-dark font-bold"
                      : "text-mutedslate hover:text-espresso font-medium"
                  )
                }
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Mobile/Secondary Menu Drawer */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent
          title="Menu Member Ilmora"
          description={currentMember ? `${currentMember.name} (${currentMember.id})` : "Navigasi lengkap"}
          className="max-w-sm"
        >
          <div className="space-y-2">
            {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-jakarta transition-colors",
                      isActive
                        ? "bg-primary text-white font-bold"
                        : "bg-canvas text-espresso hover:bg-primary-soft font-medium"
                    )
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            <div className="pt-3 border-t border-primary/10 flex flex-col gap-2">
              <Link
                to="/staff/login"
                onClick={() => setMoreOpen(false)}
                className="min-h-[44px] flex items-center justify-center rounded-xl border border-primary/20 text-xs font-jakarta font-semibold text-primary hover:bg-primary-soft"
              >
                Beralih ke Portal Staff / Kasir
              </Link>
              <Button variant="ghost" onClick={handleLogout} className="w-full text-danger hover:bg-danger-soft/50">
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Keluar Akun
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Global Toast */}
      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-4 right-4 z-50 space-y-2 max-w-[calc(100vw-2rem)]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-elevated border",
              t.variant === "error"
                ? "bg-danger text-white border-danger-foreground/20"
                : "bg-espresso text-white border-cream/20"
            )}
          >
            {t.variant === "error" ? (
              <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-secondary" aria-hidden="true" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}