import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronDown,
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

type SectionKey = (typeof SECTIONS)[number];

const SECTION_ICONS: Record<SectionKey, React.FC<{ className?: string }>> = {
  Overview: LayoutDashboard,
  Customer: Users,
  Farmer: Tractor,
  'Warehouse & Cold Storage': Warehouse,
  Financial: BadgeIndianRupee,
  Governance: Shield,
};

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
  const mainScrollRef = useRef<HTMLElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  const allowedModules = useMemo(() => getRolePermissions(user?.role), [user?.role]);
  const currentModuleEntry = useMemo(
    () =>
      (Object.entries(MODULE_METADATA) as Array<[AdminModuleKey, (typeof MODULE_METADATA)[AdminModuleKey]]>).find(
        ([, meta]) => meta.path === location.pathname,
      ),
    [location.pathname],
  );
  const activeSection: SectionKey = currentModuleEntry?.[1].section || 'Overview';
  const activeModuleKey: AdminModuleKey | undefined = currentModuleEntry?.[0];

  const [openSections, setOpenSections] = useState<Partial<Record<SectionKey, boolean>>>(() => ({
    [activeSection]: true,
  }));
  const [openHubs, setOpenHubs] = useState<Partial<Record<AdminModuleKey, boolean>>>(() =>
    activeModuleKey && HUB_QUICK_TABS[activeModuleKey] ? { [activeModuleKey]: true } : {},
  );

  useEffect(() => {
    setMobileOpen(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
    setOpenSections(prev => (prev[activeSection] ? prev : { ...prev, [activeSection]: true }));
    if (activeModuleKey && HUB_QUICK_TABS[activeModuleKey]) {
      setOpenHubs(prev => (prev[activeModuleKey] ? prev : { ...prev, [activeModuleKey]: true }));
    }
  }, [location.pathname, activeSection, activeModuleKey]);

  const toggleSectionDrawer = (section: SectionKey) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const toggleHubDrawer = (mod: AdminModuleKey) => {
    setOpenHubs(prev => ({ ...prev, [mod]: !prev[mod] }));
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifDrawerOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifDrawerOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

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

  const currentModuleMeta = Object.values(MODULE_METADATA).find(m => m.path === location.pathname);

  const handleMarkRead = async (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    await adminApi.markNotificationRead(id).catch(() => undefined);
  };

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[#F4F6F3] dark:bg-[#08100C] text-[#17231C] dark:text-slate-100">
      {/* Dedicated Non-Overlapping Top Header Bar */}
      <header className="relative z-40 h-16 shrink-0 bg-gradient-to-r from-[#0B3C29] via-[#145C3E] to-[#0D4630] text-white border-b border-emerald-950/30 shadow-[0_2px_10px_rgba(7,36,24,0.18)]">
        <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(v => !v)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 shadow-inner">
              <Leaf className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-sm sm:text-base tracking-tight leading-none whitespace-nowrap">
                  PURE KRISHI
                </span>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-stone-900 whitespace-nowrap">
                  DEMAND-FIRST • ADMIN
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-emerald-100/80 mt-0.5 truncate">
                <span>Enterprise Control Centre</span>
                <ChevronRight className="w-3 h-3 shrink-0 opacity-70" />
                <span className="font-semibold text-white truncate">
                  {currentModuleMeta?.section ? `${currentModuleMeta.section} / ` : ''}
                  {currentModuleMeta?.label || 'Admin Workspace'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Live Database Connectivity Pill */}
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-emerald-100">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <span>Shared DB Synced</span>
            </div>

            {/* Notifications Popover */}
            <div className="relative" ref={notifContainerRef}>
              <button
                onClick={() => setNotifDrawerOpen(v => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-stone-900 text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifDrawerOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#0E1B16] border border-slate-200 dark:border-emerald-900/70 rounded-2xl shadow-2xl ring-1 ring-black/5 overflow-hidden z-50 text-slate-900 dark:text-slate-100">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-emerald-900/50 bg-slate-50/70 dark:bg-[#0B1511] flex items-center justify-between">
                    <span className="text-xs font-bold">Real-Time Alerts ({unreadCount} unread)</span>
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
                  <div className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-emerald-950">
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
                            !n.isRead ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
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
              <div className="hidden sm:flex items-center gap-2.5 pl-2.5 ml-0.5 border-l border-white/20">
                <div className="w-8 h-8 rounded-full bg-amber-400 text-stone-900 font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {userInitials}
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-bold text-white truncate max-w-[120px]">{user.name}</div>
                  <div className="text-[10px] text-emerald-200">{ROLE_DISPLAY_NAMES[user.role] || user.role}</div>
                </div>
                <button
                  onClick={() => void signOut()}
                  className="ml-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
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

      {/* Split-Scroll Workspace Body: Independent Sidebar Rail + Independent Main Page */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Mobile Sidebar Backdrop (anchored strictly below Topbar at top-16) */}
        {mobileOpen && (
          <div
            className="fixed top-16 inset-x-0 bottom-0 z-20 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Dedicated Independently Scrollable Sidebar Rail (anchored top-16 below Topbar on mobile) */}
        <aside
          aria-label="Admin sidebar navigation"
          className={`fixed top-16 bottom-0 left-0 z-30 w-72 lg:static lg:h-full lg:w-[276px] xl:w-[292px] shrink-0 bg-white dark:bg-[#0D1914] border-r border-slate-200/90 dark:border-emerald-900/50 flex flex-col overflow-hidden shadow-2xl lg:shadow-none transition-transform duration-200 ease-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Compact Sidebar Control Header */}
          <div className="shrink-0 p-3.5 border-b border-slate-100 dark:border-emerald-950/80 space-y-2.5 bg-white dark:bg-[#0D1914]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-extrabold text-[11px] uppercase tracking-wider text-[#104D35] dark:text-emerald-400">
                    ADMIN PORTAL
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {user?.name || 'Operations Admin'}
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

            {/* Compact Priority Quick Actions */}
            <div className="space-y-1.5">
              {canPerformAdminAction(user?.role, 'approve_products') && (
                <button
                  onClick={() => navigate('/products')}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#176B45] to-[#104D35] hover:opacity-95 text-white text-xs font-bold shadow-xs flex items-center justify-between transition-opacity"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" /> Approve & Publish SKUs
                  </span>
                  {badges.pendingProducts > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] tabular-nums">
                      {badges.pendingProducts}
                    </span>
                  )}
                </button>
              )}
              {canPerformAdminAction(user?.role, 'verify_farmers') && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => navigate('/farmers?tab=demands')}
                    className="py-1.5 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-900 text-[11px] font-bold flex items-center justify-between gap-1 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <Sprout className="w-3.5 h-3.5 shrink-0" /> Demands
                    </span>
                    {badges.supermarketDemands > 0 && (
                      <span className="px-1 rounded-full bg-stone-900/15 text-[10px] tabular-nums">
                        {badges.supermarketDemands}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => navigate('/farmers?tab=verification')}
                    className="py-1.5 px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 text-[#104D35] dark:text-emerald-300 text-[11px] font-bold flex items-center justify-between gap-1 border border-emerald-200/70 dark:border-emerald-900/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <VerifyIcon className="w-3.5 h-3.5 shrink-0" /> KYC Verify
                    </span>
                    {badges.pendingFarmers > 0 && (
                      <span className="px-1 rounded-full bg-emerald-200 dark:bg-emerald-800 text-[10px] tabular-nums">
                        {badges.pendingFarmers}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Module Filter Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickJump}
                onChange={e => setQuickJump(e.target.value)}
                placeholder="Filter modules..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200/90 dark:border-emerald-900/60 focus:outline-none focus:ring-2 focus:ring-[#176B45]"
              />
              {quickJump && (
                <button
                  type="button"
                  onClick={() => setQuickJump('')}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Independently Scrollable Collapsible Section Drawers */}
          <nav
            data-testid="admin-sidebar-scroll"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-2"
          >
            {SECTIONS.map(section => {
              const allSectionItems = allowedModules.filter(
                mod => MODULE_METADATA[mod].section === section,
              );
              const q = quickJump.trim().toLowerCase();
              const sectionMatchesTitle = q ? section.toLowerCase().includes(q) : true;
              const matchingModules = allSectionItems.filter(mod => {
                if (!q) return true;
                if (MODULE_METADATA[mod].label.toLowerCase().includes(q)) return true;
                return (HUB_QUICK_TABS[mod] || []).some(st => st.label.toLowerCase().includes(q));
              });
              const sectionItems =
                q && sectionMatchesTitle && matchingModules.length === 0
                  ? allSectionItems
                  : matchingModules;
              if (sectionItems.length === 0) return null;

              const isSearching = q.length > 0;
              const isSectionOpen = isSearching || Boolean(openSections[section]);
              const isSectionActive = section === activeSection;
              const SectionIcon = SECTION_ICONS[section];
              const sectionAlertTotal = allSectionItems.reduce(
                (sum, mod) => sum + moduleBadgeValue(mod),
                0,
              );

              return (
                <div
                  key={section}
                  className={`rounded-xl border transition-colors ${
                    isSectionOpen
                      ? 'bg-slate-50/70 dark:bg-[#0B1511]/70 border-slate-200/85 dark:border-emerald-900/50'
                      : 'bg-white dark:bg-[#0D1914] border-slate-200/60 dark:border-emerald-950/60 hover:border-emerald-300/70 dark:hover:border-emerald-800/60'
                  }`}
                >
                  {/* Collapsible Main Heading Drawer Header */}
                  <button
                    type="button"
                    aria-expanded={isSectionOpen}
                    onClick={() => toggleSectionDrawer(section)}
                    className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left rounded-xl transition-colors ${
                      isSectionOpen
                        ? 'text-[#104D35] dark:text-emerald-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/35'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isSectionActive || isSectionOpen
                            ? 'bg-[#176B45]/12 text-[#176B45] dark:bg-emerald-900/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-emerald-950/60 dark:text-slate-400'
                        }`}
                      >
                        <SectionIcon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider truncate">
                        {section}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {sectionAlertTotal > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200 tabular-nums">
                          {sectionAlertTotal > 99 ? '99+' : sectionAlertTotal}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isSectionOpen ? 'rotate-180 text-[#176B45] dark:text-emerald-400' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {/* Drawer Body */}
                  {isSectionOpen && (
                    <div className="px-2 pb-2 pt-0.5 space-y-1 border-t border-slate-200/60 dark:border-emerald-950/80">
                      {sectionItems.map(mod => {
                        const Icon = MODULE_ICONS[mod];
                        const meta = MODULE_METADATA[mod];
                        const subTabs = HUB_QUICK_TABS[mod];
                        const isCurrentHub = location.pathname === meta.path;
                        const badgeCount = moduleBadgeValue(mod);
                        const isHubOpen = Boolean(
                          subTabs && (isSearching || openHubs[mod] || isCurrentHub),
                        );

                        return (
                          <div key={mod} className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <NavLink
                                to={meta.path}
                                onClick={() => {
                                  if (subTabs) setOpenHubs(prev => ({ ...prev, [mod]: true }));
                                }}
                                className={({ isActive }) =>
                                  `flex-1 min-w-0 flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                                    isActive
                                      ? 'bg-[#176B45] text-white shadow-[0_2px_8px_rgba(23,107,69,0.22)]'
                                      : 'text-[#17231C] dark:text-slate-300 hover:bg-white dark:hover:bg-emerald-950/50 hover:text-[#176B45] dark:hover:text-emerald-300'
                                  }`
                                }
                              >
                                {({ isActive }) => (
                                  <>
                                    <span className="flex items-center gap-2 truncate">
                                      <Icon
                                        className={`w-3.5 h-3.5 shrink-0 ${
                                          isActive
                                            ? 'text-white'
                                            : 'text-[#176B45]/80 dark:text-emerald-400'
                                        }`}
                                      />
                                      <span className="truncate">{meta.label}</span>
                                    </span>
                                    {badgeCount > 0 && (
                                      <span
                                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums ${
                                          isActive
                                            ? 'bg-white/20 text-white'
                                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                        }`}
                                      >
                                        {badgeCount > 99 ? '99+' : badgeCount}
                                      </span>
                                    )}
                                  </>
                                )}
                              </NavLink>

                              {subTabs && (
                                <button
                                  type="button"
                                  aria-label={`Toggle ${meta.label} drawer`}
                                  aria-expanded={isHubOpen}
                                  onClick={() => toggleHubDrawer(mod)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#176B45] hover:bg-white dark:hover:bg-emerald-950/60 transition-colors shrink-0"
                                >
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                      isHubOpen ? 'rotate-180 text-[#176B45] dark:text-emerald-400' : ''
                                    }`}
                                  />
                                </button>
                              )}
                            </div>

                            {subTabs && isHubOpen && (
                              <div className="ml-4 pl-2.5 border-l-2 border-emerald-500/25 space-y-0.5 py-0.5">
                                {subTabs.map(st => {
                                  const target = `${meta.path}?tab=${st.tab}`;
                                  const activeTab =
                                    isCurrentHub && location.search === `?tab=${st.tab}`;
                                  return (
                                    <NavLink
                                      key={st.tab}
                                      to={target}
                                      className={`flex items-center gap-2 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                        activeTab
                                          ? 'bg-emerald-100/90 dark:bg-emerald-900/70 text-[#104D35] dark:text-emerald-200'
                                          : 'text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-emerald-950/40 hover:text-[#176B45] dark:hover:text-emerald-200'
                                      }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          activeTab
                                            ? 'bg-[#176B45] dark:bg-emerald-300'
                                            : 'bg-slate-300 dark:bg-slate-600'
                                        }`}
                                      />
                                      <span className="truncate">{st.label}</span>
                                    </NavLink>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Pinned Operator Footer */}
          {user && (
            <div className="shrink-0 px-3.5 py-2.5 border-t border-slate-100 dark:border-emerald-950/80 bg-slate-50/85 dark:bg-[#09120E]/85">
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

        {/* Dedicated Independently Scrollable Main Workspace */}
        <main
          ref={mainScrollRef}
          data-testid="admin-main-scroll"
          className="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
