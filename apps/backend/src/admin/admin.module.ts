import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SupabaseService } from '../supabase/supabase.service';
import {
  AdjustInventoryDto,
  CancelRefundOrderDto,
  CreateProductBatchDto,
  ProvisionStaffProfileDto,
  SetMarketplacePermissionDto,
  UpdateCustomerStatusDto,
  UpdateOrderStatusDto,
  UpdateUserRoleDto,
  VerifyFarmerDto,
} from './admin.dto';

const ALL_ADMIN_ROLES = [
  'super_admin',
  'operations_admin',
  'warehouse_staff',
  'agricultural_expert',
  'expert',
  'delivery_partner',
] as const;

@Injectable()
export class AdminService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private requireClient(sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) {
      throw new ServiceUnavailableException('Supabase connection is not configured on backend.');
    }
    return client;
  }

  private async logAudit(
    sbToken: string | undefined,
    actor: { userId?: string; role?: string; name?: string },
    action: string,
    entityType: string,
    entityId: string,
    oldValues?: Record<string, unknown> | null,
    newValues?: Record<string, unknown> | null,
  ) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) return;
    await client.from('audit_logs').insert({
      user_id: actor.userId || null,
      actor_name: actor.name || 'Admin Operator',
      actor_role: actor.role || 'unknown',
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_values: oldValues || null,
      new_values: newValues || null,
    });
  }

  async getAnalytics(sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) {
      return { source: 'offline-fallback', connected: false };
    }
    const [customers, farmers, products, orders, b2bOrders, submissions, stockSubs, expertReviews, feedback] =
      await Promise.all([
        client.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
        client.from('farmers').select('id, verification_status'),
        client.from('products').select('id, available_quantity, is_published, approval_status'),
        client.from('customer_orders').select('id, total_amount, status, order_date'),
        client.from('purchase_orders').select('id, total_amount, status'),
        client.from('farmer_product_submissions').select('id, status'),
        client.from('stock_submissions').select('id, status'),
        client.from('expert_reviews').select('id, status, confidence_score'),
        client.from('customer_feedback').select('id, status'),
      ]);

    const orderRows = orders.data || [];
    const b2bRows = b2bOrders.data || [];
    const productRows = products.data || [];
    const farmerRows = farmers.data || [];
    const subRows = submissions.data || [];
    const stockRows = stockSubs.data || [];
    const reviewRows = expertReviews.data || [];
    const feedbackRows = feedback.data || [];

    const customerRevenue = orderRows.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const b2bRevenue = b2bRows.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const pendingOrders = orderRows.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled').length;
    const completedOrders = orderRows.filter(o => o.status === 'Delivered').length;
    const lowStockAlerts = productRows.filter(p => Number(p.available_quantity || 0) <= 25).length;

    return {
      source: 'supabase',
      connected: true,
      totalCustomers: customers.count || 0,
      totalFarmers: farmerRows.length,
      pendingFarmers: farmerRows.filter(f => f.verification_status === 'pending' || f.verification_status === 'under_review').length,
      verifiedFarmers: farmerRows.filter(f => f.verification_status === 'approved').length,
      totalProducts: productRows.length,
      publishedProducts: productRows.filter(p => p.is_published && p.approval_status === 'approved').length,
      totalOrders: orderRows.length + b2bRows.length,
      customerOrdersCount: orderRows.length,
      b2bOrdersCount: b2bRows.length,
      totalRevenue: customerRevenue + b2bRevenue,
      customerRevenue,
      b2bRevenue,
      pendingOrders,
      completedOrders,
      lowStockAlerts,
      pendingProductSubmissions: subRows.filter(s => s.status === 'pending' || s.status === 'under_review').length,
      pendingStockSubmissions: stockRows.filter(s => s.status === 'pending').length,
      pendingExpertReviews: reviewRows.filter(r => r.status !== 'Resolved').length,
      openFeedback: feedbackRows.filter(f => f.status === 'open' || f.status === 'in_progress').length,
    };
  }

  async listCustomers(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [profilesRes, ordersRes] = await Promise.all([
      client.from('profiles').select('*').eq('role', 'customer').order('created_at', { ascending: false }),
      client.from('customer_orders').select('id, customer_id, total_amount, status, order_date'),
    ]);
    if (profilesRes.error) throw new BadRequestException(profilesRes.error.message);
    const orders = ordersRes.data || [];
    return (profilesRes.data || []).map(profile => {
      const userOrders = orders.filter(o => o.customer_id === profile.id);
      return {
        ...profile,
        totalOrders: userOrders.length,
        totalSpent: userOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
        lastOrderAt: userOrders[0]?.order_date || null,
      };
    });
  }

  async updateCustomerStatus(id: string, status: 'active' | 'pending' | 'suspended', actor: any) {
    if (!['active', 'pending', 'suspended'].includes(status)) {
      throw new BadRequestException('Invalid customer status');
    }
    const client = this.requireClient(actor.sbToken);
    const { data: prev } = await client.from('profiles').select('status, role').eq('id', id).maybeSingle();
    if (!prev) throw new BadRequestException('Customer profile not found');
    if (prev.role !== 'customer') {
      throw new BadRequestException('Target account is not a customer profile');
    }
    const { data, error } = await client
      .from('profiles')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);

    await this.logAudit(
      actor.sbToken,
      actor,
      'ADMIN_CUSTOMER_STATUS_UPDATED',
      'profiles',
      id,
      { status: prev.status },
      { status },
    );
    return data;
  }

  async listCustomerFeedback(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const { data, error } = await client
      .from('customer_feedback')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async updateCustomerFeedback(id: string, body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.status) payload.status = body.status;
    if (body.priority) payload.priority = body.priority;
    if (body.adminResponse !== undefined) payload.admin_response = body.adminResponse;
    if (body.assignedTo !== undefined) payload.assigned_to = body.assignedTo;
    if (body.status === 'resolved') payload.resolved_at = new Date().toISOString();

    const { data, error } = await client
      .from('customer_feedback')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_FEEDBACK_UPDATED', 'customer_feedback', id, null, payload);
    return data;
  }

  async listFarmersWithDetails(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [farmersRes, farmsRes, cropsRes, batchesRes] = await Promise.all([
      client.from('farmers').select('*').order('created_at', { ascending: false }),
      client.from('farms').select('*'),
      client.from('crops').select('*'),
      client.from('harvest_batches').select('*').order('created_at', { ascending: false }),
    ]);
    if (farmersRes.error) throw new BadRequestException(farmersRes.error.message);
    const farms = farmsRes.data || [];
    const crops = cropsRes.data || [];
    const batches = batchesRes.data || [];

    return (farmersRes.data || []).map(f => ({
      ...f,
      farms: farms.filter(fm => fm.farmer_id === f.id),
      crops: crops.filter(c => c.farmer_id === f.id),
      harvest_batches: batches.filter(b => b.farmer_id === f.id),
    }));
  }

  async verifyFarmer(id: string, body: { decision: string; notes?: string }, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_verify_farmer', {
      p_farmer_id: id,
      p_decision: body.decision,
      p_notes: body.notes || null,
      p_admin_id: actor.userId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async setFarmerMarketplacePermission(
    id: string,
    body: { enabled: boolean; notes?: string },
    actor: any,
  ) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_set_farmer_marketplace_permission', {
      p_farmer_id: id,
      p_enabled: body.enabled,
      p_notes: body.notes || null,
      p_admin_id: actor.userId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async verifyFarm(id: string, verificationStatus: string, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('farms')
      .update({ verification_status: verificationStatus })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_FARM_VERIFICATION_UPDATED', 'farms', id, null, {
      verification_status: verificationStatus,
    });
    return data;
  }

  async listStockSubmissions(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const { data, error } = await client
      .from('stock_submissions')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async approveStockSubmission(id: string, body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_approve_stock_submission', {
      p_submission_id: id,
      p_decision: body.decision,
      p_admin_notes: body.adminNotes || null,
      p_admin_id: actor.userId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async listOrders(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [b2c, b2b, deliveries] = await Promise.all([
      client.from('customer_orders').select('*, customer_order_items(*)').order('order_date', { ascending: false }),
      client.from('purchase_orders').select('*, buyers(business_name, city), purchase_order_items(*)').order('created_at', { ascending: false }),
      client.from('deliveries').select('*').order('created_at', { ascending: false }),
    ]);
    return {
      customerOrders: b2c.data || [],
      purchaseOrders: b2b.data || [],
      deliveries: deliveries.data || [],
    };
  }

  async updateCustomerOrderStatus(id: string, body: UpdateOrderStatusDto, actor: any) {
    if (actor.role === 'warehouse_staff' && !['Confirmed', 'Packed'].includes(body.status)) {
      throw new ForbiddenException('Warehouse staff can only update orders to Confirmed or Packed.');
    }
    if (
      actor.role === 'delivery_partner' &&
      !['Dispatched', 'Out for Delivery', 'Delivered'].includes(body.status)
    ) {
      throw new ForbiddenException(
        'Delivery partners can only update orders to Dispatched, Out for Delivery, or Delivered.',
      );
    }
    if (body.status === 'Cancelled' && !['super_admin', 'operations_admin'].includes(actor.role)) {
      throw new ForbiddenException('Only Super Admin or Operations Admin can cancel orders.');
    }

    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_update_customer_order_status', {
      p_order_id: id,
      p_status: body.status,
      p_warehouse_id: body.warehouseId || null,
      p_delivery_partner_id: body.deliveryPartnerId || null,
      p_tracking_notes: body.trackingNotes || null,
      p_admin_id: actor.userId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async cancelAndRefundOrder(id: string, body: CancelRefundOrderDto, actor: any) {
    if (!['super_admin', 'operations_admin'].includes(actor.role)) {
      throw new ForbiddenException('Only Super Admin or Operations Admin can cancel and refund orders.');
    }
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_cancel_and_refund_order', {
      p_order_id: id,
      p_reason: body.reason,
      p_issue_refund: body.issueRefund !== false,
      p_admin_id: actor.userId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async listProductBatches(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const { data, error } = await client
      .from('product_batches')
      .select('*, products(name), farmers(name)')
      .order('created_at', { ascending: false });
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async createProductBatch(body: CreateProductBatchDto, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('product_batches')
      .insert({
        product_id: body.productId,
        harvest_batch_id: body.harvestBatchId || null,
        farmer_id: body.farmerId || null,
        grade: body.grade,
        packed_quantity: body.packedQuantity,
        unit_price: body.unitPrice,
        expiry_date: body.expiryDate || null,
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_PRODUCT_BATCH_CREATED', 'product_batches', data.id, null, {
      productId: body.productId,
      grade: body.grade,
      packedQuantity: body.packedQuantity,
    });
    return data;
  }

  async listWarehousesAndInventory(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [warehouses, inventory, movements] = await Promise.all([
      client.from('warehouses').select('*').order('created_at', { ascending: false }),
      client.from('warehouse_inventory').select('*').order('last_updated', { ascending: false }),
      client.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    return {
      warehouses: warehouses.data || [],
      inventory: inventory.data || [],
      movements: movements.data || [],
    };
  }

  async createWarehouse(body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('warehouses')
      .insert({
        name: body.name,
        location: body.location,
        city: body.city,
        state: body.state,
        capacity_tonnes: Number(body.capacityTonnes || 0),
        occupied_tonnes: Number(body.occupiedTonnes || 0),
        cold_storage_available: Boolean(body.coldStorageAvailable),
        contact_person: body.contactPerson,
        phone: body.phone,
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_WAREHOUSE_CREATED', 'warehouses', data.id, null, body);
    return data;
  }

  async adjustInventory(id: string, body: { availableQuantityKg: number; reason?: string }, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data: prev } = await client.from('warehouse_inventory').select('*').eq('id', id).maybeSingle();
    if (!prev) throw new BadRequestException('Inventory item not found');

    const nextQty = Math.max(0, Number(body.availableQuantityKg));
    const { data, error } = await client
      .from('warehouse_inventory')
      .update({ available_quantity_kg: nextQty, last_updated: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);

    await client.from('inventory_movements').insert({
      warehouse_id: prev.warehouse_id,
      movement_type: 'Adjustment / Loss',
      quantity_kg: Math.abs(nextQty - Number(prev.available_quantity_kg)),
      batch_id: prev.batch_id,
      created_by: actor.userId || null,
    });

    await this.logAudit(
      actor.sbToken,
      actor,
      'ADMIN_INVENTORY_ADJUSTED',
      'warehouse_inventory',
      id,
      { available_quantity_kg: prev.available_quantity_kg },
      { available_quantity_kg: nextQty, reason: body.reason || 'Admin stock adjustment' },
    );
    return data;
  }

  async listExpertsAndReviews(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [experts, reviews, inspections] = await Promise.all([
      client.from('profiles').select('*').in('role', ['agricultural_expert', 'expert']),
      client.from('expert_reviews').select('*').order('created_at', { ascending: false }),
      client.from('quality_inspections').select('*').order('inspected_at', { ascending: false }),
    ]);
    return {
      experts: experts.data || [],
      reviews: reviews.data || [],
      inspections: inspections.data || [],
    };
  }

  async updateExpertReview(id: string, body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const payload: Record<string, unknown> = {};
    if (body.status) payload.status = body.status;
    if (body.assignedExpertId !== undefined) payload.assigned_expert_id = body.assignedExpertId;
    if (body.expertResponse !== undefined) payload.expert_response = body.expertResponse;
    if (body.status === 'Resolved') payload.resolved_at = new Date().toISOString();

    const { data, error } = await client
      .from('expert_reviews')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'EXPERT_REVIEW_UPDATED', 'expert_reviews', id, null, payload);
    return data;
  }

  async getFinanceOverview(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [payments, expenses] = await Promise.all([
      client.from('payments').select('*').order('recorded_at', { ascending: false }),
      client.from('expenses').select('*').order('expense_date', { ascending: false }),
    ]);
    return {
      payments: payments.data || [],
      expenses: expenses.data || [],
    };
  }

  async recordPayment(body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('payments')
      .insert({
        entity_type: body.entityType,
        entity_id: body.entityId,
        amount: Number(body.amount),
        payment_method: body.paymentMethod || 'NEFT',
        status: body.status || 'Success',
        transaction_ref: body.transactionRef || `TXN-${Date.now()}`,
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_PAYMENT_RECORDED', 'payments', data.id, null, body);
    return data;
  }

  async getAiAnalytics(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [conversations, messages, reviews] = await Promise.all([
      client.from('ai_conversations').select('*').order('created_at', { ascending: false }),
      client.from('ai_messages').select('*').order('created_at', { ascending: false }).limit(200),
      client.from('expert_reviews').select('*').order('created_at', { ascending: false }),
    ]);
    const msgRows = messages.data || [];
    const scored = msgRows.filter(m => m.confidence_score != null);
    const avgConfidence =
      scored.length > 0
        ? scored.reduce((s, m) => s + Number(m.confidence_score), 0) / scored.length
        : 0;
    return {
      totalConversations: (conversations.data || []).length,
      totalMessages: msgRows.length,
      escalatedCount: msgRows.filter(m => m.needs_expert_review).length,
      avgConfidence: Number(avgConfidence.toFixed(1)),
      conversations: conversations.data || [],
      recentMessages: msgRows.slice(0, 50),
      reviews: reviews.data || [],
    };
  }

  async listNotifications(actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async sendNotification(body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('notifications')
      .insert({
        recipient_id: body.recipientId || null,
        recipient_role: body.recipientRole || 'all',
        type: body.type || 'info',
        title: body.title,
        message: body.message,
        link: body.link || null,
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_NOTIFICATION_SENT', 'notifications', data.id, null, body);
    return data;
  }

  async markNotificationRead(id: string, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async listUsersAndRoles(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const [profiles, employees, roles] = await Promise.all([
      client.from('profiles').select('*').order('created_at', { ascending: false }),
      client.from('employees').select('*').order('created_at', { ascending: false }),
      client.from('role_permissions').select('*'),
    ]);
    return {
      profiles: profiles.data || [],
      employees: employees.data || [],
      rolePermissions: roles.data || [],
    };
  }

  async updateUserRoleAndStatus(
    targetUserId: string,
    body: { role?: string; status?: string },
    actor: any,
  ) {
    const client = this.requireClient(actor.sbToken);
    const { data: target } = await client.from('profiles').select('role, status').eq('id', targetUserId).maybeSingle();
    if (!target) throw new BadRequestException('User profile not found');

    if ((body.role === 'super_admin' || target.role === 'super_admin') && actor.role !== 'super_admin') {
      throw new ForbiddenException('Only Super Admin can assign or modify Super Admin accounts');
    }

    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.role) payload.role = body.role;
    if (body.status) payload.status = body.status;

    const { data, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', targetUserId)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_USER_ROLE_UPDATED', 'profiles', targetUserId, target, payload);
    return data;
  }

  async provisionStaffProfile(body: ProvisionStaffProfileDto, actor: any) {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const allowedRoles = [
      'super_admin',
      'operations_admin',
      'warehouse_staff',
      'agricultural_expert',
      'delivery_partner',
    ];
    if (!cleanEmail) {
      throw new BadRequestException('Email is required to provision a staff profile');
    }
    if (!allowedRoles.includes(body.role)) {
      throw new BadRequestException(`Invalid admin role: ${body.role}`);
    }
    if (body.role === 'super_admin' && actor.role !== 'super_admin') {
      throw new ForbiddenException('Only Super Admin can provision Super Admin accounts');
    }

    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client.rpc('admin_provision_staff_profile', {
      p_email: cleanEmail,
      p_role: body.role,
      p_name: body.name?.trim() || null,
      p_phone: body.phone?.trim() || null,
      p_department: body.department?.trim() || 'Operations',
      p_role_title: body.roleTitle?.trim() || null,
      p_warehouse_id: body.warehouseId || null,
    });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getAuditLogs(sbToken?: string, limit = 150) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (!client) return [];
    const { data } = await client
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    return data || [];
  }

  async getSettings(sbToken?: string) {
    const client = this.requireClient(sbToken);
    const { data, error } = await client.from('platform_settings').select('*');
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async updateSettings(key: string, value: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const { data, error } = await client
      .from('platform_settings')
      .upsert({
        key,
        value,
        updated_by: actor.userId || null,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_SETTINGS_UPDATED', 'platform_settings', key, null, { value });
    return data;
  }

  async updateOwnProfile(body: any, actor: any) {
    const client = this.requireClient(actor.sbToken);
    const allowed: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) allowed.name = body.name;
    if (body.phone !== undefined) allowed.phone = body.phone;
    if (body.organization !== undefined) allowed.organization = body.organization;
    if (body.location !== undefined) allowed.location = body.location;
    if (body.avatarUrl !== undefined) allowed.avatar_url = body.avatarUrl;

    const { data, error } = await client
      .from('profiles')
      .update(allowed)
      .eq('id', actor.userId)
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);
    await this.logAudit(actor.sbToken, actor, 'ADMIN_PROFILE_UPDATED', 'profiles', actor.userId, null, allowed);
    return data;
  }
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Roles(...ALL_ADMIN_ROLES)
  @Get('analytics')
  analytics(@Req() req: any) {
    return this.adminService.getAnalytics(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('customers')
  customers(@Req() req: any) {
    return this.adminService.listCustomers(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Patch('customers/:id/status')
  updateCustomerStatus(
    @Param('id') id: string,
    @Body() body: UpdateCustomerStatusDto,
    @Req() req: any,
  ) {
    return this.adminService.updateCustomerStatus(id, body.status, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('feedback')
  feedback(@Req() req: any) {
    return this.adminService.listCustomerFeedback(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Patch('feedback/:id')
  updateFeedback(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.adminService.updateCustomerFeedback(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Get('farmers')
  farmers(@Req() req: any) {
    return this.adminService.listFarmersWithDetails(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Post('farmers/:id/verify')
  verifyFarmer(@Param('id') id: string, @Body() body: VerifyFarmerDto, @Req() req: any) {
    return this.adminService.verifyFarmer(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Patch('farmers/:id/marketplace')
  setFarmerMarketplacePermission(
    @Param('id') id: string,
    @Body() body: SetMarketplacePermissionDto,
    @Req() req: any,
  ) {
    return this.adminService.setFarmerMarketplacePermission(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Patch('farms/:id/verify')
  verifyFarm(@Param('id') id: string, @Body('verificationStatus') verificationStatus: string, @Req() req: any) {
    return this.adminService.verifyFarm(id, verificationStatus, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff')
  @Get('stock-submissions')
  stockSubmissions(@Req() req: any) {
    return this.adminService.listStockSubmissions(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff')
  @Post('stock-submissions/:id/approve')
  approveStock(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.adminService.approveStockSubmission(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner')
  @Get('orders')
  orders(@Req() req: any) {
    return this.adminService.listOrders(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner')
  @Patch('orders/:id/status')
  updateOrderStatus(@Param('id') id: string, @Body() body: UpdateOrderStatusDto, @Req() req: any) {
    return this.adminService.updateCustomerOrderStatus(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('orders/:id/cancel-refund')
  cancelAndRefundOrder(@Param('id') id: string, @Body() body: CancelRefundOrderDto, @Req() req: any) {
    return this.adminService.cancelAndRefundOrder(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff')
  @Get('product-batches')
  productBatches(@Req() req: any) {
    return this.adminService.listProductBatches(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('product-batches')
  createProductBatch(@Body() body: CreateProductBatchDto, @Req() req: any) {
    return this.adminService.createProductBatch(body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner')
  @Get('warehouses')
  warehouses(@Req() req: any) {
    return this.adminService.listWarehousesAndInventory(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('warehouses')
  createWarehouse(@Body() body: any, @Req() req: any) {
    return this.adminService.createWarehouse(body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'warehouse_staff')
  @Patch('inventory/:id')
  adjustInventory(
    @Param('id') id: string,
    @Body() body: AdjustInventoryDto,
    @Req() req: any,
  ) {
    return this.adminService.adjustInventory(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Get('experts')
  experts(@Req() req: any) {
    return this.adminService.listExpertsAndReviews(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Patch('expert-reviews/:id')
  updateExpertReview(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.adminService.updateExpertReview(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('finance')
  finance(@Req() req: any) {
    return this.adminService.getFinanceOverview(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('payments')
  recordPayment(@Body() body: any, @Req() req: any) {
    return this.adminService.recordPayment(body, req.user);
  }

  @Roles('super_admin', 'operations_admin', 'agricultural_expert', 'expert')
  @Get('ai-analytics')
  aiAnalytics(@Req() req: any) {
    return this.adminService.getAiAnalytics(req.user?.sbToken);
  }

  @Roles(...ALL_ADMIN_ROLES)
  @Get('notifications')
  notifications(@Req() req: any) {
    return this.adminService.listNotifications(req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('notifications')
  sendNotification(@Body() body: any, @Req() req: any) {
    return this.adminService.sendNotification(body, req.user);
  }

  @Roles(...ALL_ADMIN_ROLES)
  @Patch('notifications/:id/read')
  markNotificationRead(@Param('id') id: string, @Req() req: any) {
    return this.adminService.markNotificationRead(id, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('users')
  usersAndRoles(@Req() req: any) {
    return this.adminService.listUsersAndRoles(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Patch('users/:id/role')
  updateUserRole(
    @Param('id') id: string,
    @Body() body: UpdateUserRoleDto,
    @Req() req: any,
  ) {
    return this.adminService.updateUserRoleAndStatus(id, body, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Post('users/provision')
  provisionStaffProfile(@Body() body: ProvisionStaffProfileDto, @Req() req: any) {
    return this.adminService.provisionStaffProfile(body, req.user);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('audit-logs')
  auditLogs(@Req() req: any, @Query('limit') limit?: string) {
    return this.adminService.getAuditLogs(req.user?.sbToken, limit ? Number(limit) : 150);
  }

  @Roles('super_admin', 'operations_admin')
  @Get('settings')
  settings(@Req() req: any) {
    return this.adminService.getSettings(req.user?.sbToken);
  }

  @Roles('super_admin', 'operations_admin')
  @Put('settings/:key')
  updateSetting(@Param('key') key: string, @Body('value') value: any, @Req() req: any) {
    return this.adminService.updateSettings(key, value, req.user);
  }

  @Roles(...ALL_ADMIN_ROLES)
  @Patch('profile')
  updateProfile(@Body() body: any, @Req() req: any) {
    return this.adminService.updateOwnProfile(body, req.user);
  }
}

@Module({
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
