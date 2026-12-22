import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, act } from '@testing-library/react';

const { mockRpc, mockFrom, mockGetSession, mockChannel, mockRemoveChannel, mockChannelHandlers } =
  vi.hoisted(() => {
    const handlers: Array<() => void> = [];
    const ch = {
      on: vi.fn((_ev: unknown, _filter: unknown, cb: () => void) => {
        handlers.push(cb);
        return ch;
      }),
      subscribe: vi.fn(() => ch),
    };
    return {
      mockRpc: vi.fn(),
      mockFrom: vi.fn(),
      mockGetSession: vi.fn(),
      mockChannel: vi.fn(() => ch),
      mockRemoveChannel: vi.fn(),
      mockChannelHandlers: handlers,
    };
  });

vi.mock('../lib/supabase', () => ({
  backendApiUrl: '',
  aiServiceUrl: '',
  isSupabaseConfigured: true,
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
    auth: {
      getSession: mockGetSession,
    },
  },
}));

import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';

describe('Admin Cross-Portal Database Sync Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'admin-uuid-1' } } },
    });
    const singleFn = vi.fn().mockResolvedValue({
      data: { id: 'prod-1', name: 'Organic Tomatoes', is_published: true, is_active: true, approval_status: 'approved' },
      error: null,
    });
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Super Admin', role: 'super_admin', status: 'active' } }),
      single: singleFn,
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ single: singleFn }),
        error: null,
      }),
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

  it('invokes admin_cancel_and_refund_order RPC for authorized cancellation and refund ledger sync', async () => {
    await adminApi.cancelAndRefundOrder(
      'ord-202',
      { reason: 'Damaged crate in transit', issueRefund: true },
      null,
    );

    expect(mockRpc).toHaveBeenCalledWith('admin_cancel_and_refund_order', {
      p_order_id: 'ord-202',
      p_reason: 'Damaged crate in transit',
      p_issue_refund: true,
    });
  });

  it('creates product batches linked to harvest lots and safely deactivates products without deletion', async () => {
    await adminApi.createProductBatch({
      productId: 'prod-1',
      harvestBatchId: 'hb-1',
      farmerId: 'farmer-1',
      grade: 'Grade A',
      packedQuantity: 100,
      unitPrice: 55,
      expiryDate: '2026-12-20',
    });

    expect(mockFrom).toHaveBeenCalledWith('product_batches');

    await adminApi.deactivateProduct('prod-1');
    const updateFn = mockFrom.mock.results.find(
      (_, idx) => mockFrom.mock.calls[idx]?.[0] === 'products',
    )?.value.update;
    expect(updateFn).toHaveBeenCalledWith(
      expect.objectContaining({
        is_active: false,
        is_published: false,
        approval_status: 'archived',
      }),
    );
  });

  it('logs warehouse stock movements into inventory_movements table', async () => {
    await adminApi.logInventoryMovement({
      warehouseId: 'wh-1',
      movementType: 'Inbound Harvest',
      quantityKg: 250,
      batchId: 'B-2026',
    });

    expect(mockFrom).toHaveBeenCalledWith('inventory_movements');
  });

  it('allocates verified farmers to supermarket demands and dispatches farmer notifications', async () => {
    await adminApi.allocateFarmerToDemand({
      requirementItemId: 'req-item-1',
      cropRecordId: 'crop-1',
      farmerId: 'farmer-1',
      farmerProfileId: 'prof-farmer-1',
      productName: 'Desi Organic Tomatoes',
      allocatedQuantityKg: 1500,
      targetHarvestDate: '2026-12-20',
      estimatedDeliveryDate: '2026-12-22',
    });

    expect(mockFrom).toHaveBeenCalledWith('farmer_allocations');
    expect(mockFrom).toHaveBeenCalledWith('buyer_requirement_items');
    expect(mockFrom).toHaveBeenCalledWith('notifications');
  });

  it('invokes admin_set_farmer_marketplace_permission RPC to control supplier status separately from AI assistant', async () => {
    await adminApi.setFarmerMarketplacePermission(
      'farmer-456',
      false,
      'Pause commercial supply; keep AI assistant active',
      null,
    );

    expect(mockRpc).toHaveBeenCalledWith('admin_set_farmer_marketplace_permission', {
      p_farmer_id: 'farmer-456',
      p_enabled: false,
      p_notes: 'Pause commercial supply; keep AI assistant active',
    });
  });

  it('subscribes Admin pages to Supabase Realtime tables and debounces change reloads', () => {
    vi.useFakeTimers();
    mockChannelHandlers.length = 0;
    const onRefresh = vi.fn();

    const Probe = () => {
      useAdminRealtime(['farmers', 'customer_orders'], onRefresh);
      return null;
    };

    const { unmount } = render(<Probe />);
    expect(mockChannel).toHaveBeenCalledWith('pk-admin-rt-farmers|customer_orders');
    expect(mockChannelHandlers.length).toBe(2);

    act(() => {
      mockChannelHandlers[0]();
      mockChannelHandlers[1]();
      vi.advanceTimersByTime(260);
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('seeds starter Pure Krishi catalogue idempotently and skips existing product names', async () => {
    const insertFn = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'products') {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ name: 'Himalayan Golden Shimla Apples' }],
            error: null,
          }),
          insert: insertFn,
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Super Admin', role: 'super_admin' } }),
        insert: vi.fn().mockResolvedValue({ error: null }),
      };
    });

    const result = await adminApi.seedStarterCatalogue([
      {
        name: 'Himalayan Golden Shimla Apples',
        category: 'Fruits',
        price: 160,
        unit: '1 kg (4 pcs)',
        availableQuantity: 190,
      },
      {
        name: 'Certified Organic Heirloom Tomatoes',
        category: 'Vegetables',
        price: 48,
        unit: '1 kg pack',
        availableQuantity: 450,
      },
    ]);

    expect(result).toEqual({ inserted: 1, skipped: 1 });
    expect(insertFn).toHaveBeenCalledWith([
      expect.objectContaining({
        name: 'Certified Organic Heirloom Tomatoes',
        is_published: true,
        is_active: true,
        approval_status: 'approved',
      }),
    ]);
  });

  it('updates customer profile details directly in profiles table with audit log', async () => {
    const updateFn = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { name: 'Old Name', role: 'super_admin' } }),
      update: updateFn,
      insert: vi.fn().mockResolvedValue({ error: null }),
    });

    await adminApi.updateCustomerProfile('cust-123', {
      name: 'Ananya Sharma',
      phone: '+91 98200 44556',
      location: 'Mumbai, Maharashtra',
      organization: 'Household',
      status: 'active',
    });

    expect(updateFn).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Ananya Sharma',
        phone: '+91 98200 44556',
        location: 'Mumbai, Maharashtra',
        organization: 'Household',
        status: 'active',
      }),
    );
  });
});
