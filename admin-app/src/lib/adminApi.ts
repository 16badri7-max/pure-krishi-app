import { aiServiceUrl, backendApiUrl, supabase } from './supabase';
import type {
  AdminModuleKey,
  AdminNotification,
  AdminUserProfile,
  AiConversation,
  AiMessage,
  AuditLogRecord,
  BuyerRequirementRecord,
  CropRecord,
  CustomerFeedback,
  CustomerOrder,
  CustomerOrderItem,
  CustomerRecord,
  DeliveryRecord,
  EmployeeRecord,
  ExpenseRecord,
  ExpertReviewCase,
  FarmerAllocationRecord,
  FarmerProductSubmission,
  FarmerRecord,
  FarmRecord,
  HarvestBatch,
  InventoryMovement,
  PaymentRecord,
  PlatformSettingsMap,
  ProductBatchRecord,
  ProductCategory,
  ProductRecord,
  PurchaseOrder,
  QualityInspection,
  RolePermissionConfig,
  SidebarLiveBadges,
  StockSubmission,
  SupplyAgreementRecord,
  WarehouseInventoryItem,
  WarehouseRecord,
} from '../types/admin';

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

async function callBackendJson<T>(path: string, token: string | null, init?: RequestInit): Promise<T | null> {
  if (!backendApiUrl || !token) return null;
  const res = await fetch(`${backendApiUrl}/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(errText || `Backend error (${res.status})`);
  }
  return (await res.json()) as T;
}

async function writeAuditLog(
  action: string,
  entityType: string,
  entityId: string,
  oldValues?: Record<string, unknown> | null,
  newValues?: Record<string, unknown> | null,
) {
  if (!supabase) return;
  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id || null;
  let actorName = 'Admin Operator';
  let actorRole = 'operations_admin';
  if (uid) {
    const { data: prof } = await supabase.from('profiles').select('name, role').eq('id', uid).maybeSingle();
    if (prof) {
      actorName = String(prof.name || actorName);
      actorRole = String(prof.role || actorRole);
    }
  }
  await supabase.from('audit_logs').insert({
    user_id: uid,
    actor_name: actorName,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: entityId,
    old_values: oldValues || null,
    new_values: newValues || null,
  });
}

function mapProduct(row: Record<string, unknown>): ProductRecord {
  return {
    id: String(row.id),
    categoryId: row.category_id ? String(row.category_id) : undefined,
    name: String(row.name || ''),
    category: String(row.category || 'Vegetables'),
    price: Number(row.price ?? 0),
    sellingPrice: Number(row.selling_price ?? row.price ?? 0),
    mrp: row.mrp != null ? Number(row.mrp) : undefined,
    unit: String(row.unit || 'kg'),
    availableQuantity: Number(row.available_quantity ?? 0),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    description: row.description ? String(row.description) : undefined,
    nutritionalBenefits: Array.isArray(row.nutritional_benefits) ? (row.nutritional_benefits as string[]) : [],
    farmerId: row.farmer_id ? String(row.farmer_id) : undefined,
    farmId: row.farm_id ? String(row.farm_id) : undefined,
    farmerName: row.farmer_name ? String(row.farmer_name) : undefined,
    farmerLocation: row.farmer_location ? String(row.farmer_location) : undefined,
    farmName: row.farm_name ? String(row.farm_name) : undefined,
    harvestBatchId: row.harvest_batch_id ? String(row.harvest_batch_id) : undefined,
    verificationBadge: row.verification_badge ? String(row.verification_badge) : undefined,
    approvalStatus: (row.approval_status as ProductRecord['approvalStatus']) || 'approved',
    isPublished: row.is_published !== false,
    isActive: row.is_active !== false,
    isLockedForCustomers: Boolean(row.is_locked_for_customers),
    lockedByBuyerName: row.locked_by_buyer_name ? String(row.locked_by_buyer_name) : undefined,
    lockedReason: row.locked_reason ? String(row.locked_reason) : undefined,
    lowStockThreshold: Number(row.low_stock_threshold ?? 25),
    approvedBy: row.approved_by ? String(row.approved_by) : undefined,
    approvedAt: row.approved_at ? String(row.approved_at) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSubmission(row: Record<string, unknown>): FarmerProductSubmission {
  return {
    id: String(row.id),
    farmerId: row.farmer_id ? String(row.farmer_id) : undefined,
    farmId: row.farm_id ? String(row.farm_id) : undefined,
    submittedBy: row.submitted_by ? String(row.submitted_by) : undefined,
    farmerName: String(row.farmer_name || 'Farmer'),
    submissionType: (row.submission_type as FarmerProductSubmission['submissionType']) || 'new_product',
    targetProductId: row.target_product_id ? String(row.target_product_id) : undefined,
    productName: String(row.product_name || ''),
    category: String(row.category || 'Vegetables'),
    description: row.description ? String(row.description) : undefined,
    images: Array.isArray(row.images) ? (row.images as string[]) : [],
    proposedPrice: Number(row.proposed_price ?? 0),
    unit: String(row.unit || 'kg'),
    proposedQuantity: Number(row.proposed_quantity ?? 0),
    harvestDate: row.harvest_date ? String(row.harvest_date) : undefined,
    organicCertified: row.organic_certified !== false,
    farmingNotes: row.farming_notes ? String(row.farming_notes) : undefined,
    status: (row.status as FarmerProductSubmission['status']) || 'pending',
    adminNotes: row.admin_notes ? String(row.admin_notes) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    createdProductId: row.created_product_id ? String(row.created_product_id) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapCustomerOrder(row: Record<string, unknown>): CustomerOrder {
  const rawItems = Array.isArray(row.customer_order_items)
    ? (row.customer_order_items as Array<Record<string, unknown>>)
    : [];
  const items: CustomerOrderItem[] = rawItems.map(it => ({
    id: String(it.id),
    orderId: String(it.order_id || row.id),
    productId: it.product_id ? String(it.product_id) : undefined,
    productName: String(it.product_name || ''),
    unitPrice: Number(it.unit_price ?? 0),
    quantity: Number(it.quantity ?? 1),
    totalPrice: Number(it.total_price ?? 0),
    farmerId: it.farmer_id ? String(it.farmer_id) : undefined,
    farmerName: it.farmer_name ? String(it.farmer_name) : undefined,
  }));

  return {
    id: String(row.id),
    orderNumber: row.order_number ? String(row.order_number) : undefined,
    customerId: row.customer_id ? String(row.customer_id) : undefined,
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    shippingAddress: String(row.shipping_address || ''),
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    status: (row.status as CustomerOrder['status']) || 'Order Placed',
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    paymentStatus: row.payment_status ? String(row.payment_status) : undefined,
    deliverySlot: row.delivery_slot ? String(row.delivery_slot) : undefined,
    warehouseId: row.warehouse_id ? String(row.warehouse_id) : undefined,
    deliveryPartnerId: row.delivery_partner_id ? String(row.delivery_partner_id) : undefined,
    assignedFarmerId: row.assigned_farmer_id ? String(row.assigned_farmer_id) : undefined,
    trackingNotes: row.tracking_notes ? String(row.tracking_notes) : undefined,
    orderDate: String(row.order_date || new Date().toISOString()),
    estimatedDelivery: row.estimated_delivery ? String(row.estimated_delivery) : undefined,
    items,
  };
}

export const adminApi = {
  async checkSupabaseConnectivity(): Promise<{
    connected: boolean;
    latencyMs: number;
    tablesReachable: string[];
    missingMigrations: string[];
    error?: string;
  }> {
    const start = performance.now();
    if (!supabase) {
      return {
        connected: false,
        latencyMs: 0,
        tablesReachable: [],
        missingMigrations: [],
        error: 'Supabase environment variables are not configured.',
      };
    }

    const coreTables = ['products', 'profiles', 'farmers', 'warehouses', 'customer_orders'];
    const migrationTables = ['customer_feedback', 'role_permissions'];
    const tablesReachable: string[] = [];
    const missingMigrations: string[] = [];

    try {
      const checks = await Promise.all(
        [...coreTables, ...migrationTables].map(async tbl => {
          const { error } = await supabase!.from(tbl).select('id', { head: true, count: 'exact' });
          return { tbl, error };
        }),
      );
      for (const { tbl, error } of checks) {
        if (!error) {
          tablesReachable.push(tbl);
        } else if (migrationTables.includes(tbl)) {
          missingMigrations.push(tbl);
        }
      }
      return {
        connected: tablesReachable.length > 0,
        latencyMs: Math.round(performance.now() - start),
        tablesReachable,
        missingMigrations,
        error: tablesReachable.length === 0 ? checks[0]?.error?.message : undefined,
      };
    } catch (err) {
      return {
        connected: false,
        latencyMs: Math.round(performance.now() - start),
        tablesReachable,
        missingMigrations,
        error: err instanceof Error ? err.message : 'Unable to reach Supabase',
      };
    }
  },

  // ── 1. DASHBOARD & ANALYTICS ───────────────────────────────────────────────
  async fetchDashboardBundle() {
    const sb = requireSupabase();
    const [
      customersRes,
      farmersRes,
      productsRes,
      ordersRes,
      b2bRes,
      subRes,
      stockRes,
      expertRes,
      feedbackRes,
      paymentsRes,
      warehousesRes,
      auditRes,
    ] = await Promise.all([
      sb.from('profiles').select('id, status').eq('role', 'customer'),
      sb.from('farmers').select('id, name, district, state, verification_status, account_status, created_at'),
      sb.from('products').select('*').order('created_at', { ascending: false }),
      sb.from('customer_orders').select('*, customer_order_items(*)').order('order_date', { ascending: false }),
      sb.from('purchase_orders').select('id, total_amount, status, order_date'),
      sb.from('farmer_product_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('stock_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('expert_reviews').select('*').order('created_at', { ascending: false }),
      sb.from('customer_feedback').select('*').order('created_at', { ascending: false }),
      sb.from('payments').select('*').order('recorded_at', { ascending: false }).limit(50),
      sb.from('warehouses').select('id, name, city, capacity_tonnes, occupied_tonnes'),
      sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(15),
    ]);

    const customers = customersRes.data || [];
    const farmers = (farmersRes.data || []) as Array<Record<string, unknown>>;
    const products = (productsRes.data || []).map(r => mapProduct(r as Record<string, unknown>));
    const orders = (ordersRes.data || []).map(r => mapCustomerOrder(r as Record<string, unknown>));
    const b2bOrders = b2bRes.data || [];
    const submissions = (subRes.data || []).map(r => mapSubmission(r as Record<string, unknown>));
    const stockSubmissions = (stockRes.data || []) as Array<Record<string, unknown>>;
    const expertReviews = (expertRes.data || []) as Array<Record<string, unknown>>;
    const feedback = (feedbackRes.data || []) as Array<Record<string, unknown>>;
    const payments = (paymentsRes.data || []) as Array<Record<string, unknown>>;
    const warehouses = (warehousesRes.data || []) as Array<Record<string, unknown>>;
    const auditLogs = (auditRes.data || []) as Array<Record<string, unknown>>;

    return {
      customersCount: customers.length,
      activeCustomersCount: customers.filter(c => c.status === 'active').length,
      farmersCount: farmers.length,
      pendingFarmers: farmers.filter(f => f.verification_status === 'pending' || f.verification_status === 'under_review'),
      warehousesCount: warehouses.length,
      totalWarehouseCapacityTonnes: warehouses.reduce((s, w) => s + Number(w.capacity_tonnes || 0), 0),
      products,
      orders,
      b2bOrdersCount: b2bOrders.length,
      b2bRevenue: b2bOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0),
      submissions,
      pendingStockCount: stockSubmissions.filter(s => s.status === 'pending').length,
      pendingExpertsCount: expertReviews.filter(r => r.status !== 'Resolved').length,
      openComplaintsCount: feedback.filter(f => f.status === 'open' || f.status === 'in_progress').length,
      totalPaymentsVolume: payments
        .filter(p => p.status === 'Success' && p.entity_type !== 'Farmer Disbursement' && p.entity_type !== 'Customer Refund')
        .reduce((s, p) => s + Number(p.amount || 0), 0),
      recentTransactions: payments.slice(0, 8).map(p => ({
        id: String(p.id),
        entityType: p.entity_type as PaymentRecord['entityType'],
        entityId: String(p.entity_id),
        amount: Number(p.amount ?? 0),
        paymentMethod: String(p.payment_method),
        status: p.status as PaymentRecord['status'],
        transactionRef: String(p.transaction_ref),
        recordedAt: String(p.recorded_at),
      })),
      recentActivity: auditLogs.map(a => ({
        id: String(a.id),
        actorName: a.actor_name ? String(a.actor_name) : 'System',
        actorRole: a.actor_role ? String(a.actor_role) : 'system',
        action: String(a.action),
        entityType: String(a.entity_type),
        entityId: String(a.entity_id),
        createdAt: String(a.created_at),
      })),
    };
  },

  // ── 2. CUSTOMERS & FEEDBACK ────────────────────────────────────────────────
  async fetchCustomersAndOrders(): Promise<{ customers: CustomerRecord[]; orders: CustomerOrder[] }> {
    const sb = requireSupabase();
    const [profilesRes, ordersRes] = await Promise.all([
      sb.from('profiles').select('*').eq('role', 'customer').order('created_at', { ascending: false }),
      sb.from('customer_orders').select('*, customer_order_items(*)').order('order_date', { ascending: false }),
    ]);
    if (profilesRes.error) throw new Error(profilesRes.error.message);
    if (ordersRes.error) throw new Error(ordersRes.error.message);

    const orders = (ordersRes.data || []).map(r => mapCustomerOrder(r as Record<string, unknown>));
    const customers: CustomerRecord[] = (profilesRes.data || []).map(row => {
      const myOrders = orders.filter(o => o.customerId === row.id);
      return {
        id: String(row.id),
        email: String(row.email),
        name: String(row.name),
        phone: row.phone ? String(row.phone) : undefined,
        avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
        organization: row.organization ? String(row.organization) : undefined,
        location: row.location ? String(row.location) : undefined,
        role: row.role,
        status: row.status,
        createdAt: String(row.created_at),
        totalOrders: myOrders.length,
        totalSpent: myOrders.reduce((sum, o) => sum + o.totalAmount, 0),
        lastOrderAt: myOrders[0]?.orderDate || null,
      };
    });

    return { customers, orders };
  },

  async updateCustomerAccountStatus(
    customerId: string,
    status: 'active' | 'pending' | 'suspended',
    token: string | null,
  ) {
    const viaBackend = await callBackendJson(`/admin/customers/${customerId}/status`, token, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }).catch(() => null);
    if (viaBackend) return;

    const sb = requireSupabase();
    const { data: prev } = await sb.from('profiles').select('status').eq('id', customerId).maybeSingle();
    const { error } = await sb
      .from('profiles')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', customerId)
      .eq('role', 'customer');
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_CUSTOMER_STATUS_UPDATED', 'profiles', customerId, prev, { status });
  },

  async updateCustomerProfile(
    customerId: string,
    updates: {
      name: string;
      phone?: string;
      location?: string;
      organization?: string;
      status?: 'active' | 'pending' | 'suspended';
    },
  ) {
    const sb = requireSupabase();
    const { data: prev } = await sb
      .from('profiles')
      .select('name, phone, location, organization, status')
      .eq('id', customerId)
      .maybeSingle();

    const payload: Record<string, unknown> = {
      name: updates.name.trim(),
      phone: updates.phone?.trim() || null,
      location: updates.location?.trim() || null,
      organization: updates.organization?.trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (updates.status) payload.status = updates.status;

    const { error } = await sb
      .from('profiles')
      .update(payload)
      .eq('id', customerId)
      .eq('role', 'customer');
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_CUSTOMER_PROFILE_UPDATED', 'profiles', customerId, prev, payload);
  },

  async fetchCustomerFeedback(): Promise<CustomerFeedback[]> {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('customer_feedback')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map(r => ({
      id: String(r.id),
      customerId: r.customer_id ? String(r.customer_id) : undefined,
      customerName: String(r.customer_name || ''),
      customerEmail: r.customer_email ? String(r.customer_email) : undefined,
      customerPhone: r.customer_phone ? String(r.customer_phone) : undefined,
      orderId: r.order_id ? String(r.order_id) : undefined,
      productId: r.product_id ? String(r.product_id) : undefined,
      feedbackType: r.feedback_type,
      rating: r.rating != null ? Number(r.rating) : undefined,
      subject: String(r.subject || ''),
      message: String(r.message || ''),
      status: r.status,
      priority: r.priority,
      adminResponse: r.admin_response ? String(r.admin_response) : undefined,
      assignedTo: r.assigned_to ? String(r.assigned_to) : undefined,
      resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
      createdAt: String(r.created_at),
    }));
  },

  async updateCustomerFeedback(
    feedbackId: string,
    payload: { status?: CustomerFeedback['status']; priority?: CustomerFeedback['priority']; adminResponse?: string },
  ) {
    const sb = requireSupabase();
    const updateBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (payload.status) updateBody.status = payload.status;
    if (payload.priority) updateBody.priority = payload.priority;
    if (payload.adminResponse !== undefined) updateBody.admin_response = payload.adminResponse;
    if (payload.status === 'resolved') updateBody.resolved_at = new Date().toISOString();

    const { error } = await sb.from('customer_feedback').update(updateBody).eq('id', feedbackId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_FEEDBACK_UPDATED', 'customer_feedback', feedbackId, null, updateBody);
  },

  // ── 3 & 4. FARMER MANAGEMENT & VERIFICATION ────────────────────────────────
  async fetchFarmersPortfolio(): Promise<{
    farmers: FarmerRecord[];
    farms: FarmRecord[];
    crops: CropRecord[];
    batches: HarvestBatch[];
    farmerOrderItems: CustomerOrderItem[];
    farmerPayments: PaymentRecord[];
  }> {
    const sb = requireSupabase();
    const [farmersRes, farmsRes, cropsRes, batchesRes, orderItemsRes, paymentsRes] = await Promise.all([
      sb.from('farmers').select('*').order('created_at', { ascending: false }),
      sb.from('farms').select('*').order('created_at', { ascending: false }),
      sb.from('crops').select('*').order('created_at', { ascending: false }),
      sb.from('harvest_batches').select('*').order('created_at', { ascending: false }),
      sb.from('customer_order_items').select('*'),
      sb.from('payments').select('*').eq('entity_type', 'Farmer Disbursement').order('recorded_at', { ascending: false }),
    ]);

    if (farmersRes.error) throw new Error(farmersRes.error.message);

    const farms: FarmRecord[] = (farmsRes.data || []).map(f => ({
      id: String(f.id),
      farmerId: String(f.farmer_id),
      farmName: String(f.farm_name),
      village: String(f.village),
      district: String(f.district),
      state: String(f.state),
      totalLandAreaAcres: Number(f.total_land_area_acres ?? 0),
      cultivatedAreaAcres: Number(f.cultivated_area_acres ?? 0),
      ownershipType: String(f.ownership_type),
      waterSource: String(f.water_source),
      farmingPractice: String(f.farming_practice),
      soilType: String(f.soil_type),
      soilPh: f.soil_ph != null ? Number(f.soil_ph) : undefined,
      organicCarbonPercentage: f.organic_carbon_percentage != null ? Number(f.organic_carbon_percentage) : undefined,
      soilTestLab: f.soil_test_lab ? String(f.soil_test_lab) : undefined,
      soilTestDate: f.soil_test_date ? String(f.soil_test_date) : undefined,
      soilNpkSummary: f.soil_npk_summary ? String(f.soil_npk_summary) : undefined,
      soilTestNotes: f.soil_test_notes ? String(f.soil_test_notes) : undefined,
      verificationStatus: f.verification_status || 'Pending Verification',
      latitude: Number(f.latitude ?? 0),
      longitude: Number(f.longitude ?? 0),
      photos: Array.isArray(f.photos) ? f.photos : [],
      createdAt: String(f.created_at),
    }));

    const crops: CropRecord[] = (cropsRes.data || []).map(c => ({
      id: String(c.id),
      farmId: String(c.farm_id),
      farmerId: String(c.farmer_id),
      cropName: String(c.crop_name),
      variety: String(c.variety),
      category: String(c.category),
      cultivatedAcres: Number(c.cultivated_acres ?? 0),
      sowingDate: String(c.sowing_date),
      expectedHarvestDate: String(c.expected_harvest_date),
      expectedYieldKg: Number(c.expected_yield_kg ?? 0),
      actualHarvestKg: c.actual_harvest_kg != null ? Number(c.actual_harvest_kg) : undefined,
      growthStage: String(c.growth_stage),
      allocatedToDemandKg: Number(c.allocated_to_demand_kg ?? 0),
      surplusKg: Number(c.surplus_kg ?? 0),
      healthStatus: c.health_status || 'Good',
    }));

    const batches: HarvestBatch[] = (batchesRes.data || []).map(b => ({
      id: String(b.id),
      farmerId: String(b.farmer_id),
      farmId: String(b.farm_id),
      cropName: String(b.crop_name),
      harvestDate: String(b.harvest_date),
      harvestQuantity: Number(b.harvest_quantity ?? 0),
      unit: String(b.unit || 'kg'),
      expectedGrade: String(b.expected_grade),
      storageRequirements: b.storage_requirements ? String(b.storage_requirements) : undefined,
      photos: Array.isArray(b.photos) ? b.photos : [],
      assignedWarehouseId: b.assigned_warehouse_id ? String(b.assigned_warehouse_id) : undefined,
      status: b.status || 'Harvested',
      createdAt: String(b.created_at),
    }));

    const farmers: FarmerRecord[] = (farmersRes.data || []).map(r => ({
      id: String(r.id),
      profileId: r.profile_id ? String(r.profile_id) : undefined,
      name: String(r.name),
      phone: String(r.phone),
      email: r.email ? String(r.email) : undefined,
      village: String(r.village),
      district: String(r.district),
      state: String(r.state),
      totalAcres: Number(r.total_acres ?? 0),
      farmingPractices: String(r.farming_practices),
      mainCrops: Array.isArray(r.main_crops) ? r.main_crops : [],
      totalEarnings: Number(r.total_earnings ?? 0),
      pendingPayment: Number(r.pending_payment ?? 0),
      verificationStatus: r.verification_status || 'pending',
      accountStatus: r.account_status || 'active',
      verificationNotes: r.verification_notes ? String(r.verification_notes) : undefined,
      verifiedBy: r.verified_by ? String(r.verified_by) : undefined,
      verifiedAt: r.verified_at ? String(r.verified_at) : undefined,
      kycDocumentUrl: r.kyc_document_url ? String(r.kyc_document_url) : undefined,
      marketplaceEnabled: r.marketplace_enabled !== false,
      aiAssistantEnabled: r.ai_assistant_enabled !== false,
      createdAt: String(r.created_at),
      farms: farms.filter(f => f.farmerId === r.id),
      crops: crops.filter(c => c.farmerId === r.id),
      harvestBatches: batches.filter(b => b.farmerId === r.id),
    }));

    const farmerOrderItems: CustomerOrderItem[] = (orderItemsRes.data || []).map(it => ({
      id: String(it.id),
      orderId: String(it.order_id),
      productId: it.product_id ? String(it.product_id) : undefined,
      productName: String(it.product_name),
      unitPrice: Number(it.unit_price ?? 0),
      quantity: Number(it.quantity ?? 1),
      totalPrice: Number(it.total_price ?? 0),
      farmerId: it.farmer_id ? String(it.farmer_id) : undefined,
      farmerName: it.farmer_name ? String(it.farmer_name) : undefined,
    }));

    const farmerPayments: PaymentRecord[] = (paymentsRes.data || []).map(p => ({
      id: String(p.id),
      entityType: p.entity_type,
      entityId: String(p.entity_id),
      amount: Number(p.amount ?? 0),
      paymentMethod: String(p.payment_method),
      status: p.status,
      transactionRef: String(p.transaction_ref),
      recordedAt: String(p.recorded_at),
    }));

    return { farmers, farms, crops, batches, farmerOrderItems, farmerPayments };
  },

  async verifyFarmer(
    farmerId: string,
    decision: 'approved' | 'rejected' | 'under_review' | 'pending',
    notes: string,
    token: string | null,
  ) {
    const viaBackend = await callBackendJson(`/admin/farmers/${farmerId}/verify`, token, {
      method: 'POST',
      body: JSON.stringify({ decision, notes }),
    }).catch(() => null);
    if (viaBackend) return viaBackend;

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_verify_farmer', {
      p_farmer_id: farmerId,
      p_decision: decision,
      p_notes: notes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async setFarmerMarketplacePermission(
    farmerId: string,
    enabled: boolean,
    notes: string,
    token: string | null,
  ) {
    const viaBackend = await callBackendJson(`/admin/farmers/${farmerId}/marketplace`, token, {
      method: 'PATCH',
      body: JSON.stringify({ enabled, notes }),
    }).catch(() => null);
    if (viaBackend) return viaBackend;

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_set_farmer_marketplace_permission', {
      p_farmer_id: farmerId,
      p_enabled: enabled,
      p_notes: notes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async updateFarmVerification(
    farmId: string,
    verificationStatus: FarmRecord['verificationStatus'],
  ) {
    const sb = requireSupabase();
    const { error } = await sb
      .from('farms')
      .update({ verification_status: verificationStatus })
      .eq('id', farmId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_FARM_VERIFICATION_UPDATED', 'farms', farmId, null, { verificationStatus });
  },

  async fetchFarmerDemandsAndContracts(): Promise<{
    requirements: BuyerRequirementRecord[];
    allocations: FarmerAllocationRecord[];
    agreements: SupplyAgreementRecord[];
    buyers: Array<{ id: string; businessName: string; city: string }>;
  }> {
    const sb = requireSupabase();
    const [reqRes, allocRes, agrRes, buyRes] = await Promise.all([
      sb
        .from('buyer_requirements')
        .select('*, buyers(business_name), buyer_requirement_items(*)')
        .order('created_at', { ascending: false }),
      sb
        .from('farmer_allocations')
        .select('*, farmers(name), buyer_requirement_items(product_name)')
        .order('created_at', { ascending: false }),
      sb
        .from('supply_agreements')
        .select('*, buyers(business_name)')
        .order('created_at', { ascending: false }),
      sb.from('buyers').select('id, business_name, city').order('business_name', { ascending: true }),
    ]);

    const requirements: BuyerRequirementRecord[] = (reqRes.data || []).map((r: Record<string, unknown>) => {
      const buyer = r.buyers as Record<string, unknown> | null;
      const rawItems = Array.isArray(r.buyer_requirement_items)
        ? (r.buyer_requirement_items as Array<Record<string, unknown>>)
        : [];
      return {
        id: String(r.id),
        buyerId: String(r.buyer_id),
        buyerName: buyer?.business_name ? String(buyer.business_name) : 'Supermarket Buyer',
        deliveryLocation: String(r.delivery_location || ''),
        additionalInstructions: r.additional_instructions ? String(r.additional_instructions) : undefined,
        status: (r.status as BuyerRequirementRecord['status']) || 'Submitted',
        submittedAt: String(r.submitted_at || r.created_at || new Date().toISOString()),
        items: rawItems.map(it => ({
          id: String(it.id),
          requirementId: String(it.requirement_id || r.id),
          productName: String(it.product_name || ''),
          category: String(it.category || 'Vegetables'),
          requiredQuantity: Number(it.required_quantity ?? 0),
          unit: String(it.unit || 'kg'),
          frequency: String(it.frequency || 'Weekly'),
          expectedPriceRange: it.expected_price_range ? String(it.expected_price_range) : undefined,
          qualityGrade: String(it.quality_grade || 'Grade A'),
          organicRequirement: String(it.organic_requirement || 'NPOP Certified'),
          requiredDeliveryDate: String(it.required_delivery_date || ''),
          allocatedFarmerQuantity: Number(it.allocated_farmer_quantity ?? 0),
          status: (it.status as BuyerRequirementRecord['items'][number]['status']) || 'Pending',
        })),
      };
    });

    const allocations: FarmerAllocationRecord[] = (allocRes.data || []).map((a: Record<string, unknown>) => {
      const f = a.farmers as Record<string, unknown> | null;
      const item = a.buyer_requirement_items as Record<string, unknown> | null;
      return {
        id: String(a.id),
        requirementItemId: a.requirement_item_id ? String(a.requirement_item_id) : undefined,
        cropRecordId: a.crop_record_id ? String(a.crop_record_id) : undefined,
        farmerId: String(a.farmer_id),
        farmerName: f?.name ? String(f.name) : undefined,
        productName: item?.product_name ? String(item.product_name) : undefined,
        allocatedQuantityKg: Number(a.allocated_quantity_kg ?? 0),
        targetHarvestDate: String(a.target_harvest_date || ''),
        estimatedDeliveryDate: String(a.estimated_delivery_date || ''),
        status: (a.status as FarmerAllocationRecord['status']) || 'Proposed',
        createdAt: String(a.created_at || new Date().toISOString()),
      };
    });

    const agreements: SupplyAgreementRecord[] = (agrRes.data || []).map((ag: Record<string, unknown>) => {
      const buyer = ag.buyers as Record<string, unknown> | null;
      return {
        id: String(ag.id),
        buyerId: String(ag.buyer_id),
        buyerName: buyer?.business_name ? String(buyer.business_name) : 'Retail Partner',
        productsSummary: String(ag.products_summary || ''),
        agreedQuantityMonthly: Number(ag.agreed_quantity_monthly ?? 0),
        unit: String(ag.unit || 'kg'),
        estimatedValueMonthly: Number(ag.estimated_value_monthly ?? 0),
        deliveryFrequency: String(ag.delivery_frequency || 'Weekly'),
        qualityStandard: String(ag.quality_standard || 'Grade A'),
        startDate: String(ag.start_date || ''),
        endDate: String(ag.end_date || ''),
        paymentTerms: String(ag.payment_terms || 'Net 7 Days'),
        deliveryLocation: String(ag.delivery_location || ''),
        status: (ag.status as SupplyAgreementRecord['status']) || 'Active',
      };
    });

    const buyers = (buyRes.data || []).map((b: Record<string, unknown>) => ({
      id: String(b.id),
      businessName: String(b.business_name),
      city: String(b.city || ''),
    }));

    return { requirements, allocations, agreements, buyers };
  },

  async createSupermarketDemand(input: {
    buyerId: string;
    deliveryLocation: string;
    productName: string;
    category: string;
    requiredQuantity: number;
    unit: string;
    frequency: string;
    qualityGrade: string;
    organicRequirement: string;
    requiredDeliveryDate: string;
  }) {
    const sb = requireSupabase();
    const { data: reqData, error: reqErr } = await sb
      .from('buyer_requirements')
      .insert({
        buyer_id: input.buyerId,
        delivery_location: input.deliveryLocation,
        status: 'Under Review',
      })
      .select()
      .single();
    if (reqErr || !reqData) throw new Error(reqErr?.message || 'Failed to create requirement');

    const { error: itemErr } = await sb.from('buyer_requirement_items').insert({
      requirement_id: reqData.id,
      product_name: input.productName,
      category: input.category,
      required_quantity: input.requiredQuantity,
      unit: input.unit,
      frequency: input.frequency,
      quality_grade: input.qualityGrade,
      organic_requirement: input.organicRequirement,
      required_delivery_date: input.requiredDeliveryDate,
      status: 'Pending',
    });
    if (itemErr) throw new Error(itemErr.message);

    await writeAuditLog('ADMIN_BUYER_DEMAND_CREATED', 'buyer_requirements', String(reqData.id), null, input);
  },

  async allocateFarmerToDemand(input: {
    requirementItemId: string;
    cropRecordId?: string;
    farmerId: string;
    farmerProfileId?: string;
    productName: string;
    allocatedQuantityKg: number;
    targetHarvestDate: string;
    estimatedDeliveryDate: string;
  }) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('farmer_allocations')
      .insert({
        requirement_item_id: input.requirementItemId,
        crop_record_id: input.cropRecordId || null,
        farmer_id: input.farmerId,
        allocated_quantity_kg: input.allocatedQuantityKg,
        target_harvest_date: input.targetHarvestDate,
        estimated_delivery_date: input.estimatedDeliveryDate,
        status: 'Proposed',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    const { data: curItem } = await sb
      .from('buyer_requirement_items')
      .select('required_quantity, allocated_farmer_quantity')
      .eq('id', input.requirementItemId)
      .maybeSingle();

    if (curItem) {
      const nextAllocated = Number(curItem.allocated_farmer_quantity ?? 0) + Number(input.allocatedQuantityKg);
      const reqQty = Number(curItem.required_quantity ?? 0);
      await sb
        .from('buyer_requirement_items')
        .update({
          allocated_farmer_quantity: nextAllocated,
          status: nextAllocated >= reqQty ? 'Sourced' : 'Partially Sourced',
        })
        .eq('id', input.requirementItemId);
    }

    if (input.farmerProfileId) {
      await sb.from('notifications').insert({
        recipient_id: input.farmerProfileId,
        recipient_role: 'farmer',
        type: 'requirement',
        title: `New Supermarket Demand Allocation: ${input.productName}`,
        message: `Admin matched ${input.allocatedQuantityKg} kg for target delivery ${input.estimatedDeliveryDate}.`,
      });
    }

    await writeAuditLog('ADMIN_FARMER_ALLOCATED_TO_DEMAND', 'farmer_allocations', String(data.id), null, input);
  },

  async updateFarmerAllocationStatus(
    allocationId: string,
    status: FarmerAllocationRecord['status'],
  ) {
    const sb = requireSupabase();
    const { error } = await sb.from('farmer_allocations').update({ status }).eq('id', allocationId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_ALLOCATION_STATUS_UPDATED', 'farmer_allocations', allocationId, null, { status });
  },

  async fetchSidebarBadges(): Promise<SidebarLiveBadges> {
    if (!supabase) {
      return {
        pendingFarmers: 0,
        pendingProducts: 0,
        pendingStock: 0,
        activeOrders: 0,
        openComplaints: 0,
        pendingExperts: 0,
        supermarketDemands: 0,
        unreadNotifications: 0,
      };
    }
    const [frmRes, prodSubRes, stkRes, ordRes, fbRes, expRes, reqRes, notifRes] = await Promise.all([
      supabase.from('farmers').select('id', { count: 'exact', head: true }).in('verification_status', ['pending', 'under_review']),
      supabase.from('farmer_product_submissions').select('id', { count: 'exact', head: true }).in('status', ['pending', 'under_review']),
      supabase.from('stock_submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('customer_orders').select('id', { count: 'exact', head: true }).not('status', 'in', '("Delivered","Cancelled")'),
      supabase.from('customer_feedback').select('id', { count: 'exact', head: true }).in('status', ['open', 'in_progress']),
      supabase.from('expert_reviews').select('id', { count: 'exact', head: true }).neq('status', 'Resolved'),
      supabase.from('buyer_requirement_items').select('id', { count: 'exact', head: true }).neq('status', 'Fulfilled'),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false),
    ]);

    return {
      pendingFarmers: frmRes.count ?? 0,
      pendingProducts: prodSubRes.count ?? 0,
      pendingStock: stkRes.count ?? 0,
      activeOrders: ordRes.count ?? 0,
      openComplaints: fbRes.count ?? 0,
      pendingExperts: expRes.count ?? 0,
      supermarketDemands: reqRes.count ?? 0,
      unreadNotifications: notifRes.count ?? 0,
    };
  },

  // ── 5. PRODUCT APPROVAL & CATALOGUE MANAGEMENT ─────────────────────────────
  async fetchProductsAndSubmissions(): Promise<{
    products: ProductRecord[];
    submissions: FarmerProductSubmission[];
    categories: ProductCategory[];
    productBatches: ProductBatchRecord[];
    qualityInspections: QualityInspection[];
    harvestBatches: HarvestBatch[];
    farmers: Array<{ id: string; name: string }>;
  }> {
    const sb = requireSupabase();
    const [prodRes, subRes, catRes, batchRes, qcRes, hbRes, frmRes] = await Promise.all([
      sb.from('products').select('*').order('created_at', { ascending: false }),
      sb.from('farmer_product_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('product_categories').select('*').order('display_order', { ascending: true }),
      sb.from('product_batches').select('*, products(name), farmers(name)').order('created_at', { ascending: false }),
      sb.from('quality_inspections').select('*').order('inspected_at', { ascending: false }),
      sb.from('harvest_batches').select('*').order('created_at', { ascending: false }),
      sb.from('farmers').select('id, name').order('name', { ascending: true }),
    ]);

    if (prodRes.error) throw new Error(prodRes.error.message);
    if (subRes.error) throw new Error(subRes.error.message);

    return {
      products: (prodRes.data || []).map(r => mapProduct(r as Record<string, unknown>)),
      submissions: (subRes.data || []).map(r => mapSubmission(r as Record<string, unknown>)),
      categories: (catRes.data || []).map(c => ({
        id: String(c.id),
        name: String(c.name),
        slug: String(c.slug),
        description: c.description ? String(c.description) : undefined,
        icon: String(c.icon || '🌱'),
        displayOrder: Number(c.display_order ?? 0),
        isActive: c.is_active !== false,
      })),
      productBatches: (batchRes.data || []).map((b: Record<string, unknown>) => {
        const p = b.products as Record<string, unknown> | null;
        const f = b.farmers as Record<string, unknown> | null;
        return {
          id: String(b.id),
          productId: String(b.product_id),
          productName: p?.name ? String(p.name) : undefined,
          harvestBatchId: b.harvest_batch_id ? String(b.harvest_batch_id) : undefined,
          farmerId: b.farmer_id ? String(b.farmer_id) : undefined,
          farmerName: f?.name ? String(f.name) : undefined,
          grade: String(b.grade || 'Grade A'),
          packedQuantity: Number(b.packed_quantity ?? 0),
          unitPrice: Number(b.unit_price ?? 0),
          expiryDate: b.expiry_date ? String(b.expiry_date) : undefined,
          createdAt: String(b.created_at),
        };
      }),
      qualityInspections: (qcRes.data || []).map(i => ({
        id: String(i.id),
        harvestBatchId: String(i.harvest_batch_id),
        inspectorId: i.inspector_id ? String(i.inspector_id) : undefined,
        inspectedAt: String(i.inspected_at),
        assignedGrade: String(i.assigned_grade),
        brixSugarContent: i.brix_sugar_content != null ? Number(i.brix_sugar_content) : undefined,
        moisturePercentage: i.moisture_percentage != null ? Number(i.moisture_percentage) : undefined,
        visualDefectPercentage: Number(i.visual_defect_percentage ?? 0),
        chemicalResidueStatus: String(i.chemical_residue_status),
        observations: String(i.observations),
        photos: Array.isArray(i.photos) ? i.photos : [],
        status: i.status,
      })),
      harvestBatches: (hbRes.data || []).map(h => ({
        id: String(h.id),
        farmerId: String(h.farmer_id),
        farmId: String(h.farm_id),
        cropName: String(h.crop_name),
        harvestDate: String(h.harvest_date),
        harvestQuantity: Number(h.harvest_quantity ?? 0),
        unit: String(h.unit || 'kg'),
        expectedGrade: String(h.expected_grade),
        storageRequirements: h.storage_requirements ? String(h.storage_requirements) : undefined,
        photos: Array.isArray(h.photos) ? h.photos : [],
        assignedWarehouseId: h.assigned_warehouse_id ? String(h.assigned_warehouse_id) : undefined,
        status: h.status || 'Harvested',
        createdAt: String(h.created_at),
      })),
      farmers: (frmRes.data || []).map(f => ({ id: String(f.id), name: String(f.name) })),
    };
  },

  async createProductBatch(input: {
    productId: string;
    harvestBatchId?: string;
    farmerId?: string;
    grade: string;
    packedQuantity: number;
    unitPrice: number;
    expiryDate?: string;
  }) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('product_batches')
      .insert({
        product_id: input.productId,
        harvest_batch_id: input.harvestBatchId || null,
        farmer_id: input.farmerId || null,
        grade: input.grade,
        packed_quantity: input.packedQuantity,
        unit_price: input.unitPrice,
        expiry_date: input.expiryDate || null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_PRODUCT_BATCH_CREATED', 'product_batches', String(data.id), null, input);
  },

  async deactivateProduct(productId: string) {
    return this.updateProduct(productId, {
      isActive: false,
      isPublished: false,
      approvalStatus: 'archived',
    });
  },

  async reviewProductSubmission(
    submissionId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    options?: {
      adminNotes?: string;
      overridePrice?: number;
      overrideQuantity?: number;
      overrideTitle?: string;
      overrideDescription?: string;
    },
    token?: string | null,
  ) {
    const viaBackend = await callBackendJson(`/submissions/${submissionId}/review`, token ?? null, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        adminNotes: options?.adminNotes,
        overridePrice: options?.overridePrice,
        overrideQuantity: options?.overrideQuantity,
        overrideName: options?.overrideTitle,
        overrideDescription: options?.overrideDescription,
      }),
    }).catch(() => null);
    if (viaBackend) return viaBackend;

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_review_product_submission', {
      p_submission_id: submissionId,
      p_decision: decision,
      p_admin_notes: options?.adminNotes ?? null,
      p_override_price: options?.overridePrice ?? null,
      p_override_quantity: options?.overrideQuantity ?? null,
      p_override_title: options?.overrideTitle ?? null,
      p_override_description: options?.overrideDescription ?? null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async createProduct(input: Partial<ProductRecord>): Promise<ProductRecord> {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const adminId = sessionData.session?.user?.id || null;
    const { data, error } = await sb
      .from('products')
      .insert({
        name: input.name,
        category: input.category || 'Vegetables',
        price: Number(input.price ?? 0),
        selling_price: Number(input.sellingPrice ?? input.price ?? 0),
        mrp: input.mrp != null ? Number(input.mrp) : null,
        unit: input.unit || 'kg',
        available_quantity: Number(input.availableQuantity ?? 0),
        image_url:
          input.imageUrl ||
          'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80',
        description: input.description || '',
        nutritional_benefits: input.nutritionalBenefits || [],
        farmer_id: input.farmerId || null,
        farmer_name: input.farmerName || 'Pure Krishi Verified Farm',
        farmer_location: input.farmerLocation || 'India',
        farm_name: input.farmName || 'Verified Organic Farm',
        harvest_batch_id: input.harvestBatchId || `BAT-${new Date().getFullYear()}-001`,
        verification_badge: input.verificationBadge || 'NPOP Organic Certified',
        approval_status: input.approvalStatus || 'approved',
        is_published: input.isPublished ?? true,
        is_active: input.isActive ?? true,
        low_stock_threshold: Number(input.lowStockThreshold ?? 25),
        approved_by: adminId,
        approved_at: input.isPublished !== false ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (error || !data) throw new Error(error?.message || 'Failed to create product');
    await writeAuditLog('ADMIN_PRODUCT_CREATED', 'products', String(data.id), null, {
      name: input.name,
      price: input.price,
      published: input.isPublished,
    });
    return mapProduct(data as Record<string, unknown>);
  },

  async updateProduct(productId: string, updates: Partial<ProductRecord>): Promise<ProductRecord> {
    const sb = requireSupabase();
    const { data: prev } = await sb
      .from('products')
      .select('name, price, is_published, is_active, approval_status, available_quantity')
      .eq('id', productId)
      .maybeSingle();

    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.price !== undefined) payload.price = Number(updates.price);
    if (updates.sellingPrice !== undefined) payload.selling_price = Number(updates.sellingPrice);
    if (updates.mrp !== undefined) payload.mrp = updates.mrp;
    if (updates.unit !== undefined) payload.unit = updates.unit;
    if (updates.availableQuantity !== undefined) payload.available_quantity = Number(updates.availableQuantity);
    if (updates.farmerName !== undefined) payload.farmer_name = updates.farmerName;
    if (updates.farmerLocation !== undefined) payload.farmer_location = updates.farmerLocation;
    if (updates.imageUrl !== undefined) payload.image_url = updates.imageUrl;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.verificationBadge !== undefined) payload.verification_badge = updates.verificationBadge;
    if (updates.approvalStatus !== undefined) payload.approval_status = updates.approvalStatus;
    if (updates.isPublished !== undefined) payload.is_published = updates.isPublished;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;
    if (updates.isLockedForCustomers !== undefined) payload.is_locked_for_customers = updates.isLockedForCustomers;
    if (updates.lowStockThreshold !== undefined) payload.low_stock_threshold = Number(updates.lowStockThreshold);

    const { data, error } = await sb.from('products').update(payload).eq('id', productId).select().single();
    if (error || !data) throw new Error(error?.message || 'Failed to update product');

    await writeAuditLog('ADMIN_PRODUCT_UPDATED', 'products', productId, prev, payload);
    return mapProduct(data as Record<string, unknown>);
  },

  async deleteProduct(productId: string) {
    const sb = requireSupabase();
    const { data: prev } = await sb.from('products').select('name, price').eq('id', productId).maybeSingle();
    const { error } = await sb.from('products').delete().eq('id', productId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_PRODUCT_DELETED', 'products', productId, prev, null);
  },

  async seedStarterCatalogue(
    items: Array<{
      name: string;
      category: string;
      price: number;
      mrp?: number;
      unit: string;
      availableQuantity: number;
      farmerName?: string;
      farmerLocation?: string;
      farmName?: string;
      harvestBatchId?: string;
      verificationBadge?: string;
      imageUrl?: string;
      description?: string;
      nutritionalBenefits?: string[];
    }>,
  ): Promise<{ inserted: number; skipped: number }> {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const adminId = sessionData.session?.user?.id || null;

    const { data: existingRows, error: fetchErr } = await sb.from('products').select('name');
    if (fetchErr) throw new Error(fetchErr.message);

    const existingNames = new Set(
      (existingRows || []).map(r => String(r.name || '').trim().toLowerCase()),
    );
    const toInsert = items.filter(it => !existingNames.has(it.name.trim().toLowerCase()));
    if (toInsert.length === 0) {
      return { inserted: 0, skipped: items.length };
    }

    const now = new Date().toISOString();
    const payload = toInsert.map(it => ({
      name: it.name,
      category: it.category,
      price: Number(it.price),
      selling_price: Number(it.price),
      mrp: it.mrp != null ? Number(it.mrp) : null,
      unit: it.unit,
      available_quantity: Number(it.availableQuantity),
      image_url: it.imageUrl || null,
      description: it.description || '',
      nutritional_benefits: it.nutritionalBenefits || [],
      farmer_name: it.farmerName || 'Pure Krishi Partner Farm',
      farmer_location: it.farmerLocation || 'India',
      farm_name: it.farmName || 'Verified Organic Farm',
      harvest_batch_id: it.harvestBatchId || `BAT-${new Date().getFullYear()}-001`,
      verification_badge: it.verificationBadge || 'NPOP Organic Certified',
      approval_status: 'approved',
      is_published: true,
      is_active: true,
      is_locked_for_customers: false,
      low_stock_threshold: 25,
      approved_by: adminId,
      approved_at: now,
    }));

    const { error: insertErr } = await sb.from('products').insert(payload);
    if (insertErr) throw new Error(insertErr.message);

    await writeAuditLog('ADMIN_CATALOGUE_SEEDED', 'products', 'bulk-starter', null, {
      inserted: toInsert.length,
      skipped: items.length - toInsert.length,
    });

    return { inserted: toInsert.length, skipped: items.length - toInsert.length };
  },

  async saveCategory(category: { id?: string; name: string; description?: string; icon: string; isActive: boolean }) {
    const sb = requireSupabase();
    const slug = category.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (category.id) {
      const { error } = await sb
        .from('product_categories')
        .update({ name: category.name, slug, description: category.description || '', icon: category.icon, is_active: category.isActive, updated_at: new Date().toISOString() })
        .eq('id', category.id);
      if (error) throw new Error(error.message);
      await writeAuditLog('ADMIN_CATEGORY_UPDATED', 'product_categories', category.id, null, { name: category.name });
      return;
    }
    const { data, error } = await sb
      .from('product_categories')
      .insert({ name: category.name, slug, description: category.description || '', icon: category.icon, is_active: category.isActive })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_CATEGORY_CREATED', 'product_categories', String(data.id), null, { name: category.name });
  },

  // ── 6. ORDER MANAGEMENT ────────────────────────────────────────────────────
  async fetchOrdersBundle(): Promise<{
    customerOrders: CustomerOrder[];
    purchaseOrders: PurchaseOrder[];
    deliveries: DeliveryRecord[];
    warehouses: WarehouseRecord[];
    deliveryPartners: AdminUserProfile[];
    payments: PaymentRecord[];
  }> {
    const sb = requireSupabase();
    const [b2cRes, b2bRes, delRes, whRes, dpRes, payRes] = await Promise.all([
      sb.from('customer_orders').select('*, customer_order_items(*)').order('order_date', { ascending: false }),
      sb.from('purchase_orders').select('*, buyers(business_name, city)').order('created_at', { ascending: false }),
      sb.from('deliveries').select('*').order('created_at', { ascending: false }),
      sb.from('warehouses').select('*').order('name', { ascending: true }),
      sb.from('profiles').select('*').eq('role', 'delivery_partner').eq('status', 'active'),
      sb.from('payments').select('*').order('recorded_at', { ascending: false }).limit(200),
    ]);

    if (b2cRes.error) throw new Error(b2cRes.error.message);

    const purchaseOrders: PurchaseOrder[] = (b2bRes.data || []).map((po: Record<string, unknown>) => {
      const buyer = po.buyers as Record<string, unknown> | null;
      return {
        id: String(po.id),
        buyerId: String(po.buyer_id),
        buyerName: buyer?.business_name ? String(buyer.business_name) : undefined,
        buyerCity: buyer?.city ? String(buyer.city) : undefined,
        orderDate: String(po.order_date),
        deliveryDate: String(po.delivery_date),
        deliveryAddress: String(po.delivery_address),
        totalAmount: Number(po.total_amount ?? 0),
        status: String(po.status),
        paymentStatus: String(po.payment_status),
        deliveryPartnerId: po.delivery_partner_id ? String(po.delivery_partner_id) : undefined,
        dispatchTimestamp: po.dispatch_timestamp ? String(po.dispatch_timestamp) : undefined,
        deliveryTimestamp: po.delivery_timestamp ? String(po.delivery_timestamp) : undefined,
      };
    });

    const deliveries: DeliveryRecord[] = (delRes.data || []).map(d => ({
      id: String(d.id),
      orderId: String(d.order_id),
      driverName: String(d.driver_name),
      vehicleNumber: String(d.vehicle_number),
      currentLocation: d.current_location ? String(d.current_location) : undefined,
      estimatedArrival: d.estimated_arrival ? String(d.estimated_arrival) : undefined,
      deliveryStatus: d.delivery_status,
      proofOfDeliveryUrl: d.proof_of_delivery_url ? String(d.proof_of_delivery_url) : undefined,
      createdAt: String(d.created_at),
    }));

    const warehouses: WarehouseRecord[] = (whRes.data || []).map(w => ({
      id: String(w.id),
      name: String(w.name),
      location: String(w.location),
      city: String(w.city),
      state: String(w.state),
      capacityTonnes: Number(w.capacity_tonnes ?? 0),
      occupiedTonnes: Number(w.occupied_tonnes ?? 0),
      coldStorageAvailable: Boolean(w.cold_storage_available),
      contactPerson: String(w.contact_person),
      phone: String(w.phone),
      createdAt: String(w.created_at),
    }));

    const deliveryPartners: AdminUserProfile[] = (dpRes.data || []).map(p => ({
      id: String(p.id),
      email: String(p.email),
      name: String(p.name),
      phone: p.phone ? String(p.phone) : undefined,
      role: p.role,
      status: p.status,
      createdAt: String(p.created_at),
    }));

    const payments: PaymentRecord[] = (payRes.data || []).map(p => ({
      id: String(p.id),
      entityType: p.entity_type,
      entityId: String(p.entity_id),
      amount: Number(p.amount ?? 0),
      paymentMethod: String(p.payment_method),
      status: p.status,
      transactionRef: String(p.transaction_ref),
      recordedAt: String(p.recorded_at),
    }));

    return {
      customerOrders: (b2cRes.data || []).map(r => mapCustomerOrder(r as Record<string, unknown>)),
      purchaseOrders,
      deliveries,
      warehouses,
      deliveryPartners,
      payments,
    };
  },

  async cancelAndRefundOrder(
    orderId: string,
    payload: { reason: string; issueRefund: boolean },
    token: string | null,
  ) {
    const viaBackend = await callBackendJson(`/admin/orders/${orderId}/cancel-refund`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => null);
    if (viaBackend) return viaBackend;

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_cancel_and_refund_order', {
      p_order_id: orderId,
      p_reason: payload.reason,
      p_issue_refund: payload.issueRefund,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async updateCustomerOrderStatus(
    orderId: string,
    payload: {
      status: CustomerOrder['status'];
      warehouseId?: string;
      deliveryPartnerId?: string;
      trackingNotes?: string;
    },
    token: string | null,
  ) {
    const viaBackend = await callBackendJson(`/admin/orders/${orderId}/status`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).catch(() => null);
    if (viaBackend) return viaBackend;

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_update_customer_order_status', {
      p_order_id: orderId,
      p_status: payload.status,
      p_warehouse_id: payload.warehouseId || null,
      p_delivery_partner_id: payload.deliveryPartnerId || null,
      p_tracking_notes: payload.trackingNotes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async updatePurchaseOrderStatus(orderId: string, status: string, paymentStatus?: string) {
    const sb = requireSupabase();
    const updateData: Record<string, unknown> = { status };
    if (paymentStatus) updateData.payment_status = paymentStatus;
    if (status === 'Dispatched') updateData.dispatch_timestamp = new Date().toISOString();
    if (status === 'Delivered' || status === 'Completed') updateData.delivery_timestamp = new Date().toISOString();

    const { error } = await sb.from('purchase_orders').update(updateData).eq('id', orderId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_B2B_ORDER_UPDATED', 'purchase_orders', orderId, null, updateData);
  },

  // ── 7 & 8. WAREHOUSE & INVENTORY MANAGEMENT ────────────────────────────────
  async fetchWarehouseAndInventory(): Promise<{
    warehouses: WarehouseRecord[];
    inventory: WarehouseInventoryItem[];
    movements: InventoryMovement[];
    stockSubmissions: StockSubmission[];
    fulfilmentOrders: CustomerOrder[];
  }> {
    const sb = requireSupabase();
    const [whRes, invRes, movRes, stkRes, ordRes] = await Promise.all([
      sb.from('warehouses').select('*').order('created_at', { ascending: false }),
      sb.from('warehouse_inventory').select('*').order('last_updated', { ascending: false }),
      sb.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('stock_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('customer_orders').select('*, customer_order_items(*)').order('order_date', { ascending: false }).limit(50),
    ]);

    if (whRes.error) throw new Error(whRes.error.message);

    return {
      warehouses: (whRes.data || []).map(w => ({
        id: String(w.id),
        name: String(w.name),
        location: String(w.location),
        city: String(w.city),
        state: String(w.state),
        capacityTonnes: Number(w.capacity_tonnes ?? 0),
        occupiedTonnes: Number(w.occupied_tonnes ?? 0),
        coldStorageAvailable: Boolean(w.cold_storage_available),
        contactPerson: String(w.contact_person),
        phone: String(w.phone),
        createdAt: String(w.created_at),
      })),
      inventory: (invRes.data || []).map(i => ({
        id: String(i.id),
        warehouseId: String(i.warehouse_id),
        productName: String(i.product_name),
        category: String(i.category),
        batchId: String(i.batch_id),
        farmerName: String(i.farmer_name),
        grade: String(i.grade),
        availableQuantityKg: Number(i.available_quantity_kg ?? 0),
        reservedQuantityKg: Number(i.reserved_quantity_kg ?? 0),
        unitPrice: Number(i.unit_price ?? 0),
        expiryDate: i.expiry_date ? String(i.expiry_date) : undefined,
        lastUpdated: String(i.last_updated),
      })),
      movements: (movRes.data || []).map(m => ({
        id: String(m.id),
        warehouseId: String(m.warehouse_id),
        movementType: m.movement_type,
        quantityKg: Number(m.quantity_kg ?? 0),
        batchId: m.batch_id ? String(m.batch_id) : undefined,
        referenceOrderId: m.reference_order_id ? String(m.reference_order_id) : undefined,
        createdBy: m.created_by ? String(m.created_by) : undefined,
        createdAt: String(m.created_at),
      })),
      stockSubmissions: (stkRes.data || []).map(s => ({
        id: String(s.id),
        farmerId: s.farmer_id ? String(s.farmer_id) : undefined,
        submittedBy: s.submitted_by ? String(s.submitted_by) : undefined,
        farmerName: String(s.farmer_name),
        productId: s.product_id ? String(s.product_id) : undefined,
        warehouseId: s.warehouse_id ? String(s.warehouse_id) : undefined,
        harvestBatchId: s.harvest_batch_id ? String(s.harvest_batch_id) : undefined,
        productName: String(s.product_name),
        submittedQuantity: Number(s.submitted_quantity ?? 0),
        unit: String(s.unit || 'kg'),
        harvestDate: String(s.harvest_date),
        expectedGrade: s.expected_grade ? String(s.expected_grade) : undefined,
        notes: s.notes ? String(s.notes) : undefined,
        status: s.status || 'pending',
        adminNotes: s.admin_notes ? String(s.admin_notes) : undefined,
        reviewedBy: s.reviewed_by ? String(s.reviewed_by) : undefined,
        reviewedAt: s.reviewed_at ? String(s.reviewed_at) : undefined,
        createdAt: String(s.created_at),
      })),
      fulfilmentOrders: (ordRes.data || []).map(r => mapCustomerOrder(r as Record<string, unknown>)),
    };
  },

  async logInventoryMovement(input: {
    warehouseId: string;
    movementType: InventoryMovement['movementType'];
    quantityKg: number;
    batchId?: string;
    referenceOrderId?: string;
  }) {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const { error } = await sb.from('inventory_movements').insert({
      warehouse_id: input.warehouseId,
      movement_type: input.movementType,
      quantity_kg: input.quantityKg,
      batch_id: input.batchId || null,
      reference_order_id: input.referenceOrderId || null,
      created_by: sessionData.session?.user?.id || null,
    });
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_STOCK_MOVEMENT_LOGGED', 'inventory_movements', input.warehouseId, null, input);
  },

  async createWarehouse(input: Omit<WarehouseRecord, 'id' | 'createdAt'>) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('warehouses')
      .insert({
        name: input.name,
        location: input.location,
        city: input.city,
        state: input.state,
        capacity_tonnes: input.capacityTonnes,
        occupied_tonnes: input.occupiedTonnes,
        cold_storage_available: input.coldStorageAvailable,
        contact_person: input.contactPerson,
        phone: input.phone,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_WAREHOUSE_CREATED', 'warehouses', String(data.id), null, { name: input.name });
  },

  async adjustInventoryQuantity(item: WarehouseInventoryItem, newAvailableKg: number, reason: string) {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const uid = sessionData.session?.user?.id || null;
    const safeQty = Math.max(0, newAvailableKg);

    const { error } = await sb
      .from('warehouse_inventory')
      .update({ available_quantity_kg: safeQty, last_updated: new Date().toISOString() })
      .eq('id', item.id);
    if (error) throw new Error(error.message);

    await sb.from('inventory_movements').insert({
      warehouse_id: item.warehouseId,
      movement_type: 'Adjustment / Loss',
      quantity_kg: Math.abs(safeQty - item.availableQuantityKg),
      batch_id: item.batchId,
      created_by: uid,
    });

    await writeAuditLog(
      'ADMIN_INVENTORY_ADJUSTED',
      'warehouse_inventory',
      item.id,
      { available_quantity_kg: item.availableQuantityKg },
      { available_quantity_kg: safeQty, reason },
    );
  },

  async reviewStockSubmission(submissionId: string, decision: 'approved' | 'rejected', adminNotes?: string) {
    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_approve_stock_submission', {
      p_submission_id: submissionId,
      p_decision: decision,
      p_admin_notes: adminNotes || null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  // ── 9. AGRICULTURAL EXPERT MANAGEMENT ──────────────────────────────────────
  async fetchExpertBundle(): Promise<{
    experts: AdminUserProfile[];
    reviews: ExpertReviewCase[];
    inspections: QualityInspection[];
  }> {
    const sb = requireSupabase();
    const [expRes, revRes, inspRes] = await Promise.all([
      sb.from('profiles').select('*').in('role', ['agricultural_expert', 'expert']),
      sb.from('expert_reviews').select('*').order('created_at', { ascending: false }),
      sb.from('quality_inspections').select('*').order('inspected_at', { ascending: false }),
    ]);

    if (revRes.error) throw new Error(revRes.error.message);

    return {
      experts: (expRes.data || []).map(p => ({
        id: String(p.id),
        email: String(p.email),
        name: String(p.name),
        phone: p.phone ? String(p.phone) : undefined,
        organization: p.organization ? String(p.organization) : undefined,
        location: p.location ? String(p.location) : undefined,
        role: p.role,
        status: p.status,
        createdAt: String(p.created_at),
      })),
      reviews: (revRes.data || []).map(r => ({
        id: String(r.id),
        farmerId: r.farmer_id ? String(r.farmer_id) : undefined,
        farmerName: String(r.farmer_name),
        farmerPhone: String(r.farmer_phone),
        cropName: String(r.crop_name),
        question: String(r.question),
        aiSuggestedAnswer: String(r.ai_suggested_answer),
        confidenceScore: Number(r.confidence_score ?? 0),
        status: r.status,
        assignedExpertId: r.assigned_expert_id ? String(r.assigned_expert_id) : undefined,
        expertResponse: r.expert_response ? String(r.expert_response) : undefined,
        createdAt: String(r.created_at),
        resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
      })),
      inspections: (inspRes.data || []).map(i => ({
        id: String(i.id),
        harvestBatchId: String(i.harvest_batch_id),
        inspectorId: i.inspector_id ? String(i.inspector_id) : undefined,
        inspectedAt: String(i.inspected_at),
        assignedGrade: String(i.assigned_grade),
        brixSugarContent: i.brix_sugar_content != null ? Number(i.brix_sugar_content) : undefined,
        moisturePercentage: i.moisture_percentage != null ? Number(i.moisture_percentage) : undefined,
        visualDefectPercentage: Number(i.visual_defect_percentage ?? 0),
        chemicalResidueStatus: String(i.chemical_residue_status),
        observations: String(i.observations),
        photos: Array.isArray(i.photos) ? i.photos : [],
        status: i.status,
      })),
    };
  },

  async resolveExpertReview(
    reviewId: string,
    payload: { status: ExpertReviewCase['status']; assignedExpertId?: string; expertResponse?: string },
  ) {
    const sb = requireSupabase();
    const updateData: Record<string, unknown> = { status: payload.status };
    if (payload.assignedExpertId) updateData.assigned_expert_id = payload.assignedExpertId;
    if (payload.expertResponse !== undefined) updateData.expert_response = payload.expertResponse;
    if (payload.status === 'Resolved') updateData.resolved_at = new Date().toISOString();

    const { error } = await sb.from('expert_reviews').update(updateData).eq('id', reviewId);
    if (error) throw new Error(error.message);
    await writeAuditLog('EXPERT_REVIEW_UPDATED', 'expert_reviews', reviewId, null, updateData);
  },

  // ── 10. PAYMENT & FINANCIAL REPORTS ────────────────────────────────────────
  async fetchFinanceBundle(): Promise<{ payments: PaymentRecord[]; expenses: ExpenseRecord[] }> {
    const sb = requireSupabase();
    const [payRes, expRes] = await Promise.all([
      sb.from('payments').select('*').order('recorded_at', { ascending: false }),
      sb.from('expenses').select('*').order('expense_date', { ascending: false }),
    ]);
    if (payRes.error) throw new Error(payRes.error.message);

    return {
      payments: (payRes.data || []).map(p => ({
        id: String(p.id),
        entityType: p.entity_type,
        entityId: String(p.entity_id),
        amount: Number(p.amount ?? 0),
        paymentMethod: String(p.payment_method),
        status: p.status,
        transactionRef: String(p.transaction_ref),
        recordedAt: String(p.recorded_at),
      })),
      expenses: (expRes.data || []).map(e => ({
        id: String(e.id),
        category: String(e.category),
        amount: Number(e.amount ?? 0),
        description: String(e.description),
        receiptUrl: e.receipt_url ? String(e.receipt_url) : undefined,
        recordedBy: e.recorded_by ? String(e.recorded_by) : undefined,
        expenseDate: String(e.expense_date),
      })),
    };
  },

  async recordPayment(input: Omit<PaymentRecord, 'id' | 'recordedAt'>) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('payments')
      .insert({
        entity_type: input.entityType,
        entity_id: input.entityId,
        amount: input.amount,
        payment_method: input.paymentMethod,
        status: input.status,
        transaction_ref: input.transactionRef,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_PAYMENT_RECORDED', 'payments', String(data.id), null, {
      entityType: input.entityType,
      amount: input.amount,
      ref: input.transactionRef,
    });
  },

  async recordExpense(input: Omit<ExpenseRecord, 'id'>) {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const { data, error } = await sb
      .from('expenses')
      .insert({
        category: input.category,
        amount: input.amount,
        description: input.description,
        expense_date: input.expenseDate,
        recorded_by: sessionData.session?.user?.id || null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_EXPENSE_RECORDED', 'expenses', String(data.id), null, {
      category: input.category,
      amount: input.amount,
    });
  },

  // ── 11. AI ANALYTICS ───────────────────────────────────────────────────────
  async fetchAiAnalytics(): Promise<{
    conversations: AiConversation[];
    messages: AiMessage[];
    reviews: ExpertReviewCase[];
    aiServiceHealthy: boolean;
  }> {
    const sb = requireSupabase();
    const [convRes, msgRes, revRes] = await Promise.all([
      sb.from('ai_conversations').select('*').order('created_at', { ascending: false }),
      sb.from('ai_messages').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('expert_reviews').select('*').order('created_at', { ascending: false }),
    ]);

    let aiServiceHealthy = false;
    if (aiServiceUrl) {
      try {
        const res = await fetch(`${aiServiceUrl}/health`);
        aiServiceHealthy = res.ok;
      } catch {
        aiServiceHealthy = false;
      }
    }

    return {
      conversations: (convRes.data || []).map(c => ({
        id: String(c.id),
        farmerId: c.farmer_id ? String(c.farmer_id) : undefined,
        title: String(c.title),
        createdAt: String(c.created_at),
      })),
      messages: (msgRes.data || []).map(m => ({
        id: String(m.id),
        conversationId: m.conversation_id ? String(m.conversation_id) : undefined,
        sender: m.sender,
        content: String(m.content),
        confidenceScore: m.confidence_score != null ? Number(m.confidence_score) : undefined,
        needsExpertReview: Boolean(m.needs_expert_review),
        expertReviewed: Boolean(m.expert_reviewed),
        createdAt: String(m.created_at),
      })),
      reviews: (revRes.data || []).map(r => ({
        id: String(r.id),
        farmerId: r.farmer_id ? String(r.farmer_id) : undefined,
        farmerName: String(r.farmer_name),
        farmerPhone: String(r.farmer_phone),
        cropName: String(r.crop_name),
        question: String(r.question),
        aiSuggestedAnswer: String(r.ai_suggested_answer),
        confidenceScore: Number(r.confidence_score ?? 0),
        status: r.status,
        assignedExpertId: r.assigned_expert_id ? String(r.assigned_expert_id) : undefined,
        expertResponse: r.expert_response ? String(r.expert_response) : undefined,
        createdAt: String(r.created_at),
        resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
      })),
      aiServiceHealthy,
    };
  },

  async queryMarketIntelligence(crop: string, location: string): Promise<Record<string, unknown>> {
    if (!aiServiceUrl) {
      throw new Error('VITE_AI_URL is not configured. Connect the FastAPI AI service to run live market queries.');
    }
    const res = await fetch(
      `${aiServiceUrl}/api/ai/market-prices?crop=${encodeURIComponent(crop)}&location=${encodeURIComponent(location)}`,
    );
    if (!res.ok) throw new Error('AI Service failed to return market intelligence.');
    return (await res.json()) as Record<string, unknown>;
  },

  // ── 12. NOTIFICATIONS ──────────────────────────────────────────────────────
  async fetchNotifications(): Promise<AdminNotification[]> {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []).map(n => ({
      id: String(n.id),
      recipientId: n.recipient_id ? String(n.recipient_id) : undefined,
      recipientRole: n.recipient_role ? String(n.recipient_role) : undefined,
      type: String(n.type || 'info'),
      title: String(n.title),
      message: String(n.message),
      link: n.link ? String(n.link) : undefined,
      isRead: Boolean(n.is_read),
      createdAt: String(n.created_at),
    }));
  },

  async markNotificationRead(id: string) {
    const sb = requireSupabase();
    const { error } = await sb.from('notifications').update({ is_read: true }).eq('id', id);
    if (error) throw new Error(error.message);
  },

  async broadcastNotification(input: {
    recipientRole: string;
    recipientId?: string;
    type: string;
    title: string;
    message: string;
  }) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('notifications')
      .insert({
        recipient_id: input.recipientId || null,
        recipient_role: input.recipientRole,
        type: input.type,
        title: input.title,
        message: input.message,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_NOTIFICATION_SENT', 'notifications', String(data.id), null, input);
  },

  // ── 13. USER ROLES & PERMISSIONS ───────────────────────────────────────────
  async fetchUsersAndRoles(): Promise<{
    profiles: AdminUserProfile[];
    employees: EmployeeRecord[];
    rolePermissions: RolePermissionConfig[];
  }> {
    const sb = requireSupabase();
    const [profRes, empRes, roleRes] = await Promise.all([
      sb.from('profiles').select('*').order('created_at', { ascending: false }),
      sb.from('employees').select('*').order('created_at', { ascending: false }),
      sb.from('role_permissions').select('*'),
    ]);
    if (profRes.error) throw new Error(profRes.error.message);

    return {
      profiles: (profRes.data || []).map(p => ({
        id: String(p.id),
        email: String(p.email),
        name: String(p.name),
        phone: p.phone ? String(p.phone) : undefined,
        organization: p.organization ? String(p.organization) : undefined,
        location: p.location ? String(p.location) : undefined,
        role: p.role,
        status: p.status,
        createdAt: String(p.created_at),
      })),
      employees: (empRes.data || []).map(e => ({
        id: String(e.id),
        profileId: e.profile_id ? String(e.profile_id) : undefined,
        fullName: String(e.full_name),
        email: String(e.email),
        phone: e.phone ? String(e.phone) : undefined,
        roleTitle: String(e.role_title),
        department: String(e.department),
        accessRole: e.access_role,
        assignedWarehouseId: e.assigned_warehouse_id ? String(e.assigned_warehouse_id) : undefined,
        status: e.status,
        joinedAt: String(e.joined_at),
      })),
      rolePermissions: (roleRes.data || []).map(r => ({
        role: String(r.role),
        label: String(r.label),
        description: String(r.description),
        permissions: Array.isArray(r.permissions) ? (r.permissions as AdminModuleKey[]) : [],
      })),
    };
  },

  async updateUserRoleAndStatus(
    userId: string,
    payload: { role?: string; status?: string },
    token: string | null,
  ) {
    if (backendApiUrl && token) {
      await callBackendJson(`/admin/users/${userId}/role`, token, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return;
    }

    const sb = requireSupabase();
    const { data: prev } = await sb.from('profiles').select('role, status').eq('id', userId).maybeSingle();
    const updateObj: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (payload.role) updateObj.role = payload.role;
    if (payload.status) updateObj.status = payload.status;

    const { error } = await sb.from('profiles').update(updateObj).eq('id', userId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_USER_ROLE_UPDATED', 'profiles', userId, prev, updateObj);
  },

  async provisionStaffProfile(
    input: {
      email: string;
      role: 'super_admin' | 'operations_admin' | 'warehouse_staff' | 'agricultural_expert' | 'delivery_partner';
      name?: string;
      phone?: string;
      department?: string;
      roleTitle?: string;
      warehouseId?: string;
    },
    token: string | null,
  ) {
    if (backendApiUrl && token) {
      return await callBackendJson('/admin/users/provision', token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }

    const sb = requireSupabase();
    const { data, error } = await sb.rpc('admin_provision_staff_profile', {
      p_email: input.email.trim().toLowerCase(),
      p_role: input.role,
      p_name: input.name?.trim() || null,
      p_phone: input.phone?.trim() || null,
      p_department: input.department?.trim() || 'Operations',
      p_role_title: input.roleTitle?.trim() || null,
      p_warehouse_id: input.warehouseId || null,
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async addEmployeeRecord(emp: Omit<EmployeeRecord, 'id'>) {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('employees')
      .insert({
        full_name: emp.fullName,
        email: emp.email,
        phone: emp.phone || null,
        role_title: emp.roleTitle,
        department: emp.department,
        access_role: emp.accessRole,
        assigned_warehouse_id: emp.assignedWarehouseId || null,
        status: emp.status,
        joined_at: emp.joinedAt,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_EMPLOYEE_ADDED', 'employees', String(data.id), null, { email: emp.email, role: emp.accessRole });
  },

  // ── 14. AUDIT LOGS ─────────────────────────────────────────────────────────
  async fetchAuditLogs(limit = 200): Promise<AuditLogRecord[]> {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data || []).map(a => ({
      id: String(a.id),
      userId: a.user_id ? String(a.user_id) : undefined,
      actorName: a.actor_name ? String(a.actor_name) : undefined,
      actorRole: a.actor_role ? String(a.actor_role) : undefined,
      action: String(a.action),
      entityType: String(a.entity_type),
      entityId: String(a.entity_id),
      metadata: (a.metadata as Record<string, unknown>) || undefined,
      oldValues: (a.old_values as Record<string, unknown>) || undefined,
      newValues: (a.new_values as Record<string, unknown>) || undefined,
      ipAddress: a.ip_address ? String(a.ip_address) : undefined,
      createdAt: String(a.created_at),
    }));
  },

  // ── 15. ADMIN PROFILE & PLATFORM SETTINGS ──────────────────────────────────
  async fetchPlatformSettings(): Promise<PlatformSettingsMap> {
    const sb = requireSupabase();
    const { data, error } = await sb.from('platform_settings').select('key, value');
    if (error) throw new Error(error.message);
    const map = Object.fromEntries(
      (data || []).map((row: { key: string; value: Record<string, unknown> }) => [row.key, row.value]),
    );

    return {
      deliveryFee: {
        standard: Number(map.delivery_fee?.standard ?? 40),
        free_above: Number(map.delivery_fee?.free_above ?? 999),
      },
      inventoryAlerts: {
        low_stock_threshold_kg: Number(map.inventory_alerts?.low_stock_threshold_kg ?? 25),
        auto_lock_zero_stock: Boolean(map.inventory_alerts?.auto_lock_zero_stock ?? true),
      },
      orderWorkflow: {
        require_admin_approval_for_products: Boolean(map.order_workflow?.require_admin_approval_for_products ?? true),
        require_admin_approval_for_stock: Boolean(map.order_workflow?.require_admin_approval_for_stock ?? true),
      },
    };
  },

  async savePlatformSettings(settings: PlatformSettingsMap) {
    const sb = requireSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const uid = sessionData.session?.user?.id || null;
    const now = new Date().toISOString();

    const rows = [
      { key: 'delivery_fee', value: settings.deliveryFee, updated_by: uid, updated_at: now },
      { key: 'inventory_alerts', value: settings.inventoryAlerts, updated_by: uid, updated_at: now },
      { key: 'order_workflow', value: settings.orderWorkflow, updated_by: uid, updated_at: now },
    ];
    const { error } = await sb.from('platform_settings').upsert(rows);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_SETTINGS_UPDATED', 'platform_settings', 'global', null, settings as unknown as Record<string, unknown>);
  },

  async updateOwnAdminProfile(
    userId: string,
    payload: { name: string; phone?: string; organization?: string; location?: string; avatarUrl?: string },
  ) {
    const sb = requireSupabase();
    const { error } = await sb
      .from('profiles')
      .update({
        name: payload.name,
        phone: payload.phone || null,
        organization: payload.organization || null,
        location: payload.location || null,
        avatar_url: payload.avatarUrl || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_PROFILE_UPDATED', 'profiles', userId, null, payload);
  },

  async updateOwnPassword(newPassword: string) {
    const sb = requireSupabase();
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    await writeAuditLog('ADMIN_PASSWORD_CHANGED', 'auth.users', 'self', null, null);
  },
};
