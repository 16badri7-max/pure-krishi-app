import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { useAdminAuth } from '../../lib/auth';
import { hasModulePermission, ROLE_DISPLAY_NAMES } from '../../lib/rbac';
import type { AdminModuleKey } from '../../types/admin';

interface ProtectedAdminRouteProps {
  requiredModule?: AdminModuleKey;
  children: React.ReactNode;
}

export const ProtectedAdminRoute: React.FC<ProtectedAdminRouteProps> = ({
  requiredModule,
  children,
}) => {
  const { user, isAuthenticated, signOut } = useAdminAuth();

  if (!isAuthenticated || !user) {
    return null;
  }

  if (requiredModule && !hasModulePermission(user.role, requiredModule)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#101C17] rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-lg p-7 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Access Restricted by RBAC Policy
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              Your active role (<strong>{ROLE_DISPLAY_NAMES[user.role] || user.role}</strong>) does not
              have permission to access this module. Permissions are enforced both on route navigation
              and server-side / PostgreSQL RLS.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Link
              to="/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white text-xs font-bold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Dashboard</span>
            </Link>
            <button
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
