import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminService } from './admin.module';
import { RolesGuard } from '../auth/roles.guard';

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
});
