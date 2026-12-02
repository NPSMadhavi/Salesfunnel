import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { UnifiedSalesFunnelPage } from './pages/funnel/UnifiedSalesFunnelPage';
import { SuperAdminPage } from './pages/admin/SuperAdminPage';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-lg w-full bg-white border border-rose-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-rose-700">Application Error</h2>
            <p className="text-sm text-slate-600 mt-2">{this.state.error?.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-slate-900 text-white rounded-lg text-sm"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white font-medium">
        Loading Hexachem workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const ADMIN_TAB_PERMISSIONS: Record<string, string[]> = {
  dashboard: ['funnel:view', 'admin:full_access'],
  employees: ['employees:manage'],
  customers: ['customers:view_all', 'customers:create', 'customers:edit'],
  products: ['products:manage', 'products:view_all'],
  roles: ['roles:manage', 'admin:full_access'],
  system: ['config:manage'],
  pricing: ['config:manage'],
  approvals: ['config:manage', 'approvals:decide'],
  invoices: ['invoices:generate', 'payments:verify', 'credit:approve', 'admin:full_access'],
  finance: ['invoices:generate', 'payments:verify', 'credit:approve'],
  payments: ['invoices:generate', 'payments:verify'],
  commissions: ['commissions:approve'],
  audit: ['audit:view'],
};

const REMOVED_ADMIN_TABS = new Set(['warehouses', 'inventoryGovernance']);

const AdminModuleRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'employees';

  if (REMOVED_ADMIN_TABS.has(tab)) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center max-w-lg mx-auto mt-10 shadow-sm">
        <h2 className="text-lg font-bold text-rose-700">Module Not Available</h2>
        <p className="text-xs text-slate-600 mt-2">
          This standalone module has been removed to align with the Hexachem Sales Funnel & Order-to-Cash specification.
        </p>
      </div>
    );
  }

  if (user?.role === 'SUPER_ADMIN' || hasPermission('admin:full_access')) {
    return <>{children}</>;
  }

  const required = ADMIN_TAB_PERMISSIONS[tab] || ['admin:full_access'];
  if (!hasPermission(required)) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center max-w-lg mx-auto mt-10 shadow-sm">
        <h2 className="text-lg font-bold text-rose-700">Access Denied</h2>
        <p className="text-xs text-slate-600 mt-2">
          Your role ({user?.role}) does not have permission to access this module. Contact your Super Admin to request access.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

const RoleDefaultRedirect: React.FC = () => {
  const { user } = useAuth();
  if (user?.role === 'SUPER_ADMIN') {
    return <Navigate to="/admin?tab=employees" replace />;
  }
  return <Navigate to="/sales-funnel?module=timeline" replace />;
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* Protected App Routes: ONLY TWO MAJOR SECTIONS */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<RoleDefaultRedirect />} />
          <Route path="sales-funnel" element={<UnifiedSalesFunnelPage />} />
          <Route
            path="admin"
            element={
              <AdminModuleRoute>
                <SuperAdminPage />
              </AdminModuleRoute>
            }
          />
        </Route>

        <Route path="*" element={<RoleDefaultRedirect />} />
      </Routes>
    </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
