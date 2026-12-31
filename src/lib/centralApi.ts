import { centralBackendUrl, getSupabaseSession, isSupabaseConfigured } from './supabase';
import {
  approveStockSubmissionViaRPC,
  commitFarmerAllocationInDB,
  createCropInDB,
  createFarmInDB,
  createHarvestBatchInDB,
  createProductInDB,
  deleteProductInDB,
  fetchAllProductsForAdminFromDB,
  fetchApprovedProductsFromDB,
  fetchAuditLogsFromDB,
  fetchCategoriesFromDB,
  fetchCustomerFeedbackFromDB,
  fetchCustomerOrdersFromDB,
  fetchEmployeesFromDB,
  fetchFarmerWorkspaceFromDB,
  fetchPlatformSettingsFromDB,
  isUuid,
  placeCustomerOrderViaRPC,
  requestOrderCancelInDB,
  reviewSubmissionViaRPC,
  submitCustomerFeedbackInDB,
  submitExpertReviewInDB,
  submitFarmerProductInDB,
  submitStockUpdateInDB,
  syncFarmerProfileInDB,
  updateProductInDB,
  updateUserProfileInDB,
  type CustomerFeedbackItem,
} from './database';
import { store } from '../services/store';
import type {
  BulkBusinessProfile,
  BulkCustomerOrder,
  BulkQuoteRequest,
  CropRecord,
  CustomerOrder,
  DeliveryRecord,
  EmployeeRecord,
  Farm,
  Farmer,
  FarmerProductSubmission,
  HarvestBatch,
  PlatformSettings,
  ProductCategory,
  ProductListing,
  StockSubmission,
  UserProfile,
  UserRole,
} from '../types';

export type { CustomerFeedbackItem };

const TOKEN_STORAGE_KEY = 'pure_krishi_api_token_v1';

export function getBackendToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setBackendToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function resolveAuthToken(): Promise<string | null> {
  const direct = getBackendToken();
  if (direct) return direct;
  try {
    const session = await getSupabaseSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function callBackend<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  if (!centralBackendUrl) return null;
  const token = await resolveAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${centralBackendUrl.replace(/\/$/, '')}/api/v1${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(errText || `Backend error (${res.status})`);
  }
  return (await res.json()) as T;
}

function normalizeRemoteProduct(row: Record<string, unknown>): ProductListing {
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    category: (row.category as ProductListing['category']) || 'Vegetables',
    price: Number(row.price ?? 0),
    sellingPrice: Number(row.sellingPrice ?? row.selling_price ?? row.price ?? 0),
    mrp: row.mrp != null ? Number(row.mrp) : undefined,
    unit: String(row.unit || 'kg'),
    availableQuantity: Number(row.availableQuantity ?? row.available_quantity ?? 0),
    farmerId: (row.farmerId || row.farmer_id) ? String(row.farmerId || row.farmer_id) : undefined,
    farmerName: String(row.farmerName || row.farmer_name || 'Pure Krishi Partner Farmer'),
    farmerLocation: String(row.farmerLocation || row.farmer_location || 'India'),
    farmName: String(row.farmName || row.farm_name || 'Verified Organic Farm'),
    harvestBatchId: String(row.harvestBatchId || row.harvest_batch_id || 'BAT-VERIFIED'),
    verificationBadge: String(row.verificationBadge || row.verification_badge || 'NPOP Organic Certified'),
    imageUrl: String(
      row.imageUrl ||
        row.image_url ||
        (Array.isArray(row.images) && row.images[0]) ||
        'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80'
    ),
    description: String(row.description || ''),
    nutritionalBenefits: Array.isArray(row.nutritionalBenefits || row.nutritional_benefits)
      ? ((row.nutritionalBenefits || row.nutritional_benefits) as string[])
      : [],
    isActive: row.isActive !== undefined ? Boolean(row.isActive) : Boolean(row.is_active ?? true),
    isPublished: row.isPublished !== undefined ? Boolean(row.isPublished) : Boolean(row.is_published ?? true),
    approvalStatus: ((row.approvalStatus || row.approval_status) as ProductListing['approvalStatus']) || 'approved',
    updatedAt: row.updatedAt || row.updated_at ? String(row.updatedAt || row.updated_at) : undefined,
  };
}

function assertRole(allowed: UserRole[], action: string) {
  const role = store.getState().currentUser.role;
  if (!allowed.includes(role)) {
    throw new Error(`Unauthorized (${role}): You do not have permission to ${action}.`);
  }
}

/**
 * Central API Gateway connecting Customer, Admin, and Farmer interfaces
 * through a single authorized backend / database pipeline.
 * Frontends never invoke each other directly.
 */
export const centralApi = {
  // ── CUSTOMER OPERATIONS ─────────────────────────────────────────────────
  async getApprovedCatalogue(): Promise<ProductListing[]> {
    if (centralBackendUrl) {
      try {
        const remote = await callBackend<Array<Record<string, unknown>>>('/products');
        if (Array.isArray(remote)) {
          const normalized = remote.map(normalizeRemoteProduct);
          store.hydrateFromRemote({ products: normalized });
          return normalized;
        }
      } catch {
        // fall through to Supabase / local store
      }
    }
    if (isSupabaseConfigured) {
      const dbProducts = await fetchApprovedProductsFromDB();
      if (dbProducts !== null) {
        store.hydrateFromRemote({ products: dbProducts });
        return dbProducts;
      }
    }
    return store
      .getState()
      .products.filter(
        p => p.isActive !== false && p.isPublished !== false && (p.approvalStatus ?? 'approved') === 'approved'
      );
  },

  async placeCustomerOrder(params: {
    shippingAddress: string;
    customerPhone: string;
    paymentMethod?: 'upi' | 'cod' | 'card' | 'netbanking';
    deliverySlot?: string;
    idempotencyKey?: string;
  }): Promise<CustomerOrder> {
    const state = store.getState();
    const paymentMethod = params.paymentMethod || 'upi';
    const deliverySlot = params.deliverySlot || 'Tomorrow Morning (07:00 AM - 10:00 AM)';
    const idempotencyKey = params.idempotencyKey || `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const liveConnected = Boolean(centralBackendUrl || isSupabaseConfigured);

    if (liveConnected) {
      const token = await resolveAuthToken();
      if (!token) {
        throw new Error('Please log in with your Customer email account before placing an order so it reaches Pure Krishi Admin.');
      }
      if (!state.cart.every(i => isUuid(i.product.id))) {
        throw new Error(
          'Your cart contains an offline demo item instead of a live Admin-published product. Refresh the catalogue and add a live product.',
        );
      }

      let rpcResult: Record<string, unknown> | null = null;
      if (centralBackendUrl) {
        rpcResult = await callBackend<Record<string, unknown>>('/orders', {
          method: 'POST',
          body: JSON.stringify({
            customerName: state.currentUser.name,
            shippingAddress: params.shippingAddress,
            customerPhone: params.customerPhone,
            paymentMethod,
            deliverySlot,
            idempotencyKey,
            items: state.cart.map(i => ({ productId: i.product.id, quantity: i.quantity })),
          }),
        });
      } else {
        rpcResult = await placeCustomerOrderViaRPC({
          customerName: state.currentUser.name,
          customerPhone: params.customerPhone,
          shippingAddress: params.shippingAddress,
          paymentMethod,
          deliverySlot,
          items: state.cart.map(i => ({ product_id: i.product.id, quantity: i.quantity })),
          idempotencyKey,
        });
      }

      const placedOrder = store.checkoutCustomerOrder(params.shippingAddress, params.customerPhone, {
        paymentMethod,
        deliverySlot,
        idempotencyKey,
      });

      const serverOrderId = rpcResult?.order_number ? String(rpcResult.order_number) : undefined;
      const serverDbId = rpcResult?.id ? String(rpcResult.id) : undefined;
      const serverPaymentStatus =
        (rpcResult?.payment_status as CustomerOrder['paymentStatus']) || 'Pending';

      await Promise.all([
        this.getApprovedCatalogue().catch(() => []),
        this.syncCustomerOrders().catch(() => []),
      ]);

      const remoteMatch = serverOrderId
        ? store.getState().customerOrders.find(o => o.id === serverOrderId || o.dbId === serverDbId)
        : store.getState().customerOrders[0];

      return (
        remoteMatch || {
          ...placedOrder,
          id: serverOrderId || placedOrder.id,
          dbId: serverDbId || placedOrder.dbId,
          subtotal: rpcResult?.subtotal != null ? Number(rpcResult.subtotal) : placedOrder.subtotal,
          deliveryFee:
            rpcResult?.delivery_fee != null ? Number(rpcResult.delivery_fee) : placedOrder.deliveryFee,
          totalAmount:
            rpcResult?.total_amount != null ? Number(rpcResult.total_amount) : placedOrder.totalAmount,
          paymentMethod:
            (rpcResult?.payment_method as CustomerOrder['paymentMethod']) || paymentMethod,
          paymentStatus: serverPaymentStatus,
          deliverySlot: rpcResult?.delivery_slot ? String(rpcResult.delivery_slot) : deliverySlot,
        }
      );
    }

    return store.checkoutCustomerOrder(params.shippingAddress, params.customerPhone, {
      paymentMethod,
      deliverySlot,
      idempotencyKey,
    });
  },

  async placeBulkOrder(params: {
    businessName: string;
    businessType: BulkBusinessProfile['businessType'];
    contactPerson: string;
    phone: string;
    deliveryAddress: string;
    requiredDeliveryDate: string;
    deliveryType: 'one_time' | 'recurring';
    recurringFrequency?: BulkCustomerOrder['recurringFrequency'];
    orderNotes?: string;
  }): Promise<BulkCustomerOrder> {
    const state = store.getState();
    const idempotencyKey = `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (centralBackendUrl && getBackendToken()) {
      await callBackend('/orders/bulk', {
        method: 'POST',
        body: JSON.stringify({
          ...params,
          idempotencyKey,
          items: state.bulkCart.map(i => ({ productId: i.product.id, quantity: i.quantity })),
        }),
      });
    } else if (isSupabaseConfigured) {
      try {
        await placeCustomerOrderViaRPC({
          customerName: `${params.businessName} (${params.contactPerson})`,
          customerPhone: params.phone,
          shippingAddress: params.deliveryAddress,
          paymentMethod: 'invoice',
          deliverySlot: `${params.deliveryType === 'recurring' ? `Recurring (${params.recurringFrequency || 'weekly'})` : 'One-Time'} • ${params.requiredDeliveryDate}`,
          items: state.bulkCart.map(i => ({ product_id: i.product.id, quantity: i.quantity })),
          idempotencyKey,
        });
      } catch (err) {
        const hasUuid = state.bulkCart.every(i => /^[0-9a-f-]{36}$/i.test(i.product.id));
        if (hasUuid) throw err;
      }
    }

    return store.placeBulkOrder(params);
  },

  async submitBulkQuote(
    params: Omit<BulkQuoteRequest, 'id' | 'customerId' | 'status' | 'createdAt'>
  ): Promise<BulkQuoteRequest> {
    if (centralBackendUrl && getBackendToken()) {
      try {
        await callBackend('/orders/bulk-quote', {
          method: 'POST',
          body: JSON.stringify(params),
        });
      } catch {
        // fall through to local persistent store
      }
    }
    return store.submitBulkQuote(params);
  },

  async syncCustomerOrders(): Promise<CustomerOrder[]> {
    const user = store.getState().currentUser;
    if (isSupabaseConfigured && isUuid(user.id)) {
      const dbOrders = await fetchCustomerOrdersFromDB(user.id);
      if (dbOrders) {
        store.hydrateFromRemote({ customerOrders: dbOrders });
        return dbOrders;
      }
    }
    return store.getState().customerOrders.filter(
      o => o.customerId === user.id || user.role === 'super_admin' || user.role === 'operations_admin'
    );
  },

  async getCustomerFeedback(): Promise<CustomerFeedbackItem[]> {
    const user = store.getState().currentUser;
    if (centralBackendUrl && (await resolveAuthToken())) {
      try {
        const res = await callBackend<Array<Record<string, unknown>>>('/orders/feedback');
        if (Array.isArray(res)) {
          return res.map(r => ({
            id: String(r.id),
            customerId: String(r.customer_id || user.id),
            customerName: String(r.customer_name || user.name),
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
      } catch {
        // fallback to direct DB
      }
    }
    if (isSupabaseConfigured && isUuid(user.id)) {
      return fetchCustomerFeedbackFromDB(user.id);
    }
    return [];
  },

  async submitCustomerFeedback(params: {
    orderId?: string;
    feedbackType: 'complaint' | 'refund_request' | 'feedback' | 'product_review';
    subject: string;
    message: string;
    priority?: 'low' | 'medium' | 'high';
  }): Promise<CustomerFeedbackItem> {
    const user = store.getState().currentUser;
    if (centralBackendUrl && (await resolveAuthToken())) {
      const created = await callBackend<Record<string, unknown>>('/orders/feedback', {
        method: 'POST',
        body: JSON.stringify({
          customerName: user.name,
          customerEmail: user.email,
          customerPhone: user.phone,
          ...params,
        }),
      });
      if (created) {
        return {
          id: String(created.id),
          customerId: String(created.customer_id || user.id),
          customerName: String(created.customer_name || user.name),
          orderId: created.order_id ? String(created.order_id) : undefined,
          feedbackType: String(created.feedback_type || params.feedbackType),
          subject: String(created.subject || params.subject),
          message: String(created.message || params.message),
          priority: String(created.priority || params.priority || 'medium'),
          status: String(created.status || 'open'),
          createdAt: String(created.created_at || new Date().toISOString()),
        };
      }
    }
    if (isSupabaseConfigured && isUuid(user.id)) {
      const dbTicket = await submitCustomerFeedbackInDB({
        customerId: user.id,
        customerName: user.name,
        customerEmail: user.email,
        customerPhone: user.phone,
        ...params,
      });
      if (dbTicket) return dbTicket;
    }

    store.addNotification({
      recipientRole: 'super_admin',
      title: `Customer ${params.feedbackType}: ${params.subject}`,
      message: `${user.name}: ${params.message}`,
      type: 'alert',
    });
    return {
      id: `tkt-${Date.now()}`,
      customerId: user.id,
      customerName: user.name,
      orderId: params.orderId,
      feedbackType: params.feedbackType,
      subject: params.subject,
      message: params.message,
      priority: params.priority || 'medium',
      status: 'open',
      createdAt: new Date().toISOString(),
    };
  },

  async requestOrderCancellation(order: CustomerOrder, reason: string): Promise<CustomerFeedbackItem> {
    const user = store.getState().currentUser;
    const targetOrderId = order.dbId || order.id;

    if (centralBackendUrl && (await resolveAuthToken()) && isUuid(targetOrderId)) {
      const created = await callBackend<Record<string, unknown>>(`/orders/${targetOrderId}/cancel-request`, {
        method: 'POST',
        body: JSON.stringify({
          reason,
          customerName: user.name,
          customerPhone: order.customerPhone || user.phone,
        }),
      });
      if (created) {
        return {
          id: String(created.id),
          customerId: user.id,
          customerName: user.name,
          orderId: targetOrderId,
          feedbackType: 'refund_request',
          subject: `Cancellation Request for ${order.id}`,
          message: reason,
          priority: 'high',
          status: 'open',
          createdAt: String(created.created_at || new Date().toISOString()),
        };
      }
    }

    if (isSupabaseConfigured && isUuid(user.id) && isUuid(targetOrderId)) {
      const dbTicket = await requestOrderCancelInDB({
        orderId: targetOrderId,
        customerId: user.id,
        customerName: user.name,
        customerPhone: order.customerPhone || user.phone,
        reason,
      });
      if (dbTicket) return dbTicket;
    }

    return this.submitCustomerFeedback({
      feedbackType: 'refund_request',
      subject: `Cancellation / Refund Request for ${order.id}`,
      message: reason,
      priority: 'high',
    });
  },

  async updateProfile(updates: {
    name?: string;
    phone?: string;
    organization?: string;
    location?: string;
    avatar?: string;
  }): Promise<UserProfile> {
    const current = store.getState().currentUser;
    const nextUser: UserProfile = {
      ...current,
      name: updates.name?.trim() || current.name,
      phone: updates.phone?.trim() || current.phone,
      organization: updates.organization?.trim() || current.organization,
      location: updates.location?.trim() || current.location,
      avatar: updates.avatar || current.avatar,
    };
    if (isSupabaseConfigured && isUuid(current.id)) {
      try {
        await updateUserProfileInDB(current.id, updates);
      } catch {
        // Keep optimistic UI state updated
      }
    }
    store.setCurrentUser(nextUser);
    return nextUser;
  },

  // ── FARMER OPERATIONS (SUBMIT REQUESTS ONLY — NEVER LIVE CATALOGUE) ─────
  async registerFarmerProfile(params: {
    profileId?: string;
    name: string;
    email: string;
    phone?: string;
    village?: string;
    district?: string;
    state?: string;
    totalAcres?: number;
    farmingPractices?: string;
  }): Promise<Farmer | null> {
    let remoteFarmer: Farmer | null = null;
    if (centralBackendUrl && (await resolveAuthToken())) {
      try {
        const res = await callBackend<Record<string, unknown>>('/farmers/register-profile', {
          method: 'POST',
          body: JSON.stringify(params),
        });
        if (res && res.id) {
          remoteFarmer = {
            id: String(res.id),
            profileId: res.profile_id ? String(res.profile_id) : params.profileId,
            name: String(res.name || params.name),
            phone: String(res.phone || params.phone || '+91 90000 00000'),
            email: String(res.email || params.email),
            village: String(res.village || params.village || 'Dindori'),
            district: String(res.district || params.district || 'Nashik'),
            state: String(res.state || params.state || 'Maharashtra'),
            totalAcres: Number(res.total_acres ?? params.totalAcres ?? 4),
            farmingPractices: String(res.farming_practices || params.farmingPractices || 'Certified Organic (NPOP)'),
            mainCrops: Array.isArray(res.main_crops) ? (res.main_crops as string[]) : ['Vegetables'],
            totalEarnings: Number(res.total_earnings ?? 0),
            pendingPayment: Number(res.pending_payment ?? 0),
            marketplaceEnabled: res.marketplace_enabled !== false,
            aiAssistantEnabled: res.ai_assistant_enabled !== false,
            verificationStatus: String(res.verification_status || 'pending'),
            accountStatus: String(res.account_status || 'pending'),
            farms: [],
            createdAt: String(res.created_at || new Date().toISOString()),
          };
        }
      } catch {
        // fall through to direct Supabase sync
      }
    }
    if (!remoteFarmer && isSupabaseConfigured && params.profileId) {
      try {
        remoteFarmer = await syncFarmerProfileInDB({ ...params, profileId: params.profileId });
      } catch {
        // fall through to local store
      }
    }
    if (remoteFarmer) {
      const existing = store.getState().farmers.filter(
        f => f.id !== remoteFarmer!.id && f.email.toLowerCase() !== remoteFarmer!.email.toLowerCase()
      );
      store.hydrateFromRemote({ farmers: [remoteFarmer, ...existing] });
    }
    return remoteFarmer;
  },

  async syncFarmerWorkspace(): Promise<void> {
    const user = store.getState().currentUser;
    if (!isSupabaseConfigured || !isUuid(user.id)) return;

    const remote = await fetchFarmerWorkspaceFromDB(user.id);
    if (!remote) return;

    const patch: Partial<ReturnType<typeof store.getState>> = {};
    if (remote.farmer) {
      const others = store.getState().farmers.filter(
        f => f.id !== remote.farmer!.id && f.email.toLowerCase() !== remote.farmer!.email.toLowerCase()
      );
      patch.farmers = [remote.farmer, ...others];
    }
    if (remote.farms) patch.farms = remote.farms;
    if (remote.crops) patch.crops = remote.crops;
    if (remote.harvestBatches) patch.harvestBatches = remote.harvestBatches;
    if (remote.requirements) patch.requirements = remote.requirements;
    if (remote.allocations) patch.allocations = remote.allocations;
    if (remote.productSubmissions) patch.productSubmissions = remote.productSubmissions;
    if (remote.stockSubmissions) patch.stockSubmissions = remote.stockSubmissions;
    if (remote.expertReviews) patch.expertReviews = remote.expertReviews;
    if (remote.notifications) patch.notifications = remote.notifications;
    if (Object.keys(patch).length > 0) store.hydrateFromRemote(patch);
  },

  async createFarmerFarm(farm: Omit<Farm, 'id'>): Promise<Farm> {
    if (centralBackendUrl && (await resolveAuthToken()) && isUuid(farm.farmerId)) {
      const created = await callBackend<Record<string, unknown>>('/farmers/farms', {
        method: 'POST',
        body: JSON.stringify(farm),
      });
      if (created && created.id) {
        const mapped = { ...farm, id: String(created.id) };
        const st = store.getState();
        store.hydrateFromRemote({
          farms: [mapped, ...st.farms],
          farmers: st.farmers.map(f => (f.id === farm.farmerId ? { ...f, farms: [...f.farms, mapped] } : f)),
        });
        return mapped;
      }
    }
    if (isSupabaseConfigured && isUuid(farm.farmerId)) {
      const dbFarm = await createFarmInDB(farm);
      if (dbFarm) {
        const st = store.getState();
        store.hydrateFromRemote({
          farms: [dbFarm, ...st.farms],
          farmers: st.farmers.map(f => (f.id === farm.farmerId ? { ...f, farms: [...f.farms, dbFarm] } : f)),
        });
        return dbFarm;
      }
    }
    return store.addFarm(farm);
  },

  async createFarmerCrop(
    crop: Omit<CropRecord, 'id' | 'actualHarvestKg' | 'allocatedToDemandKg' | 'surplusKg'>
  ): Promise<CropRecord> {
    if (centralBackendUrl && (await resolveAuthToken()) && isUuid(crop.farmerId)) {
      const created = await callBackend<Record<string, unknown>>('/farmers/crops', {
        method: 'POST',
        body: JSON.stringify(crop),
      });
      if (created && created.id) {
        const mapped: CropRecord = {
          ...crop,
          id: String(created.id),
          actualHarvestKg: 0,
          allocatedToDemandKg: 0,
          surplusKg: crop.expectedYieldKg,
        };
        store.hydrateFromRemote({ crops: [mapped, ...store.getState().crops] });
        return mapped;
      }
    }
    if (isSupabaseConfigured && isUuid(crop.farmerId) && isUuid(crop.farmId)) {
      const dbCrop = await createCropInDB(crop);
      if (dbCrop) {
        store.hydrateFromRemote({ crops: [dbCrop, ...store.getState().crops] });
        return dbCrop;
      }
    }
    return store.addCropRecord(crop);
  },

  async submitHarvestBatch(batch: Omit<HarvestBatch, 'id' | 'status'>): Promise<HarvestBatch> {
    if (centralBackendUrl && (await resolveAuthToken()) && isUuid(batch.farmerId)) {
      const created = await callBackend<Record<string, unknown>>('/farmers/harvest-batches', {
        method: 'POST',
        body: JSON.stringify(batch),
      });
      if (created && created.id) {
        const mapped: HarvestBatch = { ...batch, id: String(created.id), status: 'Harvested' };
        store.hydrateFromRemote({ harvestBatches: [mapped, ...store.getState().harvestBatches] });
        return mapped;
      }
    }
    if (isSupabaseConfigured && isUuid(batch.farmerId) && isUuid(batch.farmId)) {
      const dbBatch = await createHarvestBatchInDB(batch);
      if (dbBatch) {
        store.hydrateFromRemote({ harvestBatches: [dbBatch, ...store.getState().harvestBatches] });
        return dbBatch;
      }
    }
    return store.logHarvestBatch(batch);
  },

  async commitFarmerDemand(
    requirementItemId: string,
    cropRecordId: string,
    farmerId: string,
    committedKg: number
  ) {
    const activeFarmer = store.getState().farmers.find(f => f.id === farmerId);
    if (activeFarmer?.marketplaceEnabled === false) {
      throw new Error('Commercial supplier marketplace access is currently paused by Admin. AI Farming Tools remain active.');
    }
    const crop = store.getState().crops.find(c => c.id === cropRecordId);
    const req = store.getState().requirements.find(r => r.items.some(i => i.id === requirementItemId));
    const reqItem = req?.items.find(i => i.id === requirementItemId);
    if (centralBackendUrl && (await resolveAuthToken()) && isUuid(requirementItemId)) {
      await callBackend('/farmers/allocations', {
        method: 'POST',
        body: JSON.stringify({
          requirementItemId,
          cropRecordId: isUuid(cropRecordId) ? cropRecordId : undefined,
          allocatedQuantityKg: committedKg,
          targetHarvestDate: crop?.expectedHarvestDate,
          estimatedDeliveryDate: reqItem?.requiredDeliveryDate,
        }),
      });
    } else if (isSupabaseConfigured && isUuid(requirementItemId) && isUuid(farmerId)) {
      await commitFarmerAllocationInDB({
        requirementItemId,
        cropRecordId,
        farmerId,
        allocatedQuantityKg: committedKg,
        targetHarvestDate: crop?.expectedHarvestDate || new Date().toISOString().split('T')[0],
        estimatedDeliveryDate: reqItem?.requiredDeliveryDate || new Date().toISOString().split('T')[0],
      });
    }
    return store.farmerCommitDemand(requirementItemId, cropRecordId, farmerId, committedKg);
  },

  async submitExpertReview(params: {
    farmerId: string;
    farmerName: string;
    farmerPhone: string;
    cropName: string;
    question: string;
    aiSuggestedAnswer: string;
    confidenceScore: number;
  }) {
    if (centralBackendUrl && (await resolveAuthToken())) {
      try {
        await callBackend('/farmers/expert-reviews', {
          method: 'POST',
          body: JSON.stringify(params),
        });
      } catch {
        // Fallback to direct DB or local store
      }
    } else if (isSupabaseConfigured) {
      try {
        await submitExpertReviewInDB(params);
      } catch {
        // AI Assistant & expert escalation always succeed even before farmer onboarding
      }
    }
    return store.escalateToExpert(
      params.farmerId,
      params.farmerName,
      params.farmerPhone,
      params.cropName,
      params.question,
      params.aiSuggestedAnswer,
      params.confidenceScore
    );
  },

  async submitProductForApproval(
    submission: Omit<FarmerProductSubmission, 'id' | 'status' | 'createdAt'>
  ): Promise<FarmerProductSubmission> {
    assertRole(['farmer', 'super_admin', 'operations_admin'], 'submit agricultural products for review');
    const activeFarmer = store.getState().farmers.find(f => f.id === submission.farmerId);
    if (activeFarmer?.marketplaceEnabled === false) {
      throw new Error('Commercial product submissions are paused for this supplier account. You can continue using AI Farming Tools and Expert Support.');
    }
    const userId = store.getState().currentUser.id;

    if (centralBackendUrl && (await resolveAuthToken())) {
      await callBackend('/submissions', {
        method: 'POST',
        body: JSON.stringify(submission),
      });
    } else if (isSupabaseConfigured) {
      try {
        await submitFarmerProductInDB(submission, userId);
      } catch {
        // Preserve offline fallback if FK is local seed ID
      }
    }
    return store.farmerSubmitProduct(submission);
  },

  async submitStockForApproval(
    submission: Omit<StockSubmission, 'id' | 'status' | 'createdAt'>
  ): Promise<StockSubmission> {
    assertRole(['farmer', 'super_admin', 'operations_admin'], 'submit stock availability updates');
    const activeFarmer = store.getState().farmers.find(f => f.id === submission.farmerId);
    if (activeFarmer?.marketplaceEnabled === false) {
      throw new Error('Commercial stock updates are paused for this supplier account. AI Farming Tools remain available.');
    }
    const userId = store.getState().currentUser.id;

    if (centralBackendUrl && (await resolveAuthToken())) {
      await callBackend('/farmers/stock-submissions', {
        method: 'POST',
        body: JSON.stringify(submission),
      });
    } else if (isSupabaseConfigured) {
      try {
        await submitStockUpdateInDB(submission, userId);
      } catch {
        // Preserve offline fallback if FK is local seed ID
      }
    }
    return store.farmerSubmitStockUpdate(submission);
  },

  // ── ADMIN OPERATIONS (CENTRAL AUTHORITY) ────────────────────────────────
  async syncAdminWorkspace(): Promise<void> {
    assertRole(['super_admin', 'operations_admin'], 'sync central admin workspace');
    if (!isSupabaseConfigured) return;

    const [products, categories, orders, auditLogs, employees, settings] = await Promise.all([
      fetchAllProductsForAdminFromDB(),
      fetchCategoriesFromDB(),
      fetchCustomerOrdersFromDB(),
      fetchAuditLogsFromDB(),
      fetchEmployeesFromDB(),
      fetchPlatformSettingsFromDB(),
    ]);

    const patch: Partial<ReturnType<typeof store.getState>> = {};
    if (products && products.length > 0) patch.products = products;
    if (categories && categories.length > 0) patch.categories = categories;
    if (orders && orders.length > 0) patch.customerOrders = orders;
    if (auditLogs && auditLogs.length > 0) patch.auditLogs = auditLogs;
    if (employees && employees.length > 0) patch.employees = employees;
    if (settings) patch.platformSettings = settings;
    if (Object.keys(patch).length > 0) store.hydrateFromRemote(patch);
  },

  async adminCreateProduct(input: Omit<ProductListing, 'id' | 'updatedAt'>): Promise<ProductListing> {
    assertRole(['super_admin', 'operations_admin'], 'create live catalogue products');
    if (centralBackendUrl && getBackendToken()) {
      await callBackend('/products', { method: 'POST', body: JSON.stringify(input) });
    } else if (isSupabaseConfigured) {
      try {
        await createProductInDB(input);
      } catch {
        // fallback if offline user
      }
    }
    return store.adminCreateProduct(input);
  },

  async adminUpdateProduct(productId: string, updates: Partial<ProductListing>): Promise<ProductListing | null> {
    assertRole(['super_admin', 'operations_admin'], 'update live catalogue products');
    if (centralBackendUrl && getBackendToken()) {
      await callBackend(`/products/${productId}`, { method: 'PATCH', body: JSON.stringify(updates) });
    } else if (isSupabaseConfigured && /^[0-9a-f-]{36}$/i.test(productId)) {
      await updateProductInDB(productId, updates);
    }
    return store.adminUpdateProduct(productId, updates);
  },

  async adminToggleProductPublish(productId: string): Promise<void> {
    assertRole(['super_admin', 'operations_admin'], 'publish or unpublish products');
    store.adminToggleProductPublish(productId);
    const updated = store.getState().products.find(p => p.id === productId);
    if (updated && isSupabaseConfigured && /^[0-9a-f-]{36}$/i.test(productId)) {
      await updateProductInDB(productId, {
        isPublished: updated.isPublished,
        isActive: updated.isActive,
        approvalStatus: updated.approvalStatus,
      });
    }
  },

  async adminDeleteProduct(productId: string): Promise<void> {
    assertRole(['super_admin', 'operations_admin'], 'delete catalogue products');
    if (centralBackendUrl && getBackendToken()) {
      await callBackend(`/products/${productId}`, { method: 'DELETE' });
    } else if (isSupabaseConfigured && /^[0-9a-f-]{36}$/i.test(productId)) {
      await deleteProductInDB(productId);
    }
    store.adminDeleteProduct(productId);
  },

  async adminReviewProductSubmission(
    submissionId: string,
    decision: 'approved' | 'rejected' | 'under_review',
    options?: {
      adminNotes?: string;
      overridePrice?: number;
      overrideQuantity?: number;
      overrideName?: string;
      overrideDescription?: string;
    }
  ): Promise<FarmerProductSubmission | null> {
    assertRole(['super_admin', 'operations_admin'], 'approve or reject farmer product submissions');
    if (centralBackendUrl && getBackendToken()) {
      await callBackend(`/submissions/${submissionId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, ...options }),
      });
    } else if (isSupabaseConfigured && /^[0-9a-f-]{36}$/i.test(submissionId)) {
      await reviewSubmissionViaRPC(submissionId, decision, options);
    }
    return store.adminReviewProductSubmission(submissionId, decision, options);
  },

  async adminReviewStockSubmission(
    submissionId: string,
    decision: 'approved' | 'rejected',
    adminNotes?: string
  ): Promise<StockSubmission | null> {
    assertRole(['super_admin', 'operations_admin'], 'approve or reject stock updates');
    if (centralBackendUrl && getBackendToken()) {
      await callBackend(`/admin/stock-submissions/${submissionId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ decision, adminNotes }),
      });
    } else if (isSupabaseConfigured && /^[0-9a-f-]{36}$/i.test(submissionId)) {
      await approveStockSubmissionViaRPC(submissionId, decision, adminNotes);
    }
    return store.adminReviewStockSubmission(submissionId, decision, adminNotes);
  },

  adminSaveCategory(category: Omit<ProductCategory, 'id' | 'createdAt' | 'slug'> & { id?: string }): ProductCategory {
    assertRole(['super_admin', 'operations_admin'], 'manage categories');
    return store.adminSaveCategory(category);
  },

  adminToggleCategory(categoryId: string) {
    assertRole(['super_admin', 'operations_admin'], 'toggle categories');
    store.adminToggleCategory(categoryId);
  },

  adminUpdateCustomerOrder(
    orderId: string,
    updates: Partial<Pick<CustomerOrder, 'status' | 'assignedWarehouseId' | 'assignedFarmerName' | 'deliveryPartnerName' | 'trackingNotes'>>
  ) {
    assertRole(['super_admin', 'operations_admin'], 'update customer order fulfilment');
    store.adminUpdateCustomerOrder(orderId, updates);
  },

  adminUpdateDeliveryStatus(
    deliveryId: string,
    status: DeliveryRecord['status'],
    driverName?: string,
    vehicleNumber?: string,
    currentLocation?: string
  ) {
    assertRole(['super_admin', 'operations_admin'], 'manage delivery tracking');
    store.adminUpdateDeliveryStatus(deliveryId, status, driverName, vehicleNumber, currentLocation);
  },

  adminToggleCustomerStatus(customerId: string) {
    assertRole(['super_admin', 'operations_admin'], 'manage customer account status');
    store.adminToggleCustomerStatus(customerId);
  },

  adminAddEmployee(emp: Omit<EmployeeRecord, 'id'>): EmployeeRecord {
    assertRole(['super_admin', 'operations_admin'], 'add employees');
    return store.adminAddEmployee(emp);
  },

  adminUpdateEmployeeStatus(employeeId: string, status: EmployeeRecord['status']) {
    assertRole(['super_admin', 'operations_admin'], 'update employee status');
    store.adminUpdateEmployeeStatus(employeeId, status);
  },

  adminUpdateSettings(settings: Partial<PlatformSettings>) {
    assertRole(['super_admin', 'operations_admin'], 'update system settings');
    store.adminUpdateSettings(settings);
  },
};
