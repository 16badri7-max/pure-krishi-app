import React, { useEffect, useState } from 'react';
import { Shield, Check, X, Plus, Search } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminAuth } from '../lib/auth';
import {
  canPerformAdminAction,
  DEFAULT_ROLE_MATRIX,
  MODULE_METADATA,
  ROLE_BADGE_STYLES,
  ROLE_DISPLAY_NAMES,
} from '../lib/rbac';
import {
  AdminModal,
  DataCard,
  FeedbackBanner,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type { AdminModuleKey, AdminUserProfile, EmployeeRecord, RolePermissionConfig } from '../types/admin';

const ASSIGNABLE_ROLES = [
  'super_admin',
  'operations_admin',
  'warehouse_staff',
  'agricultural_expert',
  'delivery_partner',
  'buyer',
  'farmer',
  'customer',
] as const;

export const RolesPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const canManageRoles = canPerformAdminAction(user?.role, 'manage_roles');
  const canManageSuperAdmins = canPerformAdminAction(user?.role, 'manage_super_admins');

  const [tab, setTab] = useState<'users' | 'matrix' | 'employees'>('users');
  const [profiles, setProfiles] = useState<AdminUserProfile[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionConfig[]>(DEFAULT_ROLE_MATRIX);
  const [search, setSearch] = useState('');
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [provisionForm, setProvisionForm] = useState({
    email: '',
    name: '',
    phone: '',
    role: 'operations_admin' as 'super_admin' | 'operations_admin' | 'warehouse_staff' | 'agricultural_expert' | 'delivery_partner',
    department: 'Operations',
    roleTitle: '',
  });
  const [empForm, setEmpForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    roleTitle: '',
    department: 'Operations',
    accessRole: 'warehouse_staff',
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.fetchUsersAndRoles();
      setProfiles(res.profiles);
      setEmployees(res.employees);
      if (res.rolePermissions.length > 0) setRoleMatrix(res.rolePermissions);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load RBAC directory' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRoleChange = async (target: AdminUserProfile, nextRole: string) => {
    if (!canManageRoles) return;
    if ((nextRole === 'super_admin' || target.role === 'super_admin') && !canManageSuperAdmins) {
      setBanner({ type: 'error', message: 'Only Super Admin can assign or modify Super Admin accounts.' });
      return;
    }
    try {
      await adminApi.updateUserRoleAndStatus(target.id, { role: nextRole }, accessToken);
      setProfiles(prev => prev.map(p => (p.id === target.id ? { ...p, role: nextRole as AdminUserProfile['role'] } : p)));
      setBanner({ type: 'success', message: `Updated ${target.name} role to ${ROLE_DISPLAY_NAMES[nextRole] || nextRole}.` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Role update blocked by server policy' });
    }
  };

  const handleStatusChange = async (target: AdminUserProfile, nextStatus: 'active' | 'pending' | 'suspended') => {
    if (!canManageRoles) return;
    try {
      await adminApi.updateUserRoleAndStatus(target.id, { status: nextStatus }, accessToken);
      setProfiles(prev => prev.map(p => (p.id === target.id ? { ...p, status: nextStatus } : p)));
      setBanner({ type: 'success', message: `${target.name} account status updated to ${nextStatus}.` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Status update failed' });
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.addEmployeeRecord({
        fullName: empForm.fullName,
        email: empForm.email,
        phone: empForm.phone,
        roleTitle: empForm.roleTitle,
        department: empForm.department,
        accessRole: empForm.accessRole as EmployeeRecord['accessRole'],
        status: 'active',
        joinedAt: new Date().toISOString().split('T')[0],
      });
      setEmpModalOpen(false);
      setBanner({ type: 'success', message: `Added staff record for ${empForm.fullName}.` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to add staff record' });
    }
  };

  const handleProvisionAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRoles) return;
    if (provisionForm.role === 'super_admin' && !canManageSuperAdmins) {
      setBanner({ type: 'error', message: 'Only Super Admin can provision Super Admin accounts.' });
      return;
    }
    try {
      await adminApi.provisionStaffProfile(provisionForm, accessToken);
      setProvisionModalOpen(false);
      setProvisionForm({
        email: '',
        name: '',
        phone: '',
        role: 'operations_admin',
        department: 'Operations',
        roleTitle: '',
      });
      setBanner({
        type: 'success',
        message: `Provisioned ${ROLE_DISPLAY_NAMES[provisionForm.role] || provisionForm.role} profile for ${provisionForm.email}.`,
      });
      await load();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to provision admin profile.',
      });
    }
  };

  const filteredProfiles = profiles.filter(
    p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase()) ||
      p.role.toLowerCase().includes(search.toLowerCase()),
  );

  const allModuleKeys = Object.keys(MODULE_METADATA) as AdminModuleKey[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Roles & RBAC Permissions"
        subtitle="Enforce role-based access across super_admin, operations_admin, warehouse_staff, agricultural_expert, and delivery_partner."
        actions={
          canManageRoles && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setProvisionModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#104D35] hover:bg-[#0d3f2b] text-white text-xs font-bold"
              >
                <Shield className="w-4 h-4" /> Provision Admin Profile
              </button>
              <button
                onClick={() => setEmpModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" /> Add Staff Record
              </button>
            </div>
          )
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['users', `Platform Users (${profiles.length})`],
            ['matrix', 'RBAC Permission Matrix (5 Admin Roles)'],
            ['employees', `Staff Directory (${employees.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === k
                ? 'bg-[#176B45] text-white'
                : 'bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <DataCard
          title="Authorized Accounts & Role Assignment"
          subtitle="Protected by PostgreSQL role-escalation trigger & server-side RBAC"
          headerRight={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search user or role..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
            </div>
          }
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading users...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Assigned Role</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredProfiles.map(prof => {
                    const lockedSuper = prof.role === 'super_admin' && !canManageSuperAdmins;
                    return (
                      <tr key={prof.id}>
                        <td className="px-4 py-3 font-bold">{prof.name}</td>
                        <td className="px-4 py-3 text-slate-500">{prof.email}</td>
                        <td className="px-4 py-3">
                          {canManageRoles && !lockedSuper ? (
                            <select
                              value={prof.role}
                              onChange={e => void handleRoleChange(prof, e.target.value)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E] font-semibold"
                            >
                              {ASSIGNABLE_ROLES.map(r => (
                                <option
                                  key={r}
                                  value={r}
                                  disabled={r === 'super_admin' && !canManageSuperAdmins}
                                >
                                  {ROLE_DISPLAY_NAMES[r] || r}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                                ROLE_BADGE_STYLES[prof.role] || ROLE_BADGE_STYLES.customer
                              }`}
                            >
                              {ROLE_DISPLAY_NAMES[prof.role] || prof.role}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {canManageRoles && !lockedSuper ? (
                            <select
                              value={prof.status}
                              onChange={e =>
                                void handleStatusChange(prof, e.target.value as 'active' | 'pending' | 'suspended')
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                            >
                              <option value="active">active</option>
                              <option value="pending">pending</option>
                              <option value="suspended">suspended</option>
                            </select>
                          ) : (
                            <StatusBadge tone={prof.status === 'active' ? 'emerald' : 'rose'}>
                              {prof.status}
                            </StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'matrix' && (
        <DataCard
          title="Role-Based Access Control (RBAC) Matrix"
          subtitle="Enforced across Admin routes, backend @Roles guards, and Supabase PostgreSQL RLS policies"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Admin Module</th>
                  {roleMatrix.map(r => (
                    <th key={r.role} className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-[#176B45]" />
                        <span>{r.label}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                {allModuleKeys.map(mod => (
                  <tr key={mod}>
                    <td className="px-4 py-3 font-semibold">{MODULE_METADATA[mod].label}</td>
                    {roleMatrix.map(r => {
                      const allowed = r.permissions.includes(mod);
                      return (
                        <td key={r.role} className="px-4 py-3 text-center">
                          {allowed ? (
                            <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : (
                            <X className="w-4 h-4 text-slate-300 dark:text-slate-700 mx-auto" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataCard>
      )}

      {tab === 'employees' && (
        <DataCard title="Internal Staff & Operations Directory">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Title & Department</th>
                  <th className="px-4 py-3">Access Role</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                {employees.map(emp => (
                  <tr key={emp.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold">{emp.fullName}</div>
                      <div className="text-[11px] text-slate-500">{emp.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{emp.roleTitle}</div>
                      <div className="text-[11px] text-slate-500">{emp.department}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone="emerald">
                        {ROLE_DISPLAY_NAMES[emp.accessRole] || emp.accessRole}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={emp.status === 'active' ? 'emerald' : 'amber'}>
                        {emp.status}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataCard>
      )}

      <AdminModal
        isOpen={provisionModalOpen}
        onClose={() => setProvisionModalOpen(false)}
        title="Provision Admin / Staff Profile"
      >
        <form onSubmit={handleProvisionAdmin} className="space-y-3 text-xs">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-900 dark:text-emerald-200">
            Creates or upgrades the matching <code>public.profiles</code> and{' '}
            <code>public.employees</code> rows without duplicates. The account must already exist
            and be email-confirmed in Supabase Authentication.
          </div>
          <input
            required
            type="email"
            placeholder="Confirmed Auth Email *"
            value={provisionForm.email}
            onChange={e => setProvisionForm(s => ({ ...s, email: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Full Name"
              value={provisionForm.name}
              onChange={e => setProvisionForm(s => ({ ...s, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
            <input
              placeholder="Phone"
              value={provisionForm.phone}
              onChange={e => setProvisionForm(s => ({ ...s, phone: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={provisionForm.role}
              onChange={e =>
                setProvisionForm(s => ({
                  ...s,
                  role: e.target.value as typeof provisionForm.role,
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="super_admin" disabled={!canManageSuperAdmins}>
                Super Admin
              </option>
              <option value="operations_admin">Operations Admin</option>
              <option value="warehouse_staff">Warehouse Staff</option>
              <option value="agricultural_expert">Agricultural Expert</option>
              <option value="delivery_partner">Delivery Partner</option>
            </select>
            <input
              placeholder="Department (e.g. Operations)"
              value={provisionForm.department}
              onChange={e => setProvisionForm(s => ({ ...s, department: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <input
            placeholder="Role Title (optional)"
            value={provisionForm.roleTitle}
            onChange={e => setProvisionForm(s => ({ ...s, roleTitle: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
          />
          <div className="flex justify-end pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#104D35] text-white font-bold">
              Provision Authorized Profile
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal isOpen={empModalOpen} onClose={() => setEmpModalOpen(false)} title="Add Staff Record">
        <form onSubmit={handleAddEmployee} className="space-y-3 text-xs">
          <input
            required
            placeholder="Full Name *"
            value={empForm.fullName}
            onChange={e => setEmpForm(s => ({ ...s, fullName: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
          />
          <input
            required
            type="email"
            placeholder="Official Email *"
            value={empForm.email}
            onChange={e => setEmpForm(s => ({ ...s, email: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Role Title *"
              value={empForm.roleTitle}
              onChange={e => setEmpForm(s => ({ ...s, roleTitle: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
            <select
              value={empForm.accessRole}
              onChange={e => setEmpForm(s => ({ ...s, accessRole: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="operations_admin">Operations Admin</option>
              <option value="warehouse_staff">Warehouse Staff</option>
              <option value="agricultural_expert">Agricultural Expert</option>
              <option value="delivery_partner">Delivery Partner</option>
            </select>
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Save Staff Record
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
