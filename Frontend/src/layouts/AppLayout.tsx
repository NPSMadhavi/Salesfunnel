import React, { useState, useEffect } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  Package,
  Users,
  Target,
  FileText,
  ShoppingCart,
  CheckCircle2,
  Receipt,
  Boxes,
  Truck,
  RotateCcw,
  Award,
  Bell,
  ShieldCheck,
  LogOut,
  Building2,
  ChevronDown,
  Activity,
  Warehouse,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';

export const AppLayout: React.FC = () => {
  const { user, token, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [liveToast, setLiveToast] = useState<any | null>(null);

  // Track if current route is under Finance
  const isFinanceActive =
    location.search.includes('tab=invoices') ||
    location.search.includes('tab=finance') ||
    location.search.includes('tab=payments') ||
    location.search.includes('tab=commissions') ||
    location.search.includes('tab=audit') ||
    location.search.includes('module=finance');

  const [isFinanceOpen, setIsFinanceOpen] = useState(isFinanceActive);

  // Fetch notifications count with 5s polling fallback
  const { data: notificationsData, refetch: refetchNotifs } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res: any = await api.get('/notifications');
      return res;
    },
    refetchInterval: 5000,
    enabled: !!token,
  });

  // Real-time SSE notification stream
  useEffect(() => {
    if (!token) return;
    const es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener('notification', (event: MessageEvent) => {
      try {
        const notif = JSON.parse(event.data);
        setLiveToast(notif);
        setTimeout(() => setLiveToast(null), 6000);
        refetchNotifs();
      } catch {
        refetchNotifs();
      }
    });
    return () => {
      es.close();
    };
  }, [token, refetchNotifs]);

  const unreadCount = notificationsData?.unreadCount || 0;
  const notifications = notificationsData?.data || [];

  const handleMarkRead = async (id: string) => {
    await api.put(`/notifications/${id}/read`);
    refetchNotifs();
  };

  const handleOpenNotificationOrder = async (n: any) => {
    if (!n.isRead) {
      await handleMarkRead(n.id);
    }
    setShowNotifications(false);
    setShowAllNotifications(false);
    setLiveToast(null);
    if (n.actionUrl) {
      navigate(n.actionUrl);
      return;
    }
    const refId = n.referenceId ? `&orderId=${n.referenceId}` : '';
    if (role === 'SALES_OPERATIONS' || n.category === 'APPROVAL') {
      navigate(`/sales-funnel?module=approvals${refId}`);
    } else if (role === 'FINANCE' || n.category === 'FINANCE') {
      navigate(`/sales-funnel?module=finance${refId}`);
    } else if (role === 'SUPER_ADMIN') {
      navigate(`/admin?tab=approvals`);
    } else {
      navigate(`/sales-funnel?module=orders${refId}`);
    }
  };

  const getNotificationActionLabel = (n: any) => {
    if (n.category === 'APPROVAL' || role === 'SALES_OPERATIONS') return 'Review Order';
    if (n.category === 'FINANCE' || role === 'FINANCE') return 'Process Finance';
    if (n.title?.toLowerCase().includes('returned')) return 'Review and Correct Order';
    return 'View Sales Order';
  };

  const role = user?.role || 'SALES_EMPLOYEE';

  // Dynamic Sidebar Navigation driven by centralized Module Registry & PostgreSQL RolePermissions
  const getNavLinks = () => {
    const isSuperAdmin = role === 'SUPER_ADMIN' || hasPermission('admin:full_access');

    if (isSuperAdmin) {
      return [
        { name: 'Dashboard', path: '/admin?tab=dashboard', icon: LayoutDashboard },
        { name: 'Employee Management', path: '/admin?tab=employees', icon: Users },
        { name: 'Customer Management', path: '/admin?tab=customers', icon: Building2 },
        { name: 'Product Management', path: '/admin?tab=products', icon: Package },
        { name: 'Warehouse Stock', path: '/admin?tab=warehouse-stock', icon: Warehouse },
        { name: 'Role & Permissions', path: '/admin?tab=roles', icon: ShieldCheck },
        { name: 'System Config', path: '/admin?tab=system', icon: Activity },
        { name: 'Pricing & Discount', path: '/admin?tab=pricing', icon: Receipt },
        { name: 'Approval Rules', path: '/admin?tab=approvals', icon: CheckCircle2 },
        { name: 'Finance', path: '/admin?tab=invoices', icon: Receipt, isParent: true },
        { name: 'Invoices & Billing', path: '/admin?tab=invoices', icon: Receipt, isSubItem: true },
        { name: 'Payment Policies', path: '/admin?tab=payments', icon: Receipt, isSubItem: true },
        { name: 'Commission Config', path: '/admin?tab=commissions', icon: Award, isSubItem: true },
        { name: 'Reports & Audit Logs', path: '/admin?tab=audit', icon: FileText, isSubItem: true },
      ];
    }

    const links: any[] = [];
    if (hasPermission('funnel:view')) {
      links.push({ name: 'Dashboard', path: '/sales-funnel?module=timeline', icon: LayoutDashboard });
    }
    if (hasPermission('employees:manage')) {
      links.push({ name: 'Employee Management', path: '/admin?tab=employees', icon: Users });
    }
    if (hasPermission(['products:manage', 'products:view_all'])) {
      links.push({ name: 'Product Management', path: '/admin?tab=products', icon: Package });
    }
    if (hasPermission('products:view_assigned')) {
      links.push({ name: 'Product Selection', path: '/sales-funnel?module=products', icon: Package });
    }
    if (hasPermission(['customers:create', 'customers:edit', 'customers:view_all'])) {
      links.push({ name: 'Customers', path: '/sales-funnel?module=customers', icon: Users });
    }
    if (hasPermission('leads:manage')) {
      links.push({ name: 'Leads', path: '/sales-funnel?module=leads', icon: Target });
    }
    if (hasPermission('opportunities:manage')) {
      links.push({ name: 'Opportunities', path: '/sales-funnel?module=opportunities', icon: Activity });
    }
    if (hasPermission(['quotations:create', 'quotations:approve'])) {
      links.push({ name: 'Quotations', path: '/sales-funnel?module=quotations', icon: FileText });
    }
    if (hasPermission(['orders:validate', 'approvals:decide'])) {
      links.push({ name: 'Sales Ops Approval', path: '/sales-funnel?module=approvals', icon: CheckCircle2 });
    }
    if (hasPermission(['orders:create', 'orders:submit', 'orders:view_all', 'orders:close', 'orders:override'])) {
      links.push({ name: 'Sales Orders', path: '/sales-funnel?module=orders', icon: ShoppingCart });
    }

    const hasFinanceInvoices = hasPermission(['invoices:generate', 'payments:verify', 'credit:approve']);
    const hasCommissionConfig = hasPermission('commissions:approve');
    const hasReportsAudit = hasPermission('audit:view');
    const financeChildren: any[] = [];
    if (hasFinanceInvoices) {
      financeChildren.push({ name: 'Invoices & Billing', path: '/sales-funnel?module=finance', icon: Receipt, isSubItem: true });
      financeChildren.push({ name: 'Payment Policies', path: '/sales-funnel?module=finance&sub=payments', icon: Receipt, isSubItem: true });
    }
    if (hasCommissionConfig) {
      financeChildren.push({ name: 'Commission Config', path: '/sales-funnel?module=finance&sub=commissions', icon: Award, isSubItem: true });
    }
    if (hasReportsAudit) {
      financeChildren.push({ name: 'Reports & Audit Logs', path: '/sales-funnel?module=finance&sub=audit', icon: FileText, isSubItem: true });
    }
    if (financeChildren.length > 0) {
      links.push({ name: 'Finance', path: financeChildren[0].path, icon: Receipt, isParent: true });
      links.push(...financeChildren);
    }

    if (hasPermission(['commissions:view_own', 'commissions:approve'])) {
      links.push({ name: 'Commissions', path: '/sales-funnel?module=commissions', icon: Award });
    }
    if (hasPermission(['shipments:dispatch', 'delivery:confirm_pod'])) {
      links.push({ name: 'Logistics & POD', path: '/sales-funnel?module=logistics', icon: Truck });
    }
    if (hasPermission('config:manage')) {
      links.push({ name: 'System Config', path: '/admin?tab=system', icon: Activity });
    }

    return links.length > 0
      ? links
      : [{ name: 'Dashboard', path: '/sales-funnel?module=timeline', icon: LayoutDashboard }];
  };

  const navLinks = getNavLinks();

  const handleMarkAllRead = async () => {
    await api.put('/notifications/mark-all-read');
    refetchNotifs();
  };

  return (
    <div className="flex h-screen bg-slate-50 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col justify-between shrink-0">
        <div>
          {/* Brand Header */}
          <div className="p-5 border-b border-slate-800 flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white font-black text-xl shadow-md">
              H
            </div>
            <div>
              <h1 className="text-white font-bold text-base leading-tight tracking-wide">HEXACHEM</h1>
              <p className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider">
                Sales & Order-to-Cash
              </p>
            </div>
          </div>

          {/* User Territory & Role Tag */}
          <div className="px-5 py-3 bg-slate-850/60 border-b border-slate-800 text-xs flex items-center justify-between">
            <span className="text-slate-400">Territory:</span>
            <span className="text-slate-200 font-medium">{user?.territory || 'National'}</span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-230px)] custom-scrollbar">
            {navLinks.map((link: any) => {
              const isGroupOpen = isFinanceOpen;
              // Hide sub-items if parent dropdown is collapsed
              if (link.isSubItem && !isGroupOpen) {
                return null;
              }

              const Icon = link.icon;
              const currentFullUrl = location.pathname + location.search;
              const isActive =
                currentFullUrl === link.path ||
                (link.path === '/admin?tab=dashboard' && (currentFullUrl === '/admin?tab=dashboard' || currentFullUrl === '/sales-funnel?module=timeline')) ||
                (link.path === '/sales-funnel?module=timeline' &&
                  (location.pathname === '/sales-funnel' && (!location.search || location.search === '?module=timeline'))) ||
                (link.isParent && link.path === '/admin?tab=invoices' && (currentFullUrl === '/admin?tab=invoices' || currentFullUrl === '/admin?tab=finance' || currentFullUrl === '/admin?tab=payments' || currentFullUrl === '/admin?tab=commissions' || currentFullUrl === '/admin?tab=audit')) ||
                (link.isParent && link.path === '/sales-funnel?module=finance' && location.pathname === '/sales-funnel' && (!location.search.includes('sub=') && location.search.includes('module=finance')));

              if (link.isSubItem) {
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`flex items-center space-x-2 pl-7 pr-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                      isActive
                        ? 'bg-emerald-600/20 text-emerald-300 font-semibold border-l-2 border-emerald-400'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="text-slate-500 text-[10px] select-none">↳</span>
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-300' : 'text-slate-500'}`} />
                    <span className="truncate">{link.name}</span>
                  </Link>
                );
              }

              if (link.isParent) {
                return (
                  <button
                    key={link.name}
                    type="button"
                    onClick={() => {
                      setIsFinanceOpen((prev) => !prev);
                      navigate(link.path);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-sm font-bold'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-3 truncate">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                      <span className="truncate">{link.name}</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isGroupOpen ? 'rotate-180 text-white' : isActive ? 'text-white' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              }

              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`flex items-center space-x-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-sm font-bold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{link.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Footer Card */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/80">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 truncate">
              <div className="w-8 h-8 rounded-lg bg-emerald-700/40 text-emerald-300 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-500/30">
                {user?.name?.charAt(0) || 'U'}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
                <p className="text-[10px] text-slate-400 truncate">{user?.role?.replace(/_/g, ' ')}</p>
              </div>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-4">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Role: <strong className="text-slate-900">{role.replace(/_/g, ' ')}</strong>
            </span>
          </div>

          <div className="flex items-center space-x-4">
            {/* Notifications Popover */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-96 max-w-[92vw] bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in">
                  <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Notifications ({unreadCount} unread)</span>
                    <div className="flex items-center gap-3">
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="text-[11px] text-emerald-600 font-semibold hover:underline"
                        >
                          Mark all as read
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setShowAllNotifications(true);
                          setShowNotifications(false);
                        }}
                        className="text-[11px] text-slate-600 font-semibold hover:underline"
                      >
                        View all
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-center text-slate-400">No notifications yet</p>
                    ) : (
                      notifications.slice(0, 10).map((n: any) => (
                        <div key={n.id} className={`p-3 text-xs ${n.isRead ? 'bg-white' : 'bg-emerald-50/40'}`}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                              {!n.isRead && <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />}
                              <span>{n.title}</span>
                            </p>
                            <span className="text-[10px] text-slate-400 whitespace-nowrap">
                              {new Date(n.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1 text-[11px] leading-relaxed">{n.message}</p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            {n.referenceType === 'ORDER' && n.referenceId ? (
                              <button
                                onClick={() => handleOpenNotificationOrder(n)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                              >
                                {getNotificationActionLabel(n)}
                              </button>
                            ) : (
                              <span />
                            )}
                            {!n.isRead && (
                              <button
                                onClick={() => handleMarkRead(n.id)}
                                className="text-[11px] text-slate-500 hover:text-slate-800 font-medium"
                              >
                                Mark as Read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-slate-50">
          <Outlet />
        </main>

        {/* Live Real-time Toast Notification */}
        {liveToast && (
          <div className="fixed bottom-5 right-5 z-50 w-96 max-w-[90vw] bg-white rounded-xl shadow-2xl border border-emerald-200 p-4 text-xs animate-in slide-in-from-bottom-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <Bell className="w-4 h-4 shrink-0" />
                <span>{liveToast.title}</span>
              </div>
              <button onClick={() => setLiveToast(null)} className="text-slate-400 hover:text-slate-600">
                ×
              </button>
            </div>
            <p className="text-slate-600 mt-1.5 leading-relaxed">{liveToast.message}</p>
            {liveToast.referenceType === 'ORDER' && liveToast.referenceId && (
              <div className="mt-2.5 flex justify-end">
                <button
                  onClick={() => handleOpenNotificationOrder(liveToast)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  {getNotificationActionLabel(liveToast)}
                </button>
              </div>
            )}
          </div>
        )}

        {/* View All Notifications Modal */}
        {showAllNotifications && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">All Notifications ({notifications.length})</h3>
                <div className="flex items-center gap-3">
                  {unreadCount > 0 && (
                    <button onClick={handleMarkAllRead} className="text-xs text-emerald-600 font-semibold hover:underline">
                      Mark All as Read
                    </button>
                  )}
                  <button onClick={() => setShowAllNotifications(false)} className="text-xs text-slate-500 hover:text-slate-800 font-semibold">
                    Close
                  </button>
                </div>
              </div>
              <div className="overflow-y-auto divide-y divide-slate-100 p-2">
                {notifications.length === 0 ? (
                  <p className="p-8 text-xs text-center text-slate-400">No notifications found.</p>
                ) : (
                  notifications.map((n: any) => (
                    <div key={n.id} className={`p-3 rounded-lg text-xs ${n.isRead ? 'bg-white' : 'bg-emerald-50/40'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-slate-900">{n.title}</p>
                        <span className="text-[10px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-600 mt-1">{n.message}</p>
                      <div className="mt-2 flex items-center gap-3">
                        {n.referenceType === 'ORDER' && n.referenceId && (
                          <button
                            onClick={() => handleOpenNotificationOrder(n)}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                          >
                            View Order
                          </button>
                        )}
                        {!n.isRead && (
                          <button onClick={() => handleMarkRead(n.id)} className="text-slate-500 hover:text-slate-800 font-medium">
                            Mark as Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
