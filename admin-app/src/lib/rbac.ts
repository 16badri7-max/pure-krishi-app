import type { AdminModuleKey, AdminRole, AnyPlatformRole, RolePermissionConfig } from '../types/admin';

export const AUTHORIZED_ADMIN_ROLES: readonly AdminRole[] = [
  'super_admin',
  'operations_admin',
  'warehouse_staff',
  'agricultural_expert',
  'delivery_partner',
];

export const ROLE_DISPLAY_NAMES: Record<string, string> = {
  super_admin: 'Super Admin',
  operations_admin: 'Operations Admin',
  warehouse_staff: 'Warehouse Staff',
  agricultural_expert: 'Agricultural Expert',
  expert: 'Agricultural Expert',
  delivery_partner: 'Delivery Partner',
  buyer: 'B2B Buyer',
  farmer: 'Farmer',
  customer: 'Customer',
};

export const ROLE_BADGE_STYLES: Record<string, string> = {
  super_admin: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  operations_admin: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  warehouse_staff: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  agricultural_expert: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  expert: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  delivery_partner: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  farmer: 'bg-lime-100 text-lime-800 border-lime-200 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-800',
  customer: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const DEFAULT_ROLE_MATRIX: RolePermissionConfig[] = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    description: 'Full executive control across all modules, RBAC policies, finance, and system governance.',
    permissions: [
      'dashboard',
      'customers',
      'farmers',
      'farmer_verification',
      'products',
      'orders',
      'warehouses',
      'inventory',
      'experts',
      'finance',
      'ai_analytics',
      'notifications',
      'roles',
      'audit_logs',
      'settings',
    ],
  },
  {
    role: 'operations_admin',
    label: 'Operations Admin',
    description: 'Operational governance across customers, farmers, catalogue publishing, orders, finance, and logs.',
    permissions: [
      'dashboard',
      'customers',
      'farmers',
      'farmer_verification',
      'products',
      'orders',
      'warehouses',
      'inventory',
      'experts',
      'finance',
      'ai_analytics',
      'notifications',
      'roles',
      'audit_logs',
      'settings',
    ],
  },
  {
    role: 'warehouse_staff',
    label: 'Warehouse Staff',
    description: 'Cold-chain warehouse operations, stock submission approvals, inventory adjustments, and packing.',
    permissions: ['dashboard', 'warehouses', 'inventory', 'orders', 'notifications', 'settings'],
  },
  {
    role: 'agricultural_expert',
    label: 'Agricultural Expert',
    description: 'Farmer & farm verification, crop health supervision, quality lab inspections, and AI escalations.',
    permissions: ['dashboard', 'farmers', 'farmer_verification', 'experts', 'ai_analytics', 'notifications', 'settings'],
  },
  {
    role: 'delivery_partner',
    label: 'Delivery Partner',
    description: 'Order dispatch execution, delivery route visibility, and delivery proof updates.',
    permissions: ['dashboard', 'orders', 'warehouses', 'notifications', 'settings'],
  },
];

export const MODULE_METADATA: Record<
  AdminModuleKey,
  { label: string; path: string; section: 'Overview' | 'Marketplace & Supply' | 'Operations & Science' | 'Governance' }
> = {
  dashboard: { label: 'Dashboard & Analytics', path: '/dashboard', section: 'Overview' },
  customers: { label: 'Customers & Feedback', path: '/customers', section: 'Marketplace & Supply' },
  farmers: { label: 'Farmers & Farms', path: '/farmers', section: 'Marketplace & Supply' },
  farmer_verification: { label: 'Farmer Verification', path: '/farmer-verification', section: 'Marketplace & Supply' },
  products: { label: 'Products & Approvals', path: '/products', section: 'Marketplace & Supply' },
  orders: { label: 'Orders & Dispatch', path: '/orders', section: 'Operations & Science' },
  warehouses: { label: 'Warehouses', path: '/warehouses', section: 'Operations & Science' },
  inventory: { label: 'Inventory & Stock', path: '/inventory', section: 'Operations & Science' },
  experts: { label: 'Agricultural Experts', path: '/experts', section: 'Operations & Science' },
  finance: { label: 'Payments & Finance', path: '/finance', section: 'Operations & Science' },
  ai_analytics: { label: 'AI Analytics', path: '/ai-analytics', section: 'Operations & Science' },
  notifications: { label: 'Notifications', path: '/notifications', section: 'Governance' },
  roles: { label: 'Roles & Permissions', path: '/roles', section: 'Governance' },
  audit_logs: { label: 'Audit Logs', path: '/audit-logs', section: 'Governance' },
  settings: { label: 'Profile & Settings', path: '/settings', section: 'Governance' },
};

export function normalizeAdminRole(role?: string | null): AdminRole | null {
  if (!role) return null;
  if (role === 'expert') return 'agricultural_expert';
  if ((AUTHORIZED_ADMIN_ROLES as readonly string[]).includes(role)) {
    return role as AdminRole;
  }
  return null;
}

export function isAuthorizedAdminRole(role?: AnyPlatformRole | string | null): boolean {
  return normalizeAdminRole(role) !== null;
}

export function getRolePermissions(
  role?: AnyPlatformRole | string | null,
  customMatrix?: RolePermissionConfig[],
): AdminModuleKey[] {
  const normalized = normalizeAdminRole(role);
  if (!normalized) return [];
  const matrix = customMatrix && customMatrix.length > 0 ? customMatrix : DEFAULT_ROLE_MATRIX;
  const entry = matrix.find(r => r.role === normalized);
  if (entry) return entry.permissions;
  const fallback = DEFAULT_ROLE_MATRIX.find(r => r.role === normalized);
  return fallback ? fallback.permissions : [];
}

export function hasModulePermission(
  role: AnyPlatformRole | string | null | undefined,
  module: AdminModuleKey,
  customMatrix?: RolePermissionConfig[],
): boolean {
  return getRolePermissions(role, customMatrix).includes(module);
}

export function canPerformAdminAction(
  role: AnyPlatformRole | string | null | undefined,
  action:
    | 'manage_super_admins'
    | 'manage_roles'
    | 'manage_platform_settings'
    | 'approve_products'
    | 'verify_farmers'
    | 'manage_customers'
    | 'update_orders'
    | 'manage_warehouses'
    | 'adjust_inventory'
    | 'resolve_experts'
    | 'record_finance'
    | 'send_broadcast_notifications',
): boolean {
  const r = normalizeAdminRole(role);
  if (!r) return false;
  switch (action) {
    case 'manage_super_admins':
      return r === 'super_admin';
    case 'manage_roles':
    case 'manage_platform_settings':
    case 'approve_products':
    case 'manage_customers':
    case 'record_finance':
    case 'send_broadcast_notifications':
      return r === 'super_admin' || r === 'operations_admin';
    case 'verify_farmers':
    case 'resolve_experts':
      return r === 'super_admin' || r === 'operations_admin' || r === 'agricultural_expert';
    case 'manage_warehouses':
    case 'adjust_inventory':
      return r === 'super_admin' || r === 'operations_admin' || r === 'warehouse_staff';
    case 'update_orders':
      return (
        r === 'super_admin' ||
        r === 'operations_admin' ||
        r === 'warehouse_staff' ||
        r === 'delivery_partner'
      );
  }
}
