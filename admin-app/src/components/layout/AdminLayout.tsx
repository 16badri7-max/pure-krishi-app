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
  Sparkles,
  UserCheck as VerifyIcon,
  Sprout,
} from 'lucide-react';
import { useAdminAuth } from '../../lib/auth';
import {
  canPerformAdminAction,
  getRolePermissions,
  MODULE_METADATA,
  ROLE_BADGE_STYLES,
  ROLE_DISPLAY_NAMES,
} from '../../lib/rbac';
import { adminApi } from '../../lib/adminApi';
import { supabase } from '../../lib/supabase';
import type { AdminModuleKey, AdminNotification, SidebarLiveBadges } from '../../types/admin';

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
    { label: 'Demands & Contracts', tab: 'demands' },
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
  const [badges, setBadges] = useState<SidebarLiveBadges>({
    pendingFarmers: 0,
    pendingProducts: 0,
    pendingStock: 0,
    activeOrders: 0,
    openComplaints: 0,
    pendingExperts: 0,
    supermarketDemands: 0,
    unreadNotifications: 0,
  });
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

    const loadNotificationsAndBadges = () => {
      adminApi
        .fetchNotifications()
        .then(items => {
          if (active) setNotifications(items);
        })
        .catch(() => undefined);
      adminApi
        .fetchSidebarBadges()
        .then(counts => {
          if (active) setBadges(counts);
        })
        .catch(() => undefined);
    };

    loadNotificationsAndBadges();

    const channel = supabase
      .channel('admin-realtime-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        () => loadNotificationsAndBadges(),
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [user]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const moduleBadgeValue = (mod: AdminModuleKey): number => {
    switch (mod) {
      case 'customers':
        return badges.openComplaints;
      case 'orders':
        return badges.activeOrders;
      case 'products':
        return badges.pendingProducts;
      case 'farmers':
        return badges.supermarketDemands + badges.pendingFarmers;
      case 'farmer_verification':
        return badges.pendingFarmers;
      case 'experts':
        return badges.pendingExperts;
      case 'inventory':
        return badges.pendingStock;
      case 'notifications':
        return unreadCount || badges.unreadNotifications;
      default:
        return 0;
    }
  };

  const userInitials = (user?.name || 'Admin')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w.charAt(0).toUpperCase())
    .join('');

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
    <div className="min-h-screen flex flex-col bg-[#FAF8F0] dark:bg-[#09120E] text-[#17231C] dark:text-slate-100">
      {/* Pure Krishi Brand Top Header (matching Farmer & Customer Portals) */}
      <header className="sticky top-0 z-40 h-16 bg-gradient-to-r from-[#104D35] via-[#176B45] to-[#104D35] text-white shadow-lg border-b border-emerald-900/40">
        <div className="max-w-[1500px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
              <Leaf className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm sm:text-base tracking-tight leading-none">
                  PURE KRISHI
                </span>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-stone-900">
                  DEMAND-FIRST • ADMIN
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-emerald-100/85 mt-0.5 truncate">
                <span>AI-Powered Agricultural Control Centre</span>
                <ChevronRight className="w-3 h-3 shrink-0" />
                <span className="font-bold text-white">
                  {Object.values(MODULE_METADATA).find(m => m.path === location.pathname)?.label ||
                    'Admin Workspace'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Realtime indicator */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-semibold text-emerald-100">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>Shared DB Synced</span>
            </div>

            {/* Notifications popover */}
            <div className="relative">
              <button
                onClick={() => setNotifDrawerOpen(v => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-stone-900 text-[10px] font-extrabold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifDrawerOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/70 rounded-2xl shadow-2xl overflow-hidden z-50 text-slate-900 dark:text-slate-100">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-emerald-900/50 flex items-center justify-between">
                    <span className="text-xs font-bold">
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
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>

            {user && (
              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-white/20">
                <div className="w-8 h-8 rounded-full bg-amber-400 text-stone-900 font-extrabold text-xs flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-bold text-white truncate max-w-[110px]">{user.name}</div>
                  <div className="text-[10px] text-emerald-200">{ROLE_DISPLAY_NAMES[user.role] || user.role}</div>
                </div>
                <button
                  onClick={() => void signOut()}
                  className="ml-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1"
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Workspace Body: Card Sidebar + Content (matching Farmer Portal layout) */}
      <div className="flex-1 max-w-[1500px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row gap-6">
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-72 lg:w-72 bg-white dark:bg-[#0E1A15] border border-[#176B45]/15 dark:border-emerald-950 lg:rounded-2xl shadow-sm flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 lg:h-fit ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Sidebar Header + Quick Action Stack */}
          <div className="p-4 border-b border-slate-100 dark:border-emerald-950 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display font-extrabold text-[11px] uppercase tracking-wider text-[#104D35] dark:text-emerald-400">
                  ADMIN PORTAL
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {user?.name || 'Operations Admin'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {user?.location || 'Pure Krishi HQ'}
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

            {/* Priority Quick Action Buttons (parallel to Farmer Portal action stack) */}
            <div className="space-y-1.5">
              {canPerformAdminAction(user?.role, 'approve_products') && (
                <button
                  onClick={() => navigate('/products')}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#176B45] to-[#104D35] hover:opacity-95 text-white text-xs font-bold shadow-sm flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Approve & Publish SKUs
                  </span>
                  {badges.pendingProducts > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">
                      {badges.pendingProducts}
                    </span>
                  )}
                </button>
              )}
              {canPerformAdminAction(user?.role, 'verify_farmers') && (
                <button
                  onClick={() => navigate('/farmers?tab=demands')}
                  className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-900 text-xs font-bold shadow-sm flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5" /> Match Buyer Demands
                  </span>
                  {badges.supermarketDemands > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-stone-900/15 text-[10px]">
                      {badges.supermarketDemands}
                    </span>
                  )}
                </button>
              )}
              {canPerformAdminAction(user?.role, 'verify_farmers') && (
                <button
                  onClick={() => navigate('/farmers?tab=verification')}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-[#104D35] dark:text-emerald-300 text-xs font-bold flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <VerifyIcon className="w-3.5 h-3.5" /> Verify Farmer KYC
                  </span>
                  {badges.pendingFarmers > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-200 dark:bg-emerald-800 text-[10px]">
                      {badges.pendingFarmers}
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickJump}
                onChange={e => setQuickJump(e.target.value)}
                placeholder="Filter modules..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[#FAF8F0] dark:bg-[#09120E] border border-slate-200/80 dark:border-emerald-900/60 focus:outline-none focus:ring-2 focus:ring-[#176B45]"
              />
            </div>
          </div>

          {/* Divided Navigation Sections with Live Count Pills */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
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
                    const badgeCount = moduleBadgeValue(mod);
                    return (
                      <div key={mod} className="space-y-1">
                        <NavLink
                          to={meta.path}
                          className={({ isActive }) =>
                            `flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                              isActive
                                ? 'bg-[#176B45] text-white shadow-sm'
                                : 'text-[#17231C] dark:text-slate-300 hover:bg-[#F0F7F0] dark:hover:bg-emerald-950/50 hover:text-[#176B45] dark:hover:text-emerald-300'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <span className="flex items-center gap-2.5 truncate">
                                <Icon
                                  className={`w-4 h-4 shrink-0 ${
                                    isActive ? 'text-white' : 'text-[#5BA66B] dark:text-emerald-400'
                                  }`}
                                />
                                <span className="truncate">{meta.label}</span>
                              </span>
                              {badgeCount > 0 && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                                    isActive
                                      ? 'bg-white/20 text-white'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                  }`}
                                >
                                  {badgeCount}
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

          {/* Operator Role Footer */}
          {user && (
            <div className="p-3 border-t border-slate-100 dark:border-emerald-950 bg-[#FAF8F0]/70 dark:bg-[#09120E]/60 rounded-b-2xl">
              <div className="flex items-center justify-between gap-2">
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
          )}
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 space-y-6">{children}</main>
      </div>
    </div>
  );
};
