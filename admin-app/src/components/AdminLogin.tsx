import React, { useState } from 'react';
import {
  ShieldCheck,
  Leaf,
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  Server,
  Sun,
  Moon,
} from 'lucide-react';
import { useAdminAuth } from '../lib/auth';

export const AdminLogin: React.FC = () => {
  const { signIn, authMode, authError, clearAuthError, theme, toggleTheme } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    clearAuthError?.();
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate administrator.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-gradient-to-br from-[#071D14] via-[#0E3927] to-[#061810] relative overflow-hidden">
      {/* Subtle agricultural grid */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(#4ade80 1px, transparent 1px), linear-gradient(90deg, #4ade80 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      <button
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="absolute top-5 right-5 p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/15 backdrop-blur-sm transition-colors"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-[#104D35] shadow-2xl shadow-emerald-950/60 border border-emerald-400/30">
            <Leaf className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Pure Krishi Admin</h1>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300/80">
            Enterprise Operations Control Centre
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white dark:bg-[#101C17] rounded-3xl shadow-2xl border border-emerald-500/20 p-7 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#176B45] dark:text-emerald-400" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Authorized Sign In
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-[#176B45] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <Server className="w-3 h-3" />
              {authMode === 'supabase'
                ? 'Supabase Auth'
                : authMode === 'backend'
                ? 'Backend JWT'
                : 'Env Required'}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
            <Lock className="w-4 h-4 text-[#176B45] dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Restricted to verified roles: <strong>super_admin</strong>,{' '}
              <strong>operations_admin</strong>, <strong>warehouse_staff</strong>,{' '}
              <strong>agricultural_expert</strong>, and <strong>delivery_partner</strong>.
            </span>
          </div>

          {authMode === 'unconfigured' && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (or{' '}
                <code>VITE_API_URL</code>) in environment variables to authenticate against the
                shared Pure Krishi database.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="admin@purekrishi.org"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#0B1410] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#176B45]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#0B1410] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#176B45]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {(error || authError) && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error || authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#176B45] to-[#104D35] hover:from-[#1b7a4f] hover:to-[#135c3f] disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-emerald-900/20 transition-all"
            >
              {loading ? 'Verifying Credentials & Role...' : 'Sign In to Admin Portal'}
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-emerald-200/50">
          Connected to Shared Pure Krishi Infrastructure • Role-Based Access & RLS Enforced
        </p>
      </div>
    </div>
  );
};
