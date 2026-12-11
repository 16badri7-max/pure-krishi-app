import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminAuthProvider, useAdminAuth } from './lib/auth';
import { AdminLogin } from './components/AdminLogin';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedAdminRoute } from './components/guards/ProtectedAdminRoute';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { FarmersPage } from './pages/FarmersPage';
import { FarmerVerificationPage } from './pages/FarmerVerificationPage';
import { ProductsPage } from './pages/ProductsPage';
import { OrdersPage } from './pages/OrdersPage';
import { WarehousesPage } from './pages/WarehousesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ExpertsPage } from './pages/ExpertsPage';
import { FinancePage } from './pages/FinancePage';
import { AiAnalyticsPage } from './pages/AiAnalyticsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { RolesPage } from './pages/RolesPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';

function AdminRoutes() {
  const { isAuthenticated, isLoading } = useAdminAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F6] dark:bg-[#09120E]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#176B45] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-[#104D35] dark:text-emerald-300">
            Verifying Authorized Admin Session...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AdminLogin />;
  }

  return (
    <AdminLayout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedAdminRoute requiredModule="dashboard">
              <DashboardPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/customers"
          element={
            <ProtectedAdminRoute requiredModule="customers">
              <CustomersPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/farmers"
          element={
            <ProtectedAdminRoute requiredModule="farmers">
              <FarmersPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/farmer-verification"
          element={
            <ProtectedAdminRoute requiredModule="farmer_verification">
              <FarmerVerificationPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/products"
          element={
            <ProtectedAdminRoute requiredModule="products">
              <ProductsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedAdminRoute requiredModule="orders">
              <OrdersPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/warehouses"
          element={
            <ProtectedAdminRoute requiredModule="warehouses">
              <WarehousesPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/inventory"
          element={
            <ProtectedAdminRoute requiredModule="inventory">
              <InventoryPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/experts"
          element={
            <ProtectedAdminRoute requiredModule="experts">
              <ExpertsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/finance"
          element={
            <ProtectedAdminRoute requiredModule="finance">
              <FinancePage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/ai-analytics"
          element={
            <ProtectedAdminRoute requiredModule="ai_analytics">
              <AiAnalyticsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedAdminRoute requiredModule="notifications">
              <NotificationsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/roles"
          element={
            <ProtectedAdminRoute requiredModule="roles">
              <RolesPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <ProtectedAdminRoute requiredModule="audit_logs">
              <AuditLogsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedAdminRoute requiredModule="settings">
              <SettingsPage />
            </ProtectedAdminRoute>
          }
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AdminLayout>
  );
}

export default function App() {
  return (
    <AdminAuthProvider>
      <BrowserRouter>
        <AdminRoutes />
      </BrowserRouter>
    </AdminAuthProvider>
  );
}
