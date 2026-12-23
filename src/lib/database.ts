import { supabase } from './supabase';
import type {
  ProductListing,
  ProductCategory,
  FarmerProductSubmission,
  StockSubmission,
  CustomerOrder,
  EmployeeRecord,
  AuditLogEntry,
  PlatformSettings,
  Farmer,
  Farm,
  CropRecord,
  HarvestBatch,
  ExpertReviewCase,
  BuyerRequirement,
  CropPlanAllocation,
  AppNotification,
} from '../types';

function mapProductRow(row: Record<string, unknown>): ProductListing {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    category: (row.category as ProductListing['category']) || 'Vegetables',
    price: Number(row.price ?? 0),
    sellingPrice: Number(row.selling_price ?? row.price ?? 0),
    mrp: row.mrp != null ? Number(row.mrp) : undefined,
    unit: String(row.unit || 'kg'),
    availableQuantity: Number(row.available_quantity ?? 0),
    farmerId: row.farmer_id ? String(row.farmer_id) : undefined,
    farmerName: String(row.farmer_name || 'Pure Krishi Partner Farmer'),
    farmerLocation: String(row.farmer_location || 'India'),
    farmName: String(row.farm_name || 'Verified Organic Farm'),
    harvestBatchId: String(row.harvest_batch_id || 'BAT-VERIFIED'),
    verificationBadge: String(row.verification_badge || 'NPOP Organic Certified'),
    imageUrl: String(
      row.image_url ||
        'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80'
    ),
    description: String(row.description || ''),
    nutritionalBenefits: Array.isArray(row.nutritional_benefits)
      ? (row.nutritional_benefits as string[])
      : [],
    approvalStatus: (row.approval_status as ProductListing['approvalStatus']) || 'approved',
    isPublished: row.is_published !== false,
    isActive: row.is_active !== false,
    lowStockThreshold: Number(row.low_stock_threshold ?? 25),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    isLockedForCustomers: Boolean(row.is_locked_for_customers),
    lockedByBuyerName: row.locked_by_buyer_name ? String(row.locked_by_buyer_name) : undefined,
    lockedReason: row.locked_reason ? String(row.locked_reason) : undefined,
    lockedQuantityKg: row.locked_quantity_kg != null ? Number(row.locked_quantity_kg) : undefined,
  };
}

export async function fetchApprovedProductsFromDB(): Promise<ProductListing[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .eq('is_published', true)
    .eq('approval_status', 'approved')
    .order('created_at', { ascending: false });

  if (error || !data) return null;
  return data.map(r => mapProductRow(r as Record<string, unknown>));
}

export async function fetchAllProductsForAdminFromDB(): Promise<ProductListing[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return null;
  return data.map(r => mapProductRow(r as Record<string, unknown>));
}

export async function fetchCategoriesFromDB(): Promise<ProductCategory[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('product_categories')
    .select('*')
    .order('display_order', { ascending: true });

  if (error || !data) return null;
  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ''),
    icon: String(row.icon || '🌱'),
    displayOrder: Number(row.display_order ?? 0),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
  }));
}

export async function createProductInDB(product: Omit<ProductListing, 'id' | 'updatedAt'>): Promise<ProductListing | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('products')
    .insert({
      name: product.name,
      category: product.category,
      price: product.price,
      selling_price: product.sellingPrice ?? product.price,
      mrp: product.mrp ?? null,
      unit: product.unit,
      available_quantity: product.availableQuantity,
      farmer_id: product.farmerId ?? null,
      farmer_name: product.farmerName,
      farmer_location: product.farmerLocation,
      farm_name: product.farmName,
      harvest_batch_id: product.harvestBatchId,
      verification_badge: product.verificationBadge,
      image_url: product.imageUrl,
      description: product.description,
      nutritional_benefits: product.nutritionalBenefits,
      approval_status: product.approvalStatus ?? 'approved',
      is_published: product.isPublished ?? true,
      is_active: product.isActive ?? true,
      low_stock_threshold: product.lowStockThreshold ?? 25,
    })
    .select()
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to create product in Supabase');
  return mapProductRow(data as Record<string, unknown>);
}

export async function updateProductInDB(productId: string, updates: Partial<ProductListing>): Promise<ProductListing | null> {
  if (!supabase) return null;
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.price !== undefined) payload.price = updates.price;
  if (updates.sellingPrice !== undefined) payload.selling_price = updates.sellingPrice;
  if (updates.unit !== undefined) payload.unit = updates.unit;
  if (updates.availableQuantity !== undefined) payload.available_quantity = updates.availableQuantity;
  if (updates.imageUrl !== undefined) payload.image_url = updates.imageUrl;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.approvalStatus !== undefined) payload.approval_status = updates.approvalStatus;
  if (updates.isPublished !== undefined) payload.is_published = updates.isPublished;
  if (updates.isActive !== undefined) payload.is_active = updates.isActive;
  if (updates.isLockedForCustomers !== undefined) payload.is_locked_for_customers = updates.isLockedForCustomers;

  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', productId)
    .select()
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to update product in Supabase');
  return mapProductRow(data as Record<string, unknown>);
}

export async function deleteProductInDB(productId: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) throw new Error(error.message);
  return true;
}

export async function submitFarmerProductInDB(
  sub: Omit<FarmerProductSubmission, 'id' | 'status' | 'createdAt'>,
  userId?: string
): Promise<FarmerProductSubmission | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('farmer_product_submissions')
    .insert({
      farmer_id: sub.farmerId || null,
      farm_id: sub.farmId || null,
      submitted_by: userId || null,
      farmer_name: sub.farmerName,
      submission_type: sub.submissionType,
      target_product_id: sub.targetProductId || null,
      product_name: sub.productName,
      category: sub.category,
      description: sub.description,
      images: sub.images,
      proposed_price: sub.proposedPrice,
      unit: sub.unit,
      proposed_quantity: sub.proposedQuantity,
      harvest_date: sub.harvestDate || null,
      organic_certified: sub.organicCertified,
      farming_notes: sub.farmingNotes || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to save product submission');
  return {
    id: String(data.id),
    farmerId: String(data.farmer_id || sub.farmerId),
    farmerName: String(data.farmer_name),
    submissionType: data.submission_type,
    targetProductId: data.target_product_id ?? undefined,
    productName: String(data.product_name),
    category: data.category,
    description: String(data.description || ''),
    images: data.images || [],
    proposedPrice: Number(data.proposed_price),
    unit: String(data.unit),
    proposedQuantity: Number(data.proposed_quantity),
    harvestDate: data.harvest_date ?? undefined,
    organicCertified: Boolean(data.organic_certified),
    farmingNotes: data.farming_notes ?? undefined,
    status: data.status,
    createdAt: String(data.created_at),
  };
}

export async function reviewSubmissionViaRPC(
  submissionId: string,
  decision: 'approved' | 'rejected' | 'under_review',
  options?: { adminNotes?: string; overridePrice?: number; overrideQuantity?: number; overrideName?: string; overrideDescription?: string }
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('admin_review_product_submission', {
    p_submission_id: submissionId,
    p_decision: decision,
    p_admin_notes: options?.adminNotes ?? null,
    p_override_price: options?.overridePrice ?? null,
    p_override_quantity: options?.overrideQuantity ?? null,
    p_override_title: options?.overrideName ?? null,
    p_override_description: options?.overrideDescription ?? null,
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function submitStockUpdateInDB(
  sub: Omit<StockSubmission, 'id' | 'status' | 'createdAt'>,
  userId?: string
): Promise<StockSubmission | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('stock_submissions')
    .insert({
      farmer_id: sub.farmerId || null,
      submitted_by: userId || null,
      farmer_name: sub.farmerName,
      product_id: sub.productId || null,
      warehouse_id: sub.warehouseId || null,
      harvest_batch_id: sub.harvestBatchId || null,
      product_name: sub.productName,
      submitted_quantity: sub.submittedQuantity,
      unit: sub.unit,
      harvest_date: sub.harvestDate,
      expected_grade: sub.expectedGrade,
      notes: sub.notes || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to save stock submission');
  return {
    id: String(data.id),
    farmerId: String(data.farmer_id || sub.farmerId),
    farmerName: String(data.farmer_name),
    productId: data.product_id ?? undefined,
    warehouseId: data.warehouse_id ?? undefined,
    harvestBatchId: data.harvest_batch_id ?? undefined,
    productName: String(data.product_name),
    submittedQuantity: Number(data.submitted_quantity),
    unit: String(data.unit),
    harvestDate: String(data.harvest_date),
    expectedGrade: String(data.expected_grade || 'Grade A'),
    notes: data.notes ?? undefined,
    status: data.status,
    createdAt: String(data.created_at),
  };
}

export async function approveStockSubmissionViaRPC(
  submissionId: string,
  decision: 'approved' | 'rejected',
  adminNotes?: string
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('admin_approve_stock_submission', {
    p_submission_id: submissionId,
    p_decision: decision,
    p_admin_notes: adminNotes ?? null,
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function placeCustomerOrderViaRPC(params: {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  paymentMethod: string;
  deliverySlot: string;
  items: Array<{ product_id: string; quantity: number }>;
  idempotencyKey?: string;
}): Promise<Record<string, unknown> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('place_customer_order', {
    p_customer_name: params.customerName,
    p_customer_phone: params.customerPhone,
    p_shipping_address: params.shippingAddress,
    p_payment_method: params.paymentMethod,
    p_delivery_slot: params.deliverySlot,
    p_items: params.items,
    p_idempotency_key: params.idempotencyKey ?? null,
  });
  if (error) throw new Error(error.message);
  return data as Record<string, unknown>;
}

export async function fetchCustomerOrdersFromDB(customerId?: string): Promise<CustomerOrder[] | null> {
  if (!supabase) return null;
  let query = supabase
    .from('customer_orders')
    .select('*, customer_order_items(*)')
    .order('order_date', { ascending: false });

  if (customerId) {
    query = query.eq('customer_id', customerId);
  }
  const { data, error } = await query;
  if (error || !data) return null;

  return data.map((row: Record<string, unknown>) => ({
    id: String(row.order_number || row.id),
    customerId: String(row.customer_id || ''),
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    shippingAddress: String(row.shipping_address || ''),
    items: Array.isArray(row.customer_order_items)
      ? (row.customer_order_items as Array<Record<string, unknown>>).map(it => ({
          quantity: Number(it.quantity ?? 1),
          product: {
            id: String(it.product_id || ''),
            name: String(it.product_name || ''),
            category: 'Vegetables',
            price: Number(it.unit_price ?? 0),
            unit: 'kg',
            availableQuantity: 0,
            farmerName: String(it.farmer_name || 'Pure Krishi Farmer'),
            farmerLocation: 'India',
            farmName: 'Partner Farm',
            harvestBatchId: 'BAT-VERIFIED',
            verificationBadge: 'NPOP Organic Certified',
            imageUrl: '',
            description: '',
            nutritionalBenefits: [],
          },
        }))
      : [],
    subtotal: Number(row.subtotal ?? 0),
    dbId: String(row.id),
    deliveryFee: Number(row.delivery_fee ?? 40),
    totalAmount: Number(row.total_amount ?? 0),
    status: (row.status as CustomerOrder['status']) || 'Order Placed',
    orderDate: String(row.order_date || new Date().toISOString()),
    estimatedDelivery: String(row.estimated_delivery || new Date().toISOString()),
    paymentMethod: (row.payment_method as CustomerOrder['paymentMethod']) || 'upi',
    paymentStatus: (row.payment_status as CustomerOrder['paymentStatus']) || 'Pending',
    deliverySlot: row.delivery_slot ? String(row.delivery_slot) : undefined,
    trackingNotes: row.tracking_notes ? String(row.tracking_notes) : undefined,
  }));
}

export async function fetchAuditLogsFromDB(): Promise<AuditLogEntry[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return null;
  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : undefined,
    actorName: String(row.actor_name || 'System Operator'),
    actorRole: String(row.actor_role || 'super_admin'),
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    summary: String((row.new_values as Record<string, unknown> | null)?.summary || `${row.action} on ${row.entity_type}`),
    oldValues: (row.old_values as Record<string, unknown>) || undefined,
    newValues: (row.new_values as Record<string, unknown>) || undefined,
    createdAt: String(row.created_at),
  }));
}

export async function fetchEmployeesFromDB(): Promise<EmployeeRecord[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('employees').select('*').order('created_at', { ascending: false });
  if (error || !data) return null;
  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone || ''),
    roleTitle: String(row.role_title),
    department: String(row.department),
    accessRole: row.access_role as EmployeeRecord['accessRole'],
    assignedWarehouseId: row.assigned_warehouse_id ? String(row.assigned_warehouse_id) : undefined,
    status: (row.status as EmployeeRecord['status']) || 'active',
    joinedAt: String(row.joined_at || ''),
  }));
}

export async function fetchPlatformSettingsFromDB(): Promise<PlatformSettings | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('platform_settings').select('key, value');
  if (error || !data || data.length === 0) return null;
  const map = Object.fromEntries(data.map((r: { key: string; value: Record<string, unknown> }) => [r.key, r.value]));
  return {
    deliveryFee: Number(map.delivery_fee?.standard ?? 40),
    freeDeliveryAbove: Number(map.delivery_fee?.free_above ?? 999),
    lowStockThresholdKg: Number(map.inventory_alerts?.low_stock_threshold_kg ?? 50),
    requireAdminApprovalForProducts: Boolean(map.order_workflow?.require_admin_approval_for_products ?? true),
    requireAdminApprovalForStock: Boolean(map.order_workflow?.require_admin_approval_for_stock ?? true),
    maintenanceMode: false,
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_REGEX.test(val));
}

export interface CustomerFeedbackItem {
  id: string;
  customerId: string;
  customerName: string;
  orderId?: string;
  feedbackType: string;
  subject: string;
  message: string;
  priority: string;
  status: string;
  adminResponse?: string;
  createdAt: string;
}

export async function syncFarmerProfileInDB(params: {
  profileId: string;
  name: string;
  email: string;
  phone?: string;
  village?: string;
  district?: string;
  state?: string;
  totalAcres?: number;
  farmingPractices?: string;
}): Promise<Farmer | null> {
  if (!supabase || !isUuid(params.profileId)) return null;
  const { data: existing } = await supabase
    .from('farmers')
    .select('*')
    .eq('profile_id', params.profileId)
    .maybeSingle();

  const row =
    existing ||
    (
      await supabase
        .from('farmers')
        .insert({
          profile_id: params.profileId,
          name: params.name,
          email: params.email.toLowerCase(),
          phone: params.phone || '+91 90000 00000',
          village: params.village || 'Dindori',
          district: params.district || 'Nashik',
          state: params.state || 'Maharashtra',
          total_acres: Number(params.totalAcres ?? 4),
          farming_practices: params.farmingPractices || 'Certified Organic (NPOP)',
          main_crops: ['Vegetables'],
          verification_status: 'pending',
          account_status: 'pending',
        })
        .select('*')
        .maybeSingle()
    ).data;

  if (!row) return null;

  await supabase.from('notifications').insert({
    recipient_role: 'super_admin',
    type: 'alert',
    title: 'New Farmer Registration Pending Verification',
    message: `${params.name} (${params.village || 'Dindori'}, ${params.district || 'Nashik'}) registered and is awaiting commercial onboarding review.`,
  });

  return {
    id: String(row.id),
    profileId: row.profile_id ? String(row.profile_id) : undefined,
    name: String(row.name || params.name),
    phone: String(row.phone || params.phone || ''),
    email: String(row.email || params.email),
    village: String(row.village || ''),
    district: String(row.district || ''),
    state: String(row.state || ''),
    totalAcres: Number(row.total_acres ?? 4),
    farmingPractices: String(row.farming_practices || 'Certified Organic (NPOP)'),
    mainCrops: Array.isArray(row.main_crops) ? (row.main_crops as string[]) : ['Vegetables'],
    totalEarnings: Number(row.total_earnings ?? 0),
    pendingPayment: Number(row.pending_payment ?? 0),
    marketplaceEnabled: row.marketplace_enabled !== false,
    aiAssistantEnabled: row.ai_assistant_enabled !== false,
    verificationStatus: String(row.verification_status || 'pending'),
    accountStatus: String(row.account_status || 'pending'),
    farms: [],
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function fetchFarmerWorkspaceFromDB(profileId: string): Promise<{
  farmer?: Farmer;
  farms?: Farm[];
  crops?: CropRecord[];
  harvestBatches?: HarvestBatch[];
  requirements?: BuyerRequirement[];
  allocations?: CropPlanAllocation[];
  productSubmissions?: FarmerProductSubmission[];
  stockSubmissions?: StockSubmission[];
  expertReviews?: ExpertReviewCase[];
  notifications?: AppNotification[];
} | null> {
  if (!supabase || !isUuid(profileId)) return null;
  const { data: farmerRow } = await supabase
    .from('farmers')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle();

  const [farmsRes, cropsRes, batchRes, reqRes, allocRes, subRes, stkRes, expRes, notifRes] =
    await Promise.all([
      farmerRow
        ? supabase.from('farms').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      farmerRow
        ? supabase.from('crops').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      farmerRow
        ? supabase.from('harvest_batches').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      supabase.from('buyer_requirements').select('*, buyer_requirement_items(*)').order('submitted_at', { ascending: false }),
      farmerRow
        ? supabase.from('farmer_allocations').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      supabase.from('farmer_product_submissions').select('*').eq('submitted_by', profileId).order('created_at', { ascending: false }),
      supabase.from('stock_submissions').select('*').eq('submitted_by', profileId).order('created_at', { ascending: false }),
      farmerRow
        ? supabase.from('expert_reviews').select('*').eq('farmer_id', farmerRow.id).order('created_at', { ascending: false })
        : supabase.from('expert_reviews').select('*').order('created_at', { ascending: false }).limit(20),
      supabase
        .from('notifications')
        .select('*')
        .in('recipient_role', ['farmer', 'all'])
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

  const farms: Farm[] | undefined = farmsRes.data
    ? farmsRes.data.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        farmerId: String(r.farmer_id),
        farmName: String(r.farm_name || ''),
        village: String(r.village || ''),
        district: String(r.district || ''),
        state: String(r.state || ''),
        totalLandAreaAcres: Number(r.total_land_area_acres ?? 0),
        cultivatedAreaAcres: Number(r.cultivated_area_acres ?? 0),
        ownershipType: (r.ownership_type as Farm['ownershipType']) || 'Owned',
        waterSource: (r.water_source as Farm['waterSource']) || 'Borewell',
        farmingPractice: (r.farming_practice as Farm['farmingPractice']) || 'Certified Organic',
        soilType: (r.soil_type as Farm['soilType']) || 'Black Cotton Soil',
        soilPh: r.soil_ph != null ? Number(r.soil_ph) : undefined,
        organicCarbonPercentage:
          r.organic_carbon_percentage != null ? Number(r.organic_carbon_percentage) : undefined,
        soilTestLab: r.soil_test_lab ? String(r.soil_test_lab) : undefined,
        soilTestDate: r.soil_test_date ? String(r.soil_test_date) : undefined,
        soilNpkSummary: r.soil_npk_summary ? String(r.soil_npk_summary) : undefined,
        soilTestNotes: r.soil_test_notes ? String(r.soil_test_notes) : undefined,
        verificationStatus:
          (r.verification_status as Farm['verificationStatus']) || 'Pending Verification',
        latitude: Number(r.latitude ?? 19.9975),
        longitude: Number(r.longitude ?? 73.7898),
        photos: Array.isArray(r.photos) ? (r.photos as string[]) : [],
      }))
    : undefined;

  const farmer: Farmer | undefined = farmerRow
    ? {
        id: String(farmerRow.id),
        profileId: farmerRow.profile_id ? String(farmerRow.profile_id) : undefined,
        name: String(farmerRow.name || ''),
        phone: String(farmerRow.phone || ''),
        email: String(farmerRow.email || ''),
        village: String(farmerRow.village || ''),
        district: String(farmerRow.district || ''),
        state: String(farmerRow.state || ''),
        totalAcres: Number(farmerRow.total_acres ?? 0),
        farmingPractices: String(farmerRow.farming_practices || 'Certified Organic (NPOP)'),
        mainCrops: Array.isArray(farmerRow.main_crops) ? (farmerRow.main_crops as string[]) : [],
        totalEarnings: Number(farmerRow.total_earnings ?? 0),
        pendingPayment: Number(farmerRow.pending_payment ?? 0),
        marketplaceEnabled: farmerRow.marketplace_enabled !== false,
        aiAssistantEnabled: farmerRow.ai_assistant_enabled !== false,
        verificationStatus: String(farmerRow.verification_status || 'pending'),
        accountStatus: String(farmerRow.account_status || 'pending'),
        farms: farms || [],
        createdAt: String(farmerRow.created_at || new Date().toISOString()),
      }
    : undefined;

  const crops: CropRecord[] | undefined = cropsRes.data
    ? cropsRes.data.map((c: Record<string, unknown>) => ({
        id: String(c.id),
        farmId: String(c.farm_id || ''),
        farmerId: String(c.farmer_id || ''),
        farmerName: String(c.farmer_name || farmer?.name || 'Farmer'),
        cropName: String(c.crop_name || ''),
        variety: String(c.variety || ''),
        category: (c.category as CropRecord['category']) || 'Vegetables',
        cultivatedAcres: Number(c.cultivated_acres ?? 0),
        sowingDate: String(c.sowing_date || ''),
        expectedHarvestDate: String(c.expected_harvest_date || ''),
        expectedYieldKg: Number(c.expected_yield_kg ?? 0),
        actualHarvestKg: Number(c.actual_harvest_kg ?? 0),
        growthStage: (c.growth_stage as CropRecord['growthStage']) || 'Vegetative',
        allocatedToDemandKg: Number(c.allocated_to_demand_kg ?? 0),
        surplusKg: Number(c.surplus_kg ?? c.expected_yield_kg ?? 0),
        healthStatus: (c.health_status as CropRecord['healthStatus']) || 'Excellent',
      }))
    : undefined;

  const harvestBatches: HarvestBatch[] | undefined = batchRes.data
    ? batchRes.data.map((b: Record<string, unknown>) => ({
        id: String(b.id),
        farmerId: String(b.farmer_id || ''),
        farmerName: String(b.farmer_name || farmer?.name || 'Farmer'),
        farmId: String(b.farm_id || ''),
        cropName: String(b.crop_name || ''),
        harvestDate: String(b.harvest_date || ''),
        harvestQuantity: Number(b.harvest_quantity ?? 0),
        unit: (b.unit as HarvestBatch['unit']) || 'kg',
        expectedGrade: (b.expected_grade as HarvestBatch['expectedGrade']) || 'Grade A Premium',
        storageRequirements: String(b.storage_requirements || ''),
        photos: Array.isArray(b.photos) ? (b.photos as string[]) : [],
        status: (b.status as HarvestBatch['status']) || 'Harvested',
        assignedWarehouseId: b.assigned_warehouse_id ? String(b.assigned_warehouse_id) : '',
      }))
    : undefined;

  const requirements: BuyerRequirement[] | undefined =
    reqRes.data && reqRes.data.length > 0
      ? reqRes.data.map((r: Record<string, unknown>) => ({
          id: String(r.id),
          buyerId: String(r.buyer_id || ''),
          buyerName: String(r.buyer_name || 'Supermarket Buyer'),
          deliveryLocation: String(r.delivery_location || ''),
          submittedAt: String(r.submitted_at || new Date().toISOString()),
          status: (r.status as BuyerRequirement['status']) || 'Submitted',
          additionalInstructions: r.additional_instructions ? String(r.additional_instructions) : undefined,
          items: Array.isArray(r.buyer_requirement_items)
            ? (r.buyer_requirement_items as Array<Record<string, unknown>>).map(it => ({
                id: String(it.id),
                productName: String(it.product_name || ''),
                category:
                  (it.category as 'Vegetables' | 'Fruits' | 'Grains' | 'Pulses' | 'Spices') ||
                  'Vegetables',
                requiredQuantity: Number(it.required_quantity ?? 0),
                unit:
                  (String(it.unit || 'kg').toLowerCase() as 'kg' | 'tonnes' | 'quintals' | 'crates') ||
                  'kg',
                frequency:
                  (it.frequency as 'Daily' | 'Weekly' | 'Bi-Weekly' | 'Monthly' | 'One-Time') ||
                  'Weekly',
                expectedPriceRange: String(
                  it.expected_price_range ||
                    (it.target_price_per_unit ? `₹${it.target_price_per_unit} / kg` : 'Contract Rate'),
                ),
                qualityGrade:
                  (it.quality_grade as
                    | 'Grade A Premium'
                    | 'Grade A'
                    | 'Grade B Standard'
                    | 'Export Quality') || 'Grade A',
                organicRequirement:
                  (it.organic_requirement as
                    | '100% Certified Organic'
                    | 'Naturally Grown / Zero Chemical'
                    | 'Pesticide Free'
                    | 'Conventional Allowed') || '100% Certified Organic',
                packaging:
                  (it.packaging as
                    | 'Crates'
                    | 'Eco-friendly Pouches'
                    | 'Jute Bags'
                    | 'Vacuum Packed'
                    | 'Bulk Boxes') || 'Crates',
                requiredDeliveryDate: String(it.required_delivery_date || ''),
                allocatedFarmerQuantity: Number(it.allocated_farmer_quantity ?? 0),
                status:
                  (it.status as 'Pending' | 'Sourced' | 'Partially Sourced' | 'Fulfilled') ||
                  'Pending',
              }))
            : [],
        }))
      : undefined;

  const allocations: CropPlanAllocation[] | undefined = allocRes.data
    ? allocRes.data.map((a: Record<string, unknown>) => ({
        id: String(a.id),
        requirementItemId: String(a.requirement_item_id || ''),
        buyerName: 'Supermarket Buyer',
        cropRecordId: String(a.crop_record_id || ''),
        farmerId: String(a.farmer_id || ''),
        farmerName: farmer?.name || 'Farmer',
        cropName: crops?.find(c => c.id === String(a.crop_record_id))?.cropName || 'Crop Supply',
        allocatedQuantityKg: Number(a.allocated_quantity_kg ?? 0),
        targetHarvestDate: String(a.target_harvest_date || ''),
        estimatedDeliveryDate: String(a.estimated_delivery_date || ''),
        status: (a.status as CropPlanAllocation['status']) || 'Confirmed',
      }))
    : undefined;

  const productSubmissions: FarmerProductSubmission[] | undefined = subRes.data
    ? subRes.data.map((s: Record<string, unknown>) => ({
        id: String(s.id),
        farmerId: String(s.farmer_id || ''),
        farmerName: String(s.farmer_name || farmer?.name || ''),
        farmId: s.farm_id ? String(s.farm_id) : undefined,
        submissionType: (s.submission_type as FarmerProductSubmission['submissionType']) || 'new_product',
        targetProductId: s.target_product_id ? String(s.target_product_id) : undefined,
        productName: String(s.product_name || ''),
        category: (s.category as FarmerProductSubmission['category']) || 'Vegetables',
        description: String(s.description || ''),
        images: Array.isArray(s.images) ? (s.images as string[]) : [],
        proposedPrice: Number(s.proposed_price ?? 0),
        unit: String(s.unit || 'kg'),
        proposedQuantity: Number(s.proposed_quantity ?? 0),
        harvestDate: s.harvest_date ? String(s.harvest_date) : undefined,
        organicCertified: Boolean(s.organic_certified ?? true),
        farmingNotes: s.farming_notes ? String(s.farming_notes) : undefined,
        status: (s.status as FarmerProductSubmission['status']) || 'pending',
        adminNotes: s.admin_notes ? String(s.admin_notes) : undefined,
        createdAt: String(s.created_at || new Date().toISOString()),
      }))
    : undefined;

  const stockSubmissions: StockSubmission[] | undefined = stkRes.data
    ? stkRes.data.map((s: Record<string, unknown>) => ({
        id: String(s.id),
        farmerId: String(s.farmer_id || ''),
        farmerName: String(s.farmer_name || farmer?.name || ''),
        productId: s.product_id ? String(s.product_id) : undefined,
        warehouseId: s.warehouse_id ? String(s.warehouse_id) : undefined,
        productName: String(s.product_name || ''),
        submittedQuantity: Number(s.submitted_quantity ?? 0),
        unit: String(s.unit || 'kg'),
        harvestDate: String(s.harvest_date || ''),
        expectedGrade: String(s.expected_grade || 'Grade A Premium'),
        notes: s.notes ? String(s.notes) : undefined,
        status: (s.status as StockSubmission['status']) || 'pending',
        adminNotes: s.admin_notes ? String(s.admin_notes) : undefined,
        createdAt: String(s.created_at || new Date().toISOString()),
      }))
    : undefined;

  const expertReviews: ExpertReviewCase[] | undefined = expRes.data
    ? expRes.data.map((e: Record<string, unknown>) => ({
        id: String(e.id),
        farmerId: String(e.farmer_id || ''),
        farmerName: String(e.farmer_name || ''),
        farmerPhone: String(e.farmer_phone || ''),
        cropName: String(e.crop_name || ''),
        question: String(e.question || ''),
        aiSuggestedAnswer: String(e.ai_suggested_answer || ''),
        confidenceScore: Number(e.confidence_score ?? 65),
        expertResponse: e.expert_response ? String(e.expert_response) : undefined,
        status: (e.status as ExpertReviewCase['status']) || 'Pending Review',
        createdAt: String(e.created_at || new Date().toISOString()),
        resolvedAt: e.resolved_at ? String(e.resolved_at) : undefined,
      }))
    : undefined;

  const notifications: AppNotification[] | undefined = notifRes.data
    ? notifRes.data.map((n: Record<string, unknown>) => ({
        id: String(n.id),
        recipientRole: (n.recipient_role as AppNotification['recipientRole']) || 'farmer',
        title: String(n.title || ''),
        message: String(n.message || ''),
        type: (n.type as AppNotification['type']) || 'alert',
        isRead: Boolean(n.is_read),
        createdAt: String(n.created_at || new Date().toISOString()),
      }))
    : undefined;

  return {
    farmer,
    farms,
    crops,
    harvestBatches,
    requirements,
    allocations,
    productSubmissions,
    stockSubmissions,
    expertReviews,
    notifications,
  };
}

export async function createFarmInDB(farm: Omit<Farm, 'id'>): Promise<Farm | null> {
  if (!supabase || !isUuid(farm.farmerId)) return null;
  const { data, error } = await supabase
    .from('farms')
    .insert({
      farmer_id: farm.farmerId,
      farm_name: farm.farmName,
      village: farm.village,
      district: farm.district,
      state: farm.state,
      total_land_area_acres: farm.totalLandAreaAcres,
      cultivated_area_acres: farm.cultivatedAreaAcres,
      ownership_type: farm.ownershipType,
      water_source: farm.waterSource,
      farming_practice: farm.farmingPractice,
      soil_type: farm.soilType,
      soil_ph: farm.soilPh ?? null,
      organic_carbon_percentage: farm.organicCarbonPercentage ?? null,
      soil_test_lab: farm.soilTestLab ?? null,
      soil_test_date: farm.soilTestDate ?? null,
      soil_npk_summary: farm.soilNpkSummary ?? null,
      soil_test_notes: farm.soilTestNotes ?? null,
      verification_status: 'Pending Verification',
      latitude: farm.latitude,
      longitude: farm.longitude,
      photos: farm.photos,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to register farm');
  return { ...farm, id: String(data.id) };
}

export async function createCropInDB(
  crop: Omit<CropRecord, 'id' | 'actualHarvestKg' | 'allocatedToDemandKg' | 'surplusKg'>
): Promise<CropRecord | null> {
  if (!supabase || !isUuid(crop.farmerId) || !isUuid(crop.farmId)) return null;
  const { data, error } = await supabase
    .from('crops')
    .insert({
      farm_id: crop.farmId,
      farmer_id: crop.farmerId,
      farmer_name: crop.farmerName,
      crop_name: crop.cropName,
      variety: crop.variety,
      category: crop.category,
      cultivated_acres: crop.cultivatedAcres,
      sowing_date: crop.sowingDate,
      expected_harvest_date: crop.expectedHarvestDate,
      expected_yield_kg: crop.expectedYieldKg,
      actual_harvest_kg: 0,
      growth_stage: crop.growthStage,
      allocated_to_demand_kg: 0,
      surplus_kg: crop.expectedYieldKg,
      health_status: crop.healthStatus,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to save crop');
  return {
    ...crop,
    id: String(data.id),
    actualHarvestKg: 0,
    allocatedToDemandKg: 0,
    surplusKg: crop.expectedYieldKg,
  };
}

export async function createHarvestBatchInDB(
  batch: Omit<HarvestBatch, 'id' | 'status'>
): Promise<HarvestBatch | null> {
  if (!supabase || !isUuid(batch.farmerId) || !isUuid(batch.farmId)) return null;
  const { data, error } = await supabase
    .from('harvest_batches')
    .insert({
      farmer_id: batch.farmerId,
      farmer_name: batch.farmerName,
      farm_id: batch.farmId,
      crop_name: batch.cropName,
      harvest_date: batch.harvestDate,
      harvest_quantity: batch.harvestQuantity,
      unit: batch.unit,
      expected_grade: batch.expectedGrade,
      storage_requirements: batch.storageRequirements,
      photos: batch.photos,
      assigned_warehouse_id: isUuid(batch.assignedWarehouseId) ? batch.assignedWarehouseId : null,
      status: 'Harvested',
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to record harvest batch');
  return { ...batch, id: String(data.id), status: 'Harvested' };
}

export async function commitFarmerAllocationInDB(params: {
  requirementItemId: string;
  cropRecordId: string;
  farmerId: string;
  allocatedQuantityKg: number;
  targetHarvestDate: string;
  estimatedDeliveryDate: string;
}): Promise<boolean> {
  if (!supabase || !isUuid(params.requirementItemId) || !isUuid(params.farmerId)) return false;
  const { error } = await supabase.from('farmer_allocations').insert({
    requirement_item_id: params.requirementItemId,
    crop_record_id: isUuid(params.cropRecordId) ? params.cropRecordId : null,
    farmer_id: params.farmerId,
    allocated_quantity_kg: params.allocatedQuantityKg,
    target_harvest_date: params.targetHarvestDate,
    estimated_delivery_date: params.estimatedDeliveryDate,
    status: 'Confirmed',
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function submitExpertReviewInDB(params: {
  farmerId?: string;
  farmerName: string;
  farmerPhone: string;
  cropName: string;
  question: string;
  aiSuggestedAnswer: string;
  confidenceScore: number;
}): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('expert_reviews').insert({
    farmer_id: isUuid(params.farmerId) ? params.farmerId : null,
    farmer_name: params.farmerName,
    farmer_phone: params.farmerPhone,
    crop_name: params.cropName,
    question: params.question,
    ai_suggested_answer: params.aiSuggestedAnswer,
    confidence_score: params.confidenceScore,
    status: 'Pending Review',
  });
  if (error) throw new Error(error.message);
  return true;
}

export async function submitCustomerFeedbackInDB(params: {
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  orderId?: string;
  feedbackType: 'complaint' | 'refund_request' | 'feedback' | 'product_review';
  subject: string;
  message: string;
  priority?: 'low' | 'medium' | 'high';
}): Promise<CustomerFeedbackItem | null> {
  if (!supabase || !isUuid(params.customerId)) return null;
  const { data, error } = await supabase
    .from('customer_feedback')
    .insert({
      customer_id: params.customerId,
      customer_name: params.customerName,
      customer_email: params.customerEmail || null,
      customer_phone: params.customerPhone || null,
      order_id: isUuid(params.orderId) ? params.orderId : null,
      feedback_type: params.feedbackType,
      subject: params.subject,
      message: params.message,
      priority: params.priority || 'medium',
      status: 'open',
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  await supabase.from('notifications').insert({
    recipient_role: 'super_admin',
    type: 'alert',
    title: `Customer ${params.feedbackType}: ${params.subject}`,
    message: `${params.customerName}: ${params.message}`,
  });

  return {
    id: String(data.id),
    customerId: String(data.customer_id),
    customerName: String(data.customer_name || params.customerName),
    orderId: data.order_id ? String(data.order_id) : undefined,
    feedbackType: String(data.feedback_type),
    subject: String(data.subject),
    message: String(data.message),
    priority: String(data.priority || 'medium'),
    status: String(data.status || 'open'),
    adminResponse: data.admin_response ? String(data.admin_response) : undefined,
    createdAt: String(data.created_at || new Date().toISOString()),
  };
}

export async function fetchCustomerFeedbackFromDB(customerId: string): Promise<CustomerFeedbackItem[]> {
  if (!supabase || !isUuid(customerId)) return [];
  const { data, error } = await supabase
    .from('customer_feedback')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    customerId: String(r.customer_id || ''),
    customerName: String(r.customer_name || ''),
    orderId: r.order_id ? String(r.order_id) : undefined,
    feedbackType: String(r.feedback_type || 'feedback'),
    subject: String(r.subject || ''),
    message: String(r.message || ''),
    priority: String(r.priority || 'medium'),
    status: String(r.status || 'open'),
    adminResponse: r.admin_response ? String(r.admin_response) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
}

export async function requestOrderCancelInDB(params: {
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  reason: string;
}): Promise<CustomerFeedbackItem | null> {
  return submitCustomerFeedbackInDB({
    customerId: params.customerId,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    orderId: params.orderId,
    feedbackType: 'refund_request',
    subject: `Order Cancellation / Refund Request`,
    message: params.reason,
    priority: 'high',
  });
}

export async function updateUserProfileInDB(
  userId: string,
  updates: { name?: string; phone?: string; organization?: string; location?: string; avatar?: string }
): Promise<boolean> {
  if (!supabase || !isUuid(userId)) return false;
  const payload: Record<string, unknown> = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.phone !== undefined) payload.phone = updates.phone;
  if (updates.organization !== undefined) payload.organization = updates.organization;
  if (updates.location !== undefined) payload.location = updates.location;
  if (updates.avatar !== undefined) payload.avatar_url = updates.avatar;
  const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (error) throw new Error(error.message);
  return true;
}
