import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { CustomerLayout } from "./components/customer/CustomerLayout";
import { StaffLayout } from "./components/staff/StaffLayout";
import { CustomerAuthPage } from "./pages/customer/CustomerAuthPage";
import { CustomerChatPage } from "./pages/customer/CustomerChatPage";
import { CustomerBattlePassPage } from "./pages/customer/CustomerBattlePassPage";
import { CustomerHistoryPage } from "./pages/customer/CustomerHistoryPage";
import { CustomerHomePage } from "./pages/customer/CustomerHomePage";
import { CustomerInboxPage } from "./pages/customer/CustomerInboxPage";
import CustomerLandingPage from "./pages/customer/CustomerLandingPage";
import { CustomerLeaderboardPage } from "./pages/customer/CustomerLeaderboardPage";
import { CustomerProfilePage } from "./pages/customer/CustomerProfilePage";
import { CustomerRecommendationsPage } from "./pages/customer/CustomerRecommendationsPage";
import { CustomerRewardsPage } from "./pages/customer/CustomerRewardsPage";
import { CustomerRoulettePage } from "./pages/customer/CustomerRoulettePage";
import { AdminAnalyticsPage } from "./pages/staff/AdminAnalyticsPage";
import { AdminForecastingPage } from "./pages/staff/AdminForecastingPage";
import { AdminGamificationPage } from "./pages/staff/AdminGamificationPage";
import { AdminMembersPage } from "./pages/staff/AdminMembersPage";
import { AdminPromosPage } from "./pages/staff/AdminPromosPage";
import { CashierPosPage } from "./pages/staff/CashierPosPage";
import { StaffClosingPage } from "./pages/staff/StaffClosingPage";
import { StaffIngredientsPage } from "./pages/staff/StaffIngredientsPage";
import { StaffLoginPage } from "./pages/staff/StaffLoginPage";
import { useLoyalty } from "./services/loyaltyStore";

function BootScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas-warm">
      <p className="font-jakarta font-semibold text-espresso text-sm">Memuat data Ilmora Cafe…</p>
    </div>
  );
}

function RequireCustomer({ children }) {
  const { customerSession, booting } = useLoyalty();
  if (booting) return <BootScreen />;
  if (!customerSession?.memberId) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequireStaff({ children }) {
  const { session, booting } = useLoyalty();
  if (booting) return <BootScreen />;
  if (!session || (session.role !== "admin" && session.role !== "kasir")) {
    return <Navigate to="/staff/login" replace />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { session, booting } = useLoyalty();
  if (booting) return <BootScreen />;
  if (!session) return <Navigate to="/staff/login" replace />;
  if (session.role !== "admin") return <Navigate to="/staff/kasir" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<CustomerLandingPage />} />
        <Route path="/login" element={<CustomerAuthPage />} />
        <Route path="/customer-preview" element={<Navigate to="/app/beranda" replace />} />

        {/* Portal Customer */}
        <Route
          path="/app"
          element={
            <RequireCustomer>
              <CustomerLayout />
            </RequireCustomer>
          }
        >
          <Route index element={<Navigate to="/app/beranda" replace />} />
          <Route path="beranda" element={<CustomerHomePage />} />
          <Route path="battle-pass" element={<CustomerBattlePassPage />} />
          <Route path="roulette" element={<CustomerRoulettePage />} />
          <Route path="rewards" element={<CustomerRewardsPage />} />
          <Route path="leaderboard" element={<CustomerLeaderboardPage />} />
          <Route path="rekomendasi" element={<CustomerRecommendationsPage />} />
          <Route path="chat" element={<CustomerChatPage />} />
          <Route path="riwayat" element={<CustomerHistoryPage />} />
          <Route path="inbox" element={<CustomerInboxPage />} />
          <Route path="profil" element={<CustomerProfilePage />} />
        </Route>

        {/* Portal Staff (Kasir & Admin) */}
        <Route path="/staff/login" element={<StaffLoginPage />} />
        <Route
          path="/staff"
          element={
            <RequireStaff>
              <StaffLayout />
            </RequireStaff>
          }
        >
          <Route index element={<Navigate to="/staff/kasir" replace />} />
          <Route path="kasir" element={<CashierPosPage />} />
          <Route path="bahan-baku" element={<StaffIngredientsPage />} />
          <Route path="tutup-operasional" element={<StaffClosingPage />} />
          <Route
            path="admin/members"
            element={
              <RequireAdmin>
                <AdminMembersPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/gamifikasi"
            element={
              <RequireAdmin>
                <AdminGamificationPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/promo"
            element={
              <RequireAdmin>
                <AdminPromosPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/analitik"
            element={
              <RequireAdmin>
                <AdminAnalyticsPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/forecasting"
            element={
              <RequireAdmin>
                <AdminForecastingPage />
              </RequireAdmin>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
