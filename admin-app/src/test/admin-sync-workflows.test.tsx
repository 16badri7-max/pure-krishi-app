import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockRpc, mockFrom, mockGetSession } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
  mockGetSession: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  backendApiUrl: '',
  aiServiceUrl: '',
  isSupabaseConfigured: true,
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
    auth: {
      getSession: mockGetSession,
    },
  },
}));

import { adminApi } from '../lib/adminApi';

describe('Admin Cross-Portal Database Sync Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'admin-uuid-1' } } },
    });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Super Admin', role: 'super_admin', status: 'active' } }),
      single: vi.fn().mockResolvedValue({ data: { id: 'prod-1', name: 'Organic Tomatoes', is_published: true, is_active: true, approval_status: 'approved' }, error: null }),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
    };
    mockFrom.mockReturnValue(chain);
    mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('invokes admin_review_product_submission RPC to publish approved farmer product to Customer catalogue', async () => {
    await adminApi.reviewProductSubmission('sub-123', 'approved', {
      adminNotes: 'Quality approved',
      overrideTitle: 'Certified Organic Tomatoes',
      overridePrice: 55,
      overrideQuantity: 200,
    });

    expect(mockRpc).toHaveBeenCalledWith('admin_review_product_submission', {
      p_submission_id: 'sub-123',
      p_decision: 'approved',
      p_admin_notes: 'Quality approved',
      p_override_price: 55,
      p_override_quantity: 200,
      p_override_title: 'Certified Organic Tomatoes',
      p_override_description: null,
    });
  });

  it('invokes admin_verify_farmer RPC to sync verification status with Farmer app', async () => {
    await adminApi.verifyFarmer('farmer-456', 'approved', 'Land & NPOP docs verified', null);

    expect(mockRpc).toHaveBeenCalledWith('admin_verify_farmer', {
      p_farmer_id: 'farmer-456',
      p_decision: 'approved',
      p_notes: 'Land & NPOP docs verified',
    });
  });

  it('invokes admin_approve_stock_submission RPC to synchronize warehouse and product inventory', async () => {
    await adminApi.reviewStockSubmission('stk-789', 'approved', 'Received at Bhiwandi hub');

    expect(mockRpc).toHaveBeenCalledWith('admin_approve_stock_submission', {
      p_submission_id: 'stk-789',
      p_decision: 'approved',
      p_admin_notes: 'Received at Bhiwandi hub',
    });
  });

  it('invokes admin_update_customer_order_status RPC to synchronize order tracking', async () => {
    await adminApi.updateCustomerOrderStatus(
      'ord-101',
      {
        status: 'Out for Delivery',
        warehouseId: 'wh-1',
        deliveryPartnerId: 'dp-1',
        trackingNotes: 'Reefer truck en route',
      },
      null,
    );

    expect(mockRpc).toHaveBeenCalledWith('admin_update_customer_order_status', {
      p_order_id: 'ord-101',
      p_status: 'Out for Delivery',
      p_warehouse_id: 'wh-1',
      p_delivery_partner_id: 'dp-1',
      p_tracking_notes: 'Reefer truck en route',
    });
  });
});
