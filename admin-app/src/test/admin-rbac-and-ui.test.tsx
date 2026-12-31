import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  canPerformAdminAction,
  getRolePermissions,
  hasModulePermission,
  isAuthorizedAdminRole,
  MODULE_METADATA,
  normalizeAdminRole,
} from '../lib/rbac';
import { ProtectedAdminRoute } from '../components/guards/ProtectedAdminRoute';
import { AdminLogin } from '../components/AdminLogin';
import { AdminLayout } from '../components/layout/AdminLayout';

const mockAuthState = {
  user: null as any,
  accessToken: null as string | null,
  isAuthenticated: false,
  isLoading: false,
  authMode: 'supabase' as const,
  authError: null as string | null,
  clearAuthError: vi.fn(),
  theme: 'light' as const,
  toggleTheme: vi.fn(),
  signIn: vi.fn(),
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
};

vi.mock('../lib/auth', () => ({
  useAdminAuth: () => mockAuthState,
}));

describe('Pure Krishi Admin RBAC & Security Matrix', () => {
  it('authorizes all five required admin roles and denies customer/farmer/buyer', () => {
    expect(isAuthorizedAdminRole('super_admin')).toBe(true);
    expect(isAuthorizedAdminRole('operations_admin')).toBe(true);
    expect(isAuthorizedAdminRole('warehouse_staff')).toBe(true);
    expect(isAuthorizedAdminRole('agricultural_expert')).toBe(true);
    expect(isAuthorizedAdminRole('expert')).toBe(true);
    expect(isAuthorizedAdminRole('delivery_partner')).toBe(true);

    expect(isAuthorizedAdminRole('customer')).toBe(false);
    expect(isAuthorizedAdminRole('farmer')).toBe(false);
    expect(isAuthorizedAdminRole('buyer')).toBe(false);
    expect(normalizeAdminRole('expert')).toBe('agricultural_expert');
  });

  it('grants scoped module permissions per admin role', () => {
    expect(getRolePermissions('super_admin')).toHaveLength(15);

    expect(hasModulePermission('warehouse_staff', 'inventory')).toBe(true);
    expect(hasModulePermission('warehouse_staff', 'warehouses')).toBe(true);
    expect(hasModulePermission('warehouse_staff', 'roles')).toBe(false);
    expect(hasModulePermission('warehouse_staff', 'finance')).toBe(false);

    expect(hasModulePermission('agricultural_expert', 'experts')).toBe(true);
    expect(hasModulePermission('agricultural_expert', 'farmer_verification')).toBe(true);
    expect(hasModulePermission('agricultural_expert', 'ai_analytics')).toBe(true);
    expect(hasModulePermission('agricultural_expert', 'products')).toBe(false);

    expect(hasModulePermission('delivery_partner', 'orders')).toBe(true);
    expect(hasModulePermission('delivery_partner', 'customers')).toBe(false);
  });

  it('restricts super_admin management and platform settings appropriately', () => {
    expect(canPerformAdminAction('super_admin', 'manage_super_admins')).toBe(true);
    expect(canPerformAdminAction('operations_admin', 'manage_super_admins')).toBe(false);
    expect(canPerformAdminAction('operations_admin', 'approve_products')).toBe(true);
    expect(canPerformAdminAction('warehouse_staff', 'adjust_inventory')).toBe(true);
    expect(canPerformAdminAction('warehouse_staff', 'approve_products')).toBe(false);
    expect(canPerformAdminAction('agricultural_expert', 'verify_farmers')).toBe(true);
    expect(canPerformAdminAction('delivery_partner', 'update_orders')).toBe(true);
    expect(canPerformAdminAction('delivery_partner', 'verify_farmers')).toBe(false);
  });

  it('blocks direct route access when role lacks required module permission', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = {
      id: 'u-dp',
      email: 'dp@purekrishi.org',
      name: 'Vikram Singh',
      role: 'delivery_partner',
      status: 'active',
      createdAt: '2026-01-01T00:00:00Z',
    };

    render(
      <MemoryRouter>
        <ProtectedAdminRoute requiredModule="roles">
          <div>Secret Roles Panel</div>
        </ProtectedAdminRoute>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Secret Roles Panel')).not.toBeInTheDocument();
    expect(screen.getByText(/Access Restricted by RBAC Policy/i)).toBeInTheDocument();
  });

  it('renders authorized route children when role permission matches', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = {
      id: 'u-wh',
      email: 'wh@purekrishi.org',
      name: 'Anil Deshmukh',
      role: 'warehouse_staff',
      status: 'active',
      createdAt: '2026-01-01T00:00:00Z',
    };

    render(
      <MemoryRouter>
        <ProtectedAdminRoute requiredModule="inventory">
          <div>Inventory Control Grid</div>
        </ProtectedAdminRoute>
      </MemoryRouter>,
    );

    expect(screen.getByText('Inventory Control Grid')).toBeInTheDocument();
  });

  it('surfaces server authentication errors cleanly on AdminLogin', async () => {
    mockAuthState.isAuthenticated = false;
    mockAuthState.user = null;
    mockAuthState.signIn.mockRejectedValueOnce(
      new Error('Access denied: Role "customer" is not authorized for the Pure Krishi Admin application.'),
    );

    render(<AdminLogin />);

    fireEvent.change(screen.getByLabelText(/Administrator Email/i), {
      target: { value: 'customer@purekrishi.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Admin Portal/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Role "customer" is not authorized/i,
      );
    });
  });

  it('renders collapsible drawers for main headings and sub-hubs with independent scrolling', () => {
    expect(MODULE_METADATA.customers.section).toBe('Customer');
    expect(MODULE_METADATA.orders.section).toBe('Customer');
    expect(MODULE_METADATA.products.section).toBe('Customer');
    expect(MODULE_METADATA.farmers.section).toBe('Farmer');
    expect(MODULE_METADATA.farmer_verification.section).toBe('Farmer');
    expect(MODULE_METADATA.warehouses.section).toBe('Warehouse & Cold Storage');
    expect(MODULE_METADATA.inventory.section).toBe('Warehouse & Cold Storage');
    expect(MODULE_METADATA.finance.section).toBe('Financial');

    mockAuthState.isAuthenticated = true;
    mockAuthState.user = {
      id: 'u-sa',
      email: 'super@purekrishi.org',
      name: 'Super Admin',
      role: 'super_admin',
      status: 'active',
      createdAt: '2026-01-01T00:00:00Z',
    };

    render(
      <MemoryRouter initialEntries={['/customers?tab=orders']}>
        <AdminLayout>
          <div>Hub Body</div>
        </AdminLayout>
      </MemoryRouter>,
    );

    const customerDrawerBtn = screen.getByRole('button', { name: /^Customer$/i });
    const warehouseDrawerBtn = screen.getByRole('button', { name: /^Warehouse & Cold Storage$/i });
    const financialDrawerBtn = screen.getByRole('button', { name: /^Financial$/i });
    const farmerDrawerBtn = screen.getByRole('button', { name: /^Farmer$/i });

    // Only active section ('Customer') is open initially; inactive headings start collapsed
    expect(customerDrawerBtn).toHaveAttribute('aria-expanded', 'true');
    expect(warehouseDrawerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(financialDrawerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(farmerDrawerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Cold Storage')).not.toBeInTheDocument();

    // Open Warehouse & Cold Storage main drawer and its sub-drawer
    fireEvent.click(warehouseDrawerBtn);
    expect(warehouseDrawerBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Inventory & Stock')).toBeInTheDocument();
    expect(screen.queryByText('Cold Storage')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Toggle Warehouses & Cold Storage drawer/i }));
    expect(screen.getByText('Cold Storage')).toBeInTheDocument();

    // Open Financial and Farmer drawers and expand their hub sub-drawers
    fireEvent.click(financialDrawerBtn);
    fireEvent.click(screen.getByRole('button', { name: /Toggle Finance & Ledgers drawer/i }));
    expect(screen.getByText('Farmer Payouts')).toBeInTheDocument();

    fireEvent.click(farmerDrawerBtn);
    fireEvent.click(screen.getByRole('button', { name: /Toggle Farmer Hub \(All\) drawer/i }));
    expect(screen.getByText('Demands & Contracts')).toBeInTheDocument();

    // Verify filter auto-expands matching items across sections
    fireEvent.change(screen.getByPlaceholderText(/Filter modules/i), {
      target: { value: 'Audit Logs' },
    });
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();

    // Verify independent scroll containers and non-overlapping topbar/sidebar geometry
    const sidebarAside = screen.getByRole('complementary', { name: /Admin sidebar navigation/i });
    const sidebarNav = screen.getByTestId('admin-sidebar-scroll');
    const mainScroll = screen.getByTestId('admin-main-scroll');
    expect(sidebarAside.className).toContain('top-16');
    expect(sidebarAside.className).not.toContain('inset-y-0');
    expect(sidebarAside.className).not.toContain('z-50');
    expect(sidebarNav.className).toContain('overflow-y-auto');
    expect(mainScroll.className).toContain('overflow-y-auto');
    expect(screen.getByText(/DEMAND-FIRST/i)).toBeInTheDocument();
  });

  it('displays clear missing-profile authError on AdminLogin when session lacks public.profiles row', () => {
    mockAuthState.isAuthenticated = false;
    mockAuthState.user = null;
    mockAuthState.authError =
      'Access denied: No matching profile found in public.profiles for admin@purekrishi.org (Auth UID: uid-123).';

    render(<AdminLogin />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      /No matching profile found in public\.profiles/i,
    );
    mockAuthState.authError = null;
  });
});
