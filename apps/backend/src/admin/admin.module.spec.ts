import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminService } from './admin.module';
import { RolesGuard } from '../auth/roles.guard';
import { FarmersService } from '../farmers/farmers.service';
import { OrdersService } from '../orders/orders.service';

describe('Pure Krishi Admin Server-Side RBAC & Service', () => {
  it('denies customer and farmer access on RolesGuard for admin-only routes', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['super_admin', 'operations_admin']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const makeCtx = (role: string) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { userId: 'u1', role } }),
        }),
      }) as any;

    expect(guard.canActivate(makeCtx('super_admin'))).toBe(true);
    expect(guard.canActivate(makeCtx('operations_admin'))).toBe(true);
    expect(() => guard.canActivate(makeCtx('customer'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(makeCtx('farmer'))).toThrow(ForbiddenException);
  });

  it('prevents operations_admin from elevating or modifying super_admin accounts', async () => {
    const mockClient = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { role: 'super_admin', status: 'active' },
            }),
          }),
        }),
      }),
    };
    const mockSupabaseService = {
      getClientForUser: jest.fn().mockReturnValue(mockClient),
    } as any;

    const service = new AdminService(mockSupabaseService);
    await expect(
      service.updateUserRoleAndStatus(
        'target-id',
        { role: 'operations_admin' },
        { userId: 'ops-1', role: 'operations_admin', sbToken: 'tok' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects non-customer status toggle via updateCustomerStatus', async () => {
    const mockClient = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            maybeSingle: jest.fn().mockResolvedValue({
              data: { role: 'super_admin', status: 'active' },
            }),
          }),
        }),
      }),
    };
    const mockSupabaseService = {
      getClientForUser: jest.fn().mockReturnValue(mockClient),
    } as any;

    const service = new AdminService(mockSupabaseService);
    await expect(
      service.updateCustomerStatus('admin-id', 'suspended', {
        userId: 'ops-1',
        role: 'operations_admin',
        sbToken: 'tok',
      }),
    ).rejects.toThrow('Target account is not a customer profile');
  });

  it('throws UnauthorizedException when JwtAuthGuard receives no token and fallback runs', async () => {
    const { JwtAuthGuard } = await import('../auth/jwt-auth.guard');
    const guard = new JwtAuthGuard({ createAnonClient: jest.fn() } as any);
    jest.spyOn(Object.getPrototypeOf(JwtAuthGuard.prototype), 'canActivate').mockRejectedValueOnce(new Error('no jwt'));

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
      }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('enforces permitted order status transitions per admin role and restricts cancel-refund', async () => {
    const rpcMock = jest.fn().mockResolvedValue({ data: { ok: true }, error: null });
    const mockClient = { rpc: rpcMock };
    const mockSupabaseService = {
      getClientForUser: jest.fn().mockReturnValue(mockClient),
    } as any;

    const service = new AdminService(mockSupabaseService);

    // Warehouse staff cannot mark order Delivered or Cancelled
    await expect(
      service.updateCustomerOrderStatus(
        'ord-1',
        { status: 'Delivered' as any },
        { userId: 'wh-1', role: 'warehouse_staff', sbToken: 'tok' },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Delivery partner cannot mark order Packed
    await expect(
      service.updateCustomerOrderStatus(
        'ord-1',
        { status: 'Packed' as any },
        { userId: 'dp-1', role: 'delivery_partner', sbToken: 'tok' },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Warehouse staff can mark order Packed
    await service.updateCustomerOrderStatus(
      'ord-1',
      { status: 'Packed' as any, warehouseId: 'wh-uuid' },
      { userId: 'wh-1', role: 'warehouse_staff', sbToken: 'tok' },
    );
    expect(rpcMock).toHaveBeenCalledWith(
      'admin_update_customer_order_status',
      expect.objectContaining({ p_order_id: 'ord-1', p_status: 'Packed' }),
    );

    // Warehouse staff cannot issue order cancellation/refunds
    await expect(
      service.cancelAndRefundOrder(
        'ord-1',
        { reason: 'Customer request', issueRefund: true },
        { userId: 'wh-1', role: 'warehouse_staff', sbToken: 'tok' },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Operations admin can cancel & refund via atomic DB RPC
    await service.cancelAndRefundOrder(
      'ord-1',
      { reason: 'Spoiled crate', issueRefund: true },
      { userId: 'ops-1', role: 'operations_admin', sbToken: 'tok' },
    );
    expect(rpcMock).toHaveBeenCalledWith(
      'admin_cancel_and_refund_order',
      expect.objectContaining({ p_order_id: 'ord-1', p_issue_refund: true }),
    );
  });

  it('toggles farmer marketplace permission via AdminService without touching AI access', async () => {
    const rpcMock = jest.fn().mockResolvedValue({ data: { marketplace_enabled: false }, error: null });
    const mockSupabaseService = {
      getClientForUser: jest.fn().mockReturnValue({ rpc: rpcMock }),
    } as any;

    const service = new AdminService(mockSupabaseService);
    const res = await service.setFarmerMarketplacePermission(
      'farmer-1',
      { enabled: false, notes: 'Pause supply until harvest verification' },
      { userId: 'adm-1', role: 'operations_admin', sbToken: 'tok' },
    );

    expect(rpcMock).toHaveBeenCalledWith('admin_set_farmer_marketplace_permission', {
      p_farmer_id: 'farmer-1',
      p_enabled: false,
      p_notes: 'Pause supply until harvest verification',
      p_admin_id: 'adm-1',
    });
    expect(res).toEqual({ marketplace_enabled: false });
  });

  it('blocks marketplace allocation when marketplace_enabled=false while still allowing AI/expert reviews', async () => {
    const mockClient = {
      from: jest.fn((table: string) => {
        if (table === 'farmers') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: 'farmer-1', marketplace_enabled: false } }),
              }),
            }),
          };
        }
        if (table === 'expert_reviews') {
          return {
            insert: (payload: any) => ({
              select: () => ({
                single: async () => ({ data: { id: 'rev-1', ...payload }, error: null }),
              }),
            }),
          };
        }
        return {} as any;
      }),
    };
    const farmersService = new FarmersService({
      getClientForUser: jest.fn().mockReturnValue(mockClient),
    } as any);

    await expect(
      farmersService.commitAllocation(
        { requirementItemId: 'item-1', allocatedQuantityKg: 250 },
        'user-f1',
        'tok',
      ),
    ).rejects.toThrow(ForbiddenException);

    const review = await farmersService.submitExpertReview(
      { cropName: 'Tomato', question: 'Leaf curl treatment?' },
      'user-f1',
      'tok',
    );
    expect(review.id).toBe('rev-1');
    expect(review.crop_name).toBe('Tomato');
  });

  it('records customer order cancellation requests and notifies admin', async () => {
    const insertedTables: string[] = [];
    const mockClient = {
      from: jest.fn((table: string) => {
        insertedTables.push(table);
        if (table === 'customer_orders') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'ord-10',
                    order_number: 'PK-ORD-10',
                    customer_id: 'cust-1',
                    customer_name: 'Asha Rao',
                    status: 'Pending',
                    total_amount: 640,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'customer_feedback') {
          return {
            insert: (payload: any) => ({
              select: () => ({
                single: async () => ({ data: { id: 'tkt-1', ...payload }, error: null }),
              }),
            }),
          };
        }
        return {
          insert: async () => ({ error: null }),
        };
      }),
    };
    const ordersService = new OrdersService({
      getClientForUser: jest.fn().mockReturnValue(mockClient),
    } as any);

    const result = await ordersService.requestOrderCancellation(
      'ord-10',
      { reason: 'Changed delivery slot' },
      { userId: 'cust-1', email: 'asha@example.com', sbToken: 'tok' },
    );

    expect(result.feedback_type).toBe('refund_request');
    expect(insertedTables).toEqual(['customer_orders', 'customer_feedback', 'notifications']);
  });

  it('validates checkout payloads and invokes place_customer_order with pending payment security', async () => {
    const rpcMock = jest.fn().mockResolvedValue({
      data: {
        id: 'order-uuid-1',
        order_number: 'ORD-CUST-261223-ABCDEF',
        payment_method: 'netbanking',
        payment_status: 'Pending',
        delivery_slot: 'Tomorrow Evening (04:00 PM - 08:00 PM)',
        total_amount: 540,
      },
      error: null,
    });
    const ordersService = new OrdersService({
      getClientForUser: jest.fn().mockReturnValue({ rpc: rpcMock }),
    } as any);
    const user = { userId: 'cust-1', email: 'asha@example.com', sbToken: 'tok' };

    await expect(ordersService.create({ items: [] }, user)).rejects.toThrow('Order items are required');
    await expect(
      ordersService.create(
        {
          customerPhone: '+91 98200 44556',
          shippingAddress: 'Mumbai 400050',
          paymentMethod: 'crypto',
          items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1 }],
        },
        user,
      ),
    ).rejects.toThrow('Unsupported payment method');

    await expect(
      ordersService.create(
        {
          customerPhone: '   ',
          shippingAddress: 'Mumbai 400050',
          paymentMethod: 'upi',
          items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1 }],
        },
        user,
      ),
    ).rejects.toThrow('Contact phone number is required');

    const created = await ordersService.create(
      {
        customerName: 'Asha Rao',
        customerPhone: '+91 98200 44556',
        shippingAddress: 'Flat 402, Bandra West, Mumbai 400050',
        paymentMethod: 'netbanking',
        deliverySlot: 'Tomorrow Evening (04:00 PM - 08:00 PM)',
        idempotencyKey: 'idem-key-123',
        items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 2 }],
      },
      user,
    );

    expect(rpcMock).toHaveBeenCalledWith('place_customer_order', {
      p_customer_name: 'Asha Rao',
      p_customer_phone: '+91 98200 44556',
      p_shipping_address: 'Flat 402, Bandra West, Mumbai 400050',
      p_payment_method: 'netbanking',
      p_delivery_slot: 'Tomorrow Evening (04:00 PM - 08:00 PM)',
      p_items: [{ product_id: '11111111-1111-4111-8111-111111111111', quantity: 2 }],
      p_idempotency_key: 'idem-key-123',
      p_customer_id: 'cust-1',
    });
    expect(created.payment_status).toBe('Pending');
  });

  it('enforces RBAC on provisionStaffProfile and blocks operations_admin from provisioning super_admin', async () => {
    const rpcMock = jest.fn().mockResolvedValue({
      data: { id: 'uid-staff', email: 'staff@purekrishi.org', role: 'warehouse_staff', status: 'active' },
      error: null,
    });
    const service = new AdminService({
      getClientForUser: jest.fn().mockReturnValue({ rpc: rpcMock }),
    } as any);

    await expect(
      service.provisionStaffProfile(
        { email: 'bad@purekrishi.org', role: 'super_admin' },
        { userId: 'ops-1', role: 'operations_admin', sbToken: 'tok' },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.provisionStaffProfile(
        { email: 'bad@purekrishi.org', role: 'customer' as any },
        { userId: 'sa-1', role: 'super_admin', sbToken: 'tok' },
      ),
    ).rejects.toThrow('Invalid admin role');

    const res = await service.provisionStaffProfile(
      {
        email: '  Staff@PureKrishi.org ',
        role: 'warehouse_staff',
        name: 'Anil Deshmukh',
        department: 'Cold Chain',
      },
      { userId: 'ops-1', role: 'operations_admin', sbToken: 'tok' },
    );

    expect(rpcMock).toHaveBeenCalledWith('admin_provision_staff_profile', {
      p_email: 'staff@purekrishi.org',
      p_role: 'warehouse_staff',
      p_name: 'Anil Deshmukh',
      p_phone: null,
      p_department: 'Cold Chain',
      p_role_title: null,
      p_warehouse_id: null,
    });
    expect(res).toEqual({
      id: 'uid-staff',
      email: 'staff@purekrishi.org',
      role: 'warehouse_staff',
      status: 'active',
    });
  });
});
