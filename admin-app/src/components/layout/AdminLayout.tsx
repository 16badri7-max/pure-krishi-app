import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Tractor,
  UserCheck,
  PackageCheck,
  ShoppingCart,
  Warehouse,
  Boxes,
  GraduationCap,
  BadgeIndianRupee,
  BrainCircuit,
  Bell,
  Shield,
  FileSearch,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  Leaf,
  ChevronRight,
  Search,
} from 'lucide-react';
import { useAdminAuth } from '../../lib/auth';
import {
  getRolePermissions,
  MODULE_METADATA,
  ROLE_BADGE_STYLES,
  ROLE_DISPLAY_NAMES,
} from '../../lib/rbac';
import { adminApi } from '../../lib/adminApi';
import { supabase } from '../../lib/supabase';
import type { AdminModuleKey, AdminNotification } from '../../types/admin';

const MODULE_ICONS: Record<AdminModuleKey, React.FC<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  customers: Users,
  farmers: Tractor,
  farmer_verification: UserCheck,
  products: PackageCheck,
  orders: ShoppingCart,
  warehouses: Warehouse,
  inventory: Boxes,
  experts: GraduationCap,
  finance: BadgeIndianRupee,
  ai_analytics: BrainCircuit,
  notifications: Bell,
  roles: Shield,
  audit_logs: FileSearch,
  settings: Settings,
};

const SECTIONS: Array<
  'Overview' | 'Customer' | 'Farmer' | 'Warehouse & Cold Storage' | 'Financial' | 'Governance'
> = [
  'Overview',
  'Customer',
  'Farmer',
  'Warehouse & Cold Storage',
  'Financial',
  'Governance',
];

const HUB_QUICK_TABS: Partial<Record<AdminModuleKey, Array<{ label: string; tab: string }>>> = {
  customers: [
    { label: 'Profiles', tab: 'directory' },
    { label: 'Orders', tab: 'orders' },
    { label: 'Payments', tab: 'payments' },
    { label: 'Storefront', tab: 'catalogue' },
    { label: 'Complaints', tab: 'feedback' },
  ],
  farmers: [
    { label: 'Farmers & Farms', tab: 'directory' },
    { label: 'KYC & Verify', tab: 'verification' },
    { label: 'Crops & Harvest', tab: 'crops' },
    { label: 'Submissions', tab: 'submissions' },
    { label: 'Orders & Payouts', tab: 'orders_payouts' },
  ],
  warehouses: [
    { label: 'All Hubs', tab: 'all_hubs' },
    { label: 'Cold Storage', tab: 'cold_storage' },
    { label: 'Ambient Hubs', tab: 'ambient' },
    { label: 'Batches', tab: 'inventory' },
    { label: 'Movements', tab: 'movements' },
  ],
  finance: [
    { label: 'Overview', tab: 'overview' },
    { label: 'Customer Ledger', tab: 'customer_payments' },
    { label: 'Farmer Payouts', tab: 'farmer_payouts' },
    { label: 'B2B Inflow', tab: 'b2b' },
    { label: 'Expenses', tab: 'expenses' },
  ],
};

export const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, theme, toggleTheme, signOut } = useAdminAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [quickJump, setQuickJump] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const allowedModules = useMemo(() => getRolePermissions(user?.role), [user?.role]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;

    const loadNotifications = () => {
      adminApi
        .fetchNotifications()
        .then(items => {
          if (active) setNotifications(items);
        })
        .catch(() => undefined);
    };

    loadNotifications();

    const channel = supabase
      .channel('admin-realtime-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        () => loadNotifications(),
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [user]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const filteredModules = useMemo(() => {
    const q = quickJump.trim().toLowerCase();
    return allowedModules.filter(mod =>
      q ? MODULE_METADATA[mod].label.toLowerCase().includes(q) : true,
    );
  }, [allowedModules, quickJump]);

  const handleMarkRead = async (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    await adminApi.markNotificationRead(id).catch(() => undefined);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8F6] dark:bg-[#09120E] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Enterprise Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-[#0E1A15] border-r border-slate-200/80 dark:border-emerald-950 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-slate-100 dark:border-emerald-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#176B45] to-[#0B3725] text-white flex items-center justify-center shadow-sm">
              <Leaf className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-extrabold text-sm tracking-tight text-slate-900 dark:text-white leading-none">
                PURE KRISHI
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#176B45] dark:text-emerald-400 mt-1">
                Admin Central
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-emerald-950"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sidebar Search */}
        <div className="p-3 border-b border-slate-100 dark:border-emerald-950/80">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickJump}
              onChange={e => setQuickJump(e.target.value)}
              placeholder="Filter modules..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200/80 dark:border-emerald-900/60 focus:outline-none focus:ring-2 focus:ring-[#176B45]"
            />
          </div>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {SECTIONS.map(section => {
            const sectionItems = filteredModules.filter(
              mod => MODULE_METADATA[mod].section === section,
            );
            if (sectionItems.length === 0) return null;

            return (
              <div key={section} className="space-y-1">
                <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {section}
                </div>
                {sectionItems.map(mod => {
                  const Icon = MODULE_ICONS[mod];
                  const meta = MODULE_METADATA[mod];
                  const subTabs = HUB_QUICK_TABS[mod];
                  const isCurrentHub = location.pathname === meta.path;
                  return (
                    <div key={mod} className="space-y-1">
                      <NavLink
                        to={meta.path}
                        className={({ isActive }) =>
                          `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                            isActive
                              ? 'bg-[#176B45] text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/50 hover:text-[#104D35] dark:hover:text-emerald-300'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex items-center gap-2.5 truncate">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isActive ? 'text-emerald-200' : 'text-[#176B45] dark:text-emerald-400'
                                }`}
                              />
                              <span className="truncate">{meta.label}</span>
                            </span>
                            {mod === 'notifications' && unreadCount > 0 && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                  isActive
                                    ? 'bg-white text-[#104D35]'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                }`}
                              >
                                {unreadCount}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                      {subTabs && (
                        <div className="pl-7 pr-1 flex flex-wrap gap-1">
                          {subTabs.map(st => {
                            const target = `${meta.path}?tab=${st.tab}`;
                            const activeTab = isCurrentHub && location.search === `?tab=${st.tab}`;
                            return (
                              <NavLink
                                key={st.tab}
                                to={target}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                                  activeTab
                                    ? 'bg-emerald-100 dark:bg-emerald-900/70 text-[#104D35] dark:text-emerald-200'
                                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-emerald-950/40 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                              >
                                {st.label}
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Active Operator Card */}
        {user && (
          <div className="p-3 border-t border-slate-100 dark:border-emerald-950 bg-slate-50/60 dark:bg-[#09120E]/60">
            <div className="p-3 rounded-xl bg-white dark:bg-[#101C17] border border-slate-200/70 dark:border-emerald-900/50 space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#176B45] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {user.name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    ROLE_BADGE_STYLES[user.role] || ROLE_BADGE_STYLES.super_admin
                  }`}
                >
                  {ROLE_DISPLAY_NAMES[user.role] || user.role}
                </span>
                <button
                  onClick={() => void signOut()}
                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#0E1A15]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-emerald-950 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#176B45] dark:text-emerald-400">Pure Krishi</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {Object.values(MODULE_METADATA).find(m => m.path === location.pathname)?.label ||
                  'Admin Workspace'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Realtime indicator */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Shared DB Synced</span>
            </div>

            {/* Notifications popover */}
            <div className="relative">
              <button
                onClick={() => setNotifDrawerOpen(v => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#101C17] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/50"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifDrawerOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/70 rounded-2xl shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-emerald-900/50 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Real-Time Alerts ({unreadCount} unread)
                    </span>
                    <button
                      onClick={() => {
                        setNotifDrawerOpen(false);
                        navigate('/notifications');
                      }}
                      className="text-[11px] font-semibold text-[#176B45] dark:text-emerald-400 hover:underline"
                    >
                      Open Notification Centre
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-400">
                        No recent platform alerts.
                      </p>
                    ) : (
                      notifications.slice(0, 6).map(n => (
                        <div
                          key={n.id}
                          onClick={() => void handleMarkRead(n.id)}
                          className={`p-3.5 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-emerald-950/30 ${
                            !n.isRead ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                            {!n.isRead && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              className="p-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#101C17] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/50"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
};
