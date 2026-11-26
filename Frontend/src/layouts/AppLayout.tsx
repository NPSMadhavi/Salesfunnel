import React, { useState } from 'react';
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
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';

export const AppLayout: React.FC = () => {
  const { user, logout, switchRoleDemo } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);

  // Track if current route is under Finance
  const isFinanceActive =
    location.search.includes('tab=finance') ||
    location.search.includes('tab=payments') ||
    location.search.includes('tab=commissions') ||
    location.search.includes('tab=audit') ||
    location.search.includes('module=finance');

  const [isFinanceOpen, setIsFinanceOpen] = useState(isFinanceActive);

  // Fetch notifications count
  const { data: notificationsData, refetch: refetchNotifs } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res: any = await api.get('/notifications');
      return res;
    },
    refetchInterval: 15000,
  });

  const unreadCount = notificationsData?.unreadCount || 0;
  const notifications = notificationsData?.data || [];

  const role = user?.role || 'SALES_EMPLOYEE';

  // Navigation Links:
  // - SUPER_ADMIN: Only Super Admin fields in sidebar
  // - Employees: Unified Sales Funnel fields in sidebar
  const getNavLinks = () => {
    if (role === 'SUPER_ADMIN') {
      return [
        { name: 'Dashboard', path: '/admin?tab=dashboard', icon: LayoutDashboard },
        { name: 'Employee Management', path: '/admin?tab=employees', icon: Users },
        { name: 'Customer Management', path: '/admin?tab=customers', icon: Building2 },
        { name: 'Product Management', path: '/admin?tab=products', icon: Package },
        { name: 'Product Assignment', path: '/admin?tab=assignments', icon: CheckCircle2 },
        { name: 'Role & Permissions', path: '/admin?tab=roles', icon: ShieldCheck },
        { name: 'System Config', path: '/admin?tab=system', icon: Activity },
        { name: 'Pricing & Discount', path: '/admin?tab=pricing', icon: Receipt },
        { name: 'Approval Rules', path: '/admin?tab=approvals', icon: CheckCircle2 },
        { name: 'Finance', path: '/admin?tab=finance', icon: Receipt, isParent: true },
        { name: 'Payment Policies', path: '/admin?tab=payments', icon: Receipt, isSubItem: true },
        { name: 'Commission Config', path: '/admin?tab=commissions', icon: Award, isSubItem: true },
        { name: 'Reports & Audit Logs', path: '/admin?tab=audit', icon: FileText, isSubItem: true },
      ];
    }

    return [
      { name: 'Dashboard', path: '/sales-funnel?module=timeline', icon: LayoutDashboard },
      { name: 'Product Selection', path: '/sales-funnel?module=products', icon: Package },
      { name: 'Customers', path: '/sales-funnel?module=customers', icon: Users },
      { name: 'Leads', path: '/sales-funnel?module=leads', icon: Target },
      { name: 'Opportunities', path: '/sales-funnel?module=opportunities', icon: Activity },
      { name: 'Quotations', path: '/sales-funnel?module=quotations', icon: FileText },
      { name: 'Sales Orders', path: '/sales-funnel?module=orders', icon: ShoppingCart },
      { name: 'Sales Ops Approval', path: '/sales-funnel?module=approvals', icon: CheckCircle2 },
      { name: 'Finance', path: '/sales-funnel?module=finance', icon: Receipt, isParent: true },
      { name: 'Payment Policies', path: '/sales-funnel?module=finance&sub=payments', icon: Receipt, isSubItem: true },
      { name: 'Commission Config', path: '/sales-funnel?module=finance&sub=commissions', icon: Award, isSubItem: true },
      { name: 'Reports & Audit Logs', path: '/sales-funnel?module=finance&sub=audit', icon: FileText, isSubItem: true },
      { name: 'Inventory', path: '/sales-funnel?module=inventory', icon: Boxes },
      { name: 'Procurement', path: '/sales-funnel?module=procurement', icon: Building2 },
      { name: 'Logistics & POD', path: '/sales-funnel?module=logistics', icon: Truck },
      { name: 'Commissions', path: '/sales-funnel?module=commissions', icon: Award },
    ];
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
              // Hide sub-items if Finance dropdown is collapsed
              if (link.isSubItem && !isFinanceOpen) {
                return null;
              }

              const Icon = link.icon;
              const currentFullUrl = location.pathname + location.search;
              const isActive =
                currentFullUrl === link.path ||
                (link.path === '/admin?tab=dashboard' && (currentFullUrl === '/admin?tab=dashboard' || currentFullUrl === '/sales-funnel?module=timeline')) ||
                (link.path === '/sales-funnel?module=timeline' &&
                  (location.pathname === '/sales-funnel' && (!location.search || location.search === '?module=timeline'))) ||
                (link.isParent && link.path === '/admin?tab=finance' && (currentFullUrl === '/admin?tab=finance' || currentFullUrl === '/admin?tab=payments' || currentFullUrl === '/admin?tab=commissions' || currentFullUrl === '/admin?tab=audit')) ||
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
                    key={link.path}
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
                        isFinanceOpen ? 'rotate-180 text-white' : isActive ? 'text-white' : 'text-slate-400'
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
            {/* Quick Persona Demo Switcher */}
            <div className="relative">
              <button
                onClick={() => setShowRoleSwitcher(!showRoleSwitcher)}
                className="flex items-center space-x-2 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
              >
                <span>Switch Persona Demo</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showRoleSwitcher && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
                  <p className="px-3 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Test User Personas
                  </p>
                  {[
                    { role: 'SALES_EMPLOYEE', label: 'Sales Employee (Rajesh)' },
                    { role: 'SALES_OPERATIONS', label: 'Sales Ops Manager (Vikram)' },
                    { role: 'FINANCE', label: 'Finance Officer (Pooja)' },
                    { role: 'LOGISTICS', label: 'Logistics Manager (Amit)' },
                    { role: 'SUPER_ADMIN', label: 'Super Administrator' },
                  ].map((item) => (
                    <button
                      key={item.role}
                      onClick={() => {
                        switchRoleDemo(item.role);
                        setShowRoleSwitcher(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-between ${
                        role === item.role ? 'text-emerald-600 font-bold bg-emerald-50/50' : 'text-slate-700'
                      }`}
                    >
                      <span>{item.label}</span>
                      {role === item.role && <span className="text-[10px] bg-emerald-200/60 px-1.5 py-0.5 rounded">Active</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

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
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in">
                  <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Notifications ({unreadCount} new)</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-emerald-600 font-semibold hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-center text-slate-400">No notifications yet</p>
                    ) : (
                      notifications.map((n: any) => (
                        <div key={n.id} className={`p-3 text-xs ${n.isRead ? 'bg-white' : 'bg-emerald-50/30'}`}>
                          <p className="font-semibold text-slate-800">{n.title}</p>
                          <p className="text-slate-600 mt-0.5 text-[11px] leading-relaxed">{n.message}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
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
      </div>
    </div>
  );
};
