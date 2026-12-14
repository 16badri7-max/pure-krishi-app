export type AdminRole =
  | 'super_admin'
  | 'operations_admin'
  | 'warehouse_staff'
  | 'agricultural_expert'
  | 'delivery_partner';

export type AnyPlatformRole =
  | AdminRole
  | 'expert'
  | 'buyer'
  | 'farmer'
  | 'customer';

export type AdminModuleKey =
  | 'dashboard'
  | 'customers'
  | 'farmers'
  | 'farmer_verification'
  | 'products'
  | 'orders'
  | 'warehouses'
  | 'inventory'
  | 'experts'
  | 'finance'
  | 'ai_analytics'
  | 'notifications'
  | 'roles'
  | 'audit_logs'
  | 'settings';

export interface AdminUserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatarUrl?: string;
  organization?: string;
  location?: string;
  role: AnyPlatformRole;
  status: 'active' | 'pending' | 'suspended';
  createdAt: string;
  updatedAt?: string;
}

export interface CustomerRecord extends AdminUserProfile {
  totalOrders: number;
  totalSpent: number;
  lastOrderAt?: string | null;
}

export interface CustomerFeedback {
  id: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  orderId?: string;
  productId?: string;
  feedbackType: 'complaint' | 'feedback' | 'refund_request' | 'quality_issue';
  rating?: number;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'dismissed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  adminResponse?: string;
  assignedTo?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface FarmRecord {
  id: string;
  farmerId: string;
  farmName: string;
  village: string;
  district: string;
  state: string;
  totalLandAreaAcres: number;
  cultivatedAreaAcres: number;
  ownershipType: string;
  waterSource: string;
  farmingPractice: string;
  soilType: string;
  soilPh?: number;
  organicCarbonPercentage?: number;
  soilTestLab?: string;
  soilTestDate?: string;
  soilNpkSummary?: string;
  soilTestNotes?: string;
  verificationStatus:
    | 'Verified by Pure Krishi'
    | 'Inspection Scheduled'
    | 'Pending Verification'
    | 'Rejected';
  latitude: number;
  longitude: number;
  photos: string[];
  createdAt: string;
}

export interface CropRecord {
  id: string;
  farmId: string;
  farmerId: string;
  cropName: string;
  variety: string;
  category: string;
  cultivatedAcres: number;
  sowingDate: string;
  expectedHarvestDate: string;
  expectedYieldKg: number;
  actualHarvestKg?: number;
  growthStage: string;
  allocatedToDemandKg: number;
  surplusKg: number;
  healthStatus: 'Excellent' | 'Good' | 'Attention Needed';
}

export interface HarvestBatch {
  id: string;
  farmerId: string;
  farmId: string;
  cropName: string;
  harvestDate: string;
  harvestQuantity: number;
  unit: string;
  expectedGrade: string;
  storageRequirements?: string;
  photos: string[];
  assignedWarehouseId?: string;
  status: 'Harvested' | 'Under Inspection' | 'Approved' | 'Rejected' | 'In Warehouse';
  createdAt: string;
}

export interface FarmerRecord {
  id: string;
  profileId?: string;
  name: string;
  phone: string;
  email?: string;
  village: string;
  district: string;
  state: string;
  totalAcres: number;
  farmingPractices: string;
  mainCrops: string[];
  totalEarnings: number;
  pendingPayment: number;
  verificationStatus: 'pending' | 'under_review' | 'approved' | 'rejected';
  accountStatus: 'active' | 'pending' | 'suspended' | 'rejected';
  verificationNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  kycDocumentUrl?: string;
  marketplaceEnabled?: boolean;
  aiAssistantEnabled?: boolean;
  createdAt: string;
  farms?: FarmRecord[];
  crops?: CropRecord[];
  harvestBatches?: HarvestBatch[];
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon: string;
  displayOrder: number;
  isActive: boolean;
}

export interface ProductRecord {
  id: string;
  categoryId?: string;
  name: string;
  category: string;
  price: number;
  sellingPrice: number;
  mrp?: number;
  unit: string;
  availableQuantity: number;
  imageUrl?: string;
  description?: string;
  nutritionalBenefits: string[];
  farmerId?: string;
  farmId?: string;
  farmerName?: string;
  farmerLocation?: string;
  farmName?: string;
  harvestBatchId?: string;
  verificationBadge?: string;
  approvalStatus: 'draft' | 'pending' | 'approved' | 'rejected' | 'archived';
  isPublished: boolean;
  isActive: boolean;
  isLockedForCustomers: boolean;
  lockedByBuyerName?: string;
  lockedReason?: string;
  lowStockThreshold: number;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductBatchRecord {
  id: string;
  productId: string;
  productName?: string;
  harvestBatchId?: string;
  farmerId?: string;
  farmerName?: string;
  grade: string;
  packedQuantity: number;
  unitPrice: number;
  expiryDate?: string;
  createdAt: string;
}

export interface FarmerProductSubmission {
  id: string;
  farmerId?: string;
  farmId?: string;
  submittedBy?: string;
  farmerName: string;
  submissionType: 'new_product' | 'price_change' | 'description_update' | 'stock_update';
  targetProductId?: string;
  productName: string;
  category: string;
  description?: string;
  images: string[];
  proposedPrice: number;
  unit: string;
  proposedQuantity: number;
  harvestDate?: string;
  organicCertified: boolean;
  farmingNotes?: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdProductId?: string;
  createdAt: string;
}

export interface StockSubmission {
  id: string;
  farmerId?: string;
  submittedBy?: string;
  farmerName: string;
  productId?: string;
  warehouseId?: string;
  harvestBatchId?: string;
  productName: string;
  submittedQuantity: number;
  unit: string;
  harvestDate: string;
  expectedGrade?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface CustomerOrderItem {
  id: string;
  orderId: string;
  productId?: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  farmerId?: string;
  farmerName?: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber?: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  status:
    | 'Order Placed'
    | 'Confirmed'
    | 'Packed'
    | 'Dispatched'
    | 'Out for Delivery'
    | 'Delivered'
    | 'Cancelled';
  paymentMethod?: string;
  paymentStatus?: string;
  deliverySlot?: string;
  warehouseId?: string;
  deliveryPartnerId?: string;
  assignedFarmerId?: string;
  trackingNotes?: string;
  orderDate: string;
  estimatedDelivery?: string;
  items: CustomerOrderItem[];
}

export interface PurchaseOrder {
  id: string;
  buyerId: string;
  buyerName?: string;
  buyerCity?: string;
  orderDate: string;
  deliveryDate: string;
  deliveryAddress: string;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  deliveryPartnerId?: string;
  dispatchTimestamp?: string;
  deliveryTimestamp?: string;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  driverName: string;
  vehicleNumber: string;
  currentLocation?: string;
  estimatedArrival?: string;
  deliveryStatus: 'Assigned' | 'In Transit' | 'Out for Delivery' | 'Delivered' | 'Failed';
  proofOfDeliveryUrl?: string;
  createdAt: string;
}

export interface WarehouseRecord {
  id: string;
  name: string;
  location: string;
  city: string;
  state: string;
  capacityTonnes: number;
  occupiedTonnes: number;
  coldStorageAvailable: boolean;
  contactPerson: string;
  phone: string;
  createdAt: string;
}

export interface WarehouseInventoryItem {
  id: string;
  warehouseId: string;
  productName: string;
  category: string;
  batchId: string;
  farmerName: string;
  grade: string;
  availableQuantityKg: number;
  reservedQuantityKg: number;
  unitPrice: number;
  expiryDate?: string;
  lastUpdated: string;
}

export interface InventoryMovement {
  id: string;
  warehouseId: string;
  movementType:
    | 'Inbound Harvest'
    | 'Order Reservation'
    | 'Dispatch Outbound'
    | 'Adjustment / Loss';
  quantityKg: number;
  batchId?: string;
  referenceOrderId?: string;
  createdBy?: string;
  createdAt: string;
}

export interface ExpertReviewCase {
  id: string;
  farmerId?: string;
  farmerName: string;
  farmerPhone: string;
  cropName: string;
  question: string;
  aiSuggestedAnswer: string;
  confidenceScore: number;
  status: 'Pending Review' | 'In Progress' | 'Resolved';
  assignedExpertId?: string;
  expertResponse?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface QualityInspection {
  id: string;
  harvestBatchId: string;
  inspectorId?: string;
  inspectedAt: string;
  assignedGrade: string;
  brixSugarContent?: number;
  moisturePercentage?: number;
  visualDefectPercentage: number;
  chemicalResidueStatus: string;
  observations: string;
  photos: string[];
  status: 'Approved' | 'Rejected' | 'Needs Re-inspection';
}

export interface PaymentRecord {
  id: string;
  entityType: 'Buyer Inbound' | 'Farmer Disbursement' | 'Customer Checkout' | 'Customer Refund';
  entityId: string;
  amount: number;
  paymentMethod: string;
  status: 'Success' | 'Pending' | 'Failed' | 'Refunded';
  transactionRef: string;
  recordedAt: string;
}

export interface ExpenseRecord {
  id: string;
  category: string;
  amount: number;
  description: string;
  receiptUrl?: string;
  recordedBy?: string;
  expenseDate: string;
}

export interface AiConversation {
  id: string;
  farmerId?: string;
  title: string;
  createdAt: string;
}

export interface AiMessage {
  id: string;
  conversationId?: string;
  sender: 'farmer' | 'ai' | 'expert';
  content: string;
  confidenceScore?: number;
  needsExpertReview: boolean;
  expertReviewed: boolean;
  createdAt: string;
}

export interface AdminNotification {
  id: string;
  recipientId?: string;
  recipientRole?: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId?: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface RolePermissionConfig {
  role: string;
  label: string;
  description: string;
  permissions: AdminModuleKey[];
}

export interface EmployeeRecord {
  id: string;
  profileId?: string;
  fullName: string;
  email: string;
  phone?: string;
  roleTitle: string;
  department: string;
  accessRole: AnyPlatformRole;
  assignedWarehouseId?: string;
  status: 'active' | 'on_leave' | 'inactive';
  joinedAt: string;
}

export interface PlatformSettingsMap {
  deliveryFee: { standard: number; free_above: number };
  inventoryAlerts: { low_stock_threshold_kg: number; auto_lock_zero_stock: boolean };
  orderWorkflow: {
    require_admin_approval_for_products: boolean;
    require_admin_approval_for_stock: boolean;
  };
}

export interface BuyerRequirementItemRecord {
  id: string;
  requirementId: string;
  productName: string;
  category: string;
  requiredQuantity: number;
  unit: string;
  frequency: string;
  expectedPriceRange?: string;
  qualityGrade: string;
  organicRequirement: string;
  requiredDeliveryDate: string;
  allocatedFarmerQuantity: number;
  status: 'Pending' | 'Sourced' | 'Partially Sourced' | 'Fulfilled';
}

export interface BuyerRequirementRecord {
  id: string;
  buyerId: string;
  buyerName: string;
  deliveryLocation: string;
  additionalInstructions?: string;
  status: 'Submitted' | 'Under Review' | 'Quoted' | 'Farmer Matched' | 'Fulfilled';
  submittedAt: string;
  items: BuyerRequirementItemRecord[];
}

export interface FarmerAllocationRecord {
  id: string;
  requirementItemId?: string;
  cropRecordId?: string;
  farmerId: string;
  farmerName?: string;
  productName?: string;
  allocatedQuantityKg: number;
  targetHarvestDate: string;
  estimatedDeliveryDate: string;
  status: 'Proposed' | 'Confirmed' | 'Cultivation Tracked' | 'Harvested & Dispatched';
  createdAt: string;
}

export interface SupplyAgreementRecord {
  id: string;
  buyerId: string;
  buyerName?: string;
  productsSummary: string;
  agreedQuantityMonthly: number;
  unit: string;
  estimatedValueMonthly: number;
  deliveryFrequency: string;
  qualityStandard: string;
  startDate: string;
  endDate: string;
  paymentTerms: string;
  deliveryLocation: string;
  status: 'Draft' | 'Sent for Review' | 'Authorized & Signed' | 'Active' | 'Completed' | 'Terminated';
}

export interface SidebarLiveBadges {
  pendingFarmers: number;
  pendingProducts: number;
  pendingStock: number;
  activeOrders: number;
  openComplaints: number;
  pendingExperts: number;
  supermarketDemands: number;
  unreadNotifications: number;
}
