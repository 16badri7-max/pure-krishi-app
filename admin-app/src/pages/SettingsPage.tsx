import React, { useEffect, useState } from 'react';
import { Settings, User, KeyRound, Save, Sun, Moon, Database, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction, ROLE_DISPLAY_NAMES } from '../lib/rbac';
import {
  DataCard,
  FeedbackBanner,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type { PlatformSettingsMap } from '../types/admin';

export const SettingsPage: React.FC = () => {
  const { user, refreshProfile, theme, toggleTheme, authMode } = useAdminAuth();
  const canEditPlatform = canPerformAdminAction(user?.role, 'manage_platform_settings');

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    organization: user?.organization || 'Pure Krishi Operations HQ',
    location: user?.location || '',
  });
  const [newPassword, setNewPassword] = useState('');
  const [settings, setSettings] = useState<PlatformSettingsMap>({
    deliveryFee: { standard: 40, free_above: 999 },
    inventoryAlerts: { low_stock_threshold_kg: 25, auto_lock_zero_stock: true },
    orderWorkflow: { require_admin_approval_for_products: true, require_admin_approval_for_stock: true },
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingDb, setCheckingDb] = useState(false);
  const [dbDiagnostic, setDbDiagnostic] = useState<{
    connected: boolean;
    latencyMs: number;
    tablesReachable: string[];
    missingMigrations: string[];
    error?: string;
  } | null>(null);

  const runConnectivityCheck = async () => {
    setCheckingDb(true);
    try {
      const result = await adminApi.checkSupabaseConnectivity();
      setDbDiagnostic(result);
    } finally {
      setCheckingDb(false);
    }
  };

  useEffect(() => {
    void runConnectivityCheck();
  }, []);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
        organization: user.organization || 'Pure Krishi Operations HQ',
        location: user.location || '',
      });
    }
    if (canEditPlatform) {
      adminApi
        .fetchPlatformSettings()
        .then(setSettings)
        .catch(() => undefined);
    }
  }, [user, canEditPlatform]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await adminApi.updateOwnAdminProfile(user.id, profileForm);
      await refreshProfile();
      setBanner({ type: 'success', message: 'Administrator profile updated.' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Profile update failed' });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setBanner({ type: 'error', message: 'New password must be at least 8 characters.' });
      return;
    }
    try {
      await adminApi.updateOwnPassword(newPassword);
      setNewPassword('');
      setBanner({ type: 'success', message: 'Password updated securely via Supabase Auth.' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Password update failed' });
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPlatform) return;
    setSaving(true);
    try {
      await adminApi.savePlatformSettings(settings);
      setBanner({ type: 'success', message: 'Global platform governance rules persisted to database.' });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Settings update failed' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Profile & Platform Settings"
        subtitle="Manage your personal administrator credentials, appearance theme, and global marketplace rules."
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Card */}
        <DataCard
          title="Administrator Profile"
          subtitle={`Role: ${ROLE_DISPLAY_NAMES[user?.role || ''] || user?.role} • Session via ${authMode}`}
          headerRight={<StatusBadge tone="emerald">{user?.status || 'active'}</StatusBadge>}
        >
          <form onSubmit={handleSaveProfile} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Full Name *</label>
                <input
                  required
                  value={profileForm.name}
                  onChange={e => setProfileForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Organization</label>
                <input
                  value={profileForm.organization}
                  onChange={e => setProfileForm(p => ({ ...p, organization: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Location</label>
                <input
                  value={profileForm.location}
                  onChange={e => setProfileForm(p => ({ ...p, location: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 font-bold"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                <span>Theme: {theme === 'dark' ? 'Dark' : 'Light'}</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold"
              >
                <User className="w-3.5 h-3.5" /> Save Profile
              </button>
            </div>
          </form>
        </DataCard>

        {/* Security & Password Card */}
        <DataCard title="Security & Password Rotation" subtitle="Rotate your Supabase Auth password">
          <form onSubmit={handlePasswordUpdate} className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-bold mb-1">New Password (min 8 characters)</label>
              <input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Enter strong passphrase"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white font-bold"
            >
              <KeyRound className="w-3.5 h-3.5" /> Update Password
            </button>
          </form>
        </DataCard>
      </div>

      {/* Global Platform Settings (super_admin & operations_admin only) */}
      {canEditPlatform && (
        <DataCard
          title="Global Platform Governance Rules"
          subtitle="Shared settings controlling Customer delivery pricing and Farmer approval workflows"
        >
          <form onSubmit={handleSavePlatformSettings} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold mb-1">Standard Delivery Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryFee.standard}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      deliveryFee: { ...s.deliveryFee, standard: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Free Delivery Above (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryFee.free_above}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      deliveryFee: { ...s.deliveryFee, free_above: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Low Stock Threshold (kg)</label>
                <input
                  type="number"
                  min={1}
                  value={settings.inventoryAlerts.low_stock_threshold_kg}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      inventoryAlerts: {
                        ...s.inventoryAlerts,
                        low_stock_threshold_kg: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.orderWorkflow.require_admin_approval_for_products}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      orderWorkflow: {
                        ...s.orderWorkflow,
                        require_admin_approval_for_products: e.target.checked,
                      },
                    }))
                  }
                />
                <span>Require Admin approval before Farmer products publish to Customer catalogue</span>
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.orderWorkflow.require_admin_approval_for_stock}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      orderWorkflow: {
                        ...s.orderWorkflow,
                        require_admin_approval_for_stock: e.target.checked,
                      },
                    }))
                  }
                />
                <span>Require Admin / Warehouse approval for Farmer harvest stock updates</span>
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.inventoryAlerts.auto_lock_zero_stock}
                  onChange={e =>
                    setSettings(s => ({
                      ...s,
                      inventoryAlerts: {
                        ...s.inventoryAlerts,
                        auto_lock_zero_stock: e.target.checked,
                      },
                    }))
                  }
                />
                <span>Automatically flag & lock zero-stock SKUs</span>
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold"
              >
                <Save className="w-3.5 h-3.5" />
                <Settings className="w-3.5 h-3.5" />
                <span>Save Platform Rules</span>
              </button>
            </div>
          </form>
        </DataCard>
      )}
      {/* Supabase Connectivity & Schema Verification */}
      <DataCard
        title="Supabase Connection & Schema Verification"
        subtitle="Verifies VITE_SUPABASE_URL, database reachability, core tables, and migration status"
        headerRight={
          <button
            type="button"
            onClick={() => void runConnectivityCheck()}
            disabled={checkingDb}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingDb ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        }
      >
        <div className="p-5 space-y-4 text-xs">
          {!dbDiagnostic ? (
            <div className="text-slate-400">Running Supabase diagnostic probe...</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {dbDiagnostic.connected ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {dbDiagnostic.connected ? 'Supabase PostgreSQL Reachable' : 'Connection Blocked / Unreachable'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={dbDiagnostic.connected ? 'emerald' : 'rose'}>
                    {dbDiagnostic.connected ? `${dbDiagnostic.latencyMs} ms` : 'Offline / Error'}
                  </StatusBadge>
                  <Database className="w-4 h-4 text-slate-400" />
                </div>
              </div>

              {dbDiagnostic.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300">
                  {dbDiagnostic.error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Reachable Tables ({dbDiagnostic.tablesReachable.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dbDiagnostic.tablesReachable.length === 0 ? (
                      <span className="text-slate-400">None verified</span>
                    ) : (
                      dbDiagnostic.tablesReachable.map(t => (
                        <StatusBadge key={t} tone="emerald">
                          {t}
                        </StatusBadge>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Missing Migration Tables ({dbDiagnostic.missingMigrations.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dbDiagnostic.missingMigrations.length === 0 ? (
                      <StatusBadge tone="emerald">All probed schema tables present</StatusBadge>
                    ) : (
                      dbDiagnostic.missingMigrations.map(t => (
                        <StatusBadge key={t} tone="amber">
                          {t}
                        </StatusBadge>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </DataCard>
    </div>
  );
};
