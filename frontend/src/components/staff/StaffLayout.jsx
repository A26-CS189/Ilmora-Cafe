import React, { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CheckCircle2,
  LogOut,
  Megaphone,
  Menu,
  PackageSearch,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trophy,
  TriangleAlert,
  Users
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useLoyalty } from "../../services/loyaltyStore";
import { Dialog, DialogContent } from "../ui/dialog";
import { Badge, Button } from "../ui/primitives";

const NAV_GROUPS = [
  {
    group: "Operasional",
    roles: ["kasir", "admin"],
    items: [
      {
        to: "/staff/kasir",
        label: "Transaksi Kasir",
        icon: Receipt,
        roles: ["kasir", "admin"]
      }
    ]
  },
  {
    group: "Pengelolaan",
    roles: ["admin"],
    items: [
      {
        to: "/staff/admin/members",
        label: "Member & Staff",
        icon: Users,
        roles: ["admin"]
      },
      {
        to: "/staff/admin/gamifikasi",
        label: "Battle Pass, Misi & Reward",
        icon: Trophy,
        roles: ["admin"]
      },
      {
        to: "/staff/admin/promo",
        label: "Informasi & Promo",
        icon: Megaphone,
        roles: ["admin"]
      }
    ]
  },
  {
    group: "Insight & Data",
    roles: ["admin"],
    items: [
      {
        to: "/staff/admin/analitik",
        label: "Analitik Engagement",
        icon: BarChart3,
        roles: ["admin"]
      },
      {
        to: "/staff/admin/forecasting",
        label: "Forecasting Bahan Baku",
        icon: PackageSearch,
        roles: ["admin"]
      }
    ]
  }
];

function SidebarContent({ session, onNavigate, onLogout, onReset }) {
  const role = session?.role || "kasir";

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-5 border-b border-primary/10 flex items-center gap-3">
        <img
          src="/logo-ilmora.png"
          alt="Logo Ilmora Cafe"
          width={40}
          height={40}
          className="w-10 h-10 rounded-xl object-contain bg-canvas-warm p-1 border border-primary/15"
        />
        <div className="min-w-0">
          <p className="font-jakarta font-extrabold text-sm text-espresso truncate">
            Ilmora Staff
          </p>
          <p className="text-[11px] text-mutedslate truncate">
            POS &amp; Loyalty Hub
          </p>
        </div>
      </div>

      <nav aria-label="Navigasi Staff" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.filter((g) => g.roles.includes(role)).map((group) => (
          <div key={group.group}>
            <p className="px-3 mb-2 text-[11px] font-jakarta font-bold uppercase tracking-wider text-mutedslate/80">
              {group.group}
            </p>
            <div className="space-y-1">
              {group.items
                .filter((item) => item.roles.includes(role))
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-jakarta transition-colors",
                          isActive
                            ? "bg-primary text-white font-bold shadow-card"
                            : "text-espresso hover:bg-primary-soft font-medium"
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={cn("w-4 h-4 shrink-0", isActive ? "text-white" : "text-primary")}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-primary/10 space-y-2 bg-canvas/70">
        <div className="rounded-xl bg-white border border-primary/10 p-3 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-espresso text-cream flex items-center justify-center font-jakarta font-bold text-xs shrink-0">
            {session?.code || "01"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-jakarta font-bold text-xs text-espresso truncate">
              {session?.name || "Staff"}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Badge variant={role === "admin" ? "primary" : "cream"} className="px-2 py-0 text-[10px]">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                {role === "admin" ? "Admin" : "Kasir"}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onReset}
            className="rounded-xl px-2 text-xs"
            title="Kembalikan data demo awal"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Muat Ulang Data
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onLogout}
            className="rounded-xl px-2 text-xs text-danger hover:bg-danger-soft/50"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </div>
    </div>
  );
}

export function StaffLayout() {
  const { session, logoutStaff, resetDemoData, toasts } = useLoyalty();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logoutStaff();
    navigate("/staff/login");
  };

  const currentPageLabel = (() => {
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        if (location.pathname.startsWith(item.to)) return item.label;
      }
    }
    return "Portal Staff";
  })();

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-primary/10 z-30">
        <SidebarContent
          session={session}
          onNavigate={() => {}}
          onLogout={handleLogout}
          onReset={resetDemoData}
        />
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-primary/10 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden rounded-xl px-3"
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span>Menu</span>
            </Button>
            <div className="min-w-0">
              <h1 className="font-jakarta font-bold text-base sm:text-lg text-espresso truncate">
                {currentPageLabel}
              </h1>
              <p className="hidden sm:block text-xs text-mutedslate truncate">
                Ilmora Cafe · Cabang Utama (Simulasi MVP)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="success" className="hidden sm:inline-flex">
              <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
              Sesi Aktif
            </Badge>
            <NavLink
              to="/app/beranda"
              className="min-h-[38px] inline-flex items-center rounded-full border border-primary/20 bg-canvas px-3 py-1.5 text-xs font-jakarta font-semibold text-primary hover:bg-primary-soft transition-colors"
            >
              Portal Customer
            </NavLink>
          </div>
        </header>

        {/* Mobile Drawer Dialog */}
        <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
          <DialogContent
            title="Menu Staff Ilmora"
            description="Pilih modul operasional atau pengelolaan."
            className="p-0 max-w-xs w-[85vw] h-[85vh] overflow-hidden flex flex-col"
          >
            <div className="flex-1 overflow-y-auto -mt-2">
              <SidebarContent
                session={session}
                onNavigate={() => setMobileOpen(false)}
                onLogout={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                onReset={() => {
                  resetDemoData();
                  setMobileOpen(false);
                }}
              />
            </div>
          </DialogContent>
        </Dialog>

        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 space-y-2 max-w-[calc(100vw-2rem)]"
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
