export type UserRole = 
  | 'super_admin'
  | 'operations_admin'
  | 'buyer'
  | 'farmer'
  | 'expert'
  | 'warehouse_staff'
  | 'delivery_partner'
  | 'customer';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  avatar?: string;
  organization?: string;
  location?: string;
  status: 'active' | 'pending' | 'suspended';
  createdAt: string;
}

export type BuyerType = 
  | 'Supermarkets'
  | 'Organic Stores'
  | 'Retail Shops'
  | 'Hotels'
  | 'Restaurants'
  | 'Distributors'
  | 'Institutional Buyers';

export type ProcurementStage = 
  | 'Lead Identified'
  | 'Contacted'
  | 'Meeting Scheduled'
  | 'Requirements Collected'
  | 'Quotation Submitted'
  | 'Negotiation'
  | 'Trial Order'
  | 'Agreement Signed'
  | 'Active Buyer'
  | 'Supply in Progress';

export interface Buyer {
  id: string;
  businessName: string;
  buyerType: BuyerType;
  contactPerson: string;
  procurementManager: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  gstNumber?: string;
  preferredCommunication: 'Email' | 'Phone' | 'WhatsApp';
  stage: ProcurementStage;
  totalRequirementsCount: number;
  activeAgreementsCount: number;
  totalPurchaseValue: number;
  createdAt: string;
}

export interface BuyerRequirementItem {
  id: string;
  productName: string;
  category: 'Vegetables' | 'Fruits' | 'Grains' | 'Pulses' | 'Spices';
  requiredQuantity: number;
  unit: 'kg' | 'tonnes' | 'quintals' | 'crates';
  frequency: 'Daily' | 'Weekly' | 'Bi-Weekly' | 'Monthly' | 'One-Time';
  expectedPriceRange: string; // e.g., "₹35 - ₹42 / kg"
  qualityGrade: 'Grade A Premium' | 'Grade A' | 'Grade B Standard' | 'Export Quality';
  organicRequirement: '100% Certified Organic' | 'Naturally Grown / Zero Chemical' | 'Pesticide Free' | 'Conventional Allowed';
  packaging: 'Crates' | 'Eco-friendly Pouches' | 'Jute Bags' | 'Vacuum Packed' | 'Bulk Boxes';
  requiredDeliveryDate: string;
  allocatedFarmerQuantity?: number;
  status: 'Pending' | 'Sourced' | 'Partially Sourced' | 'Fulfilled';
}

export interface BuyerRequirement {
  id: string;
  buyerId: string;
  buyerName: string;
  deliveryLocation: string;
  items: BuyerRequirementItem[];
  additionalInstructions?: string;
  submittedAt: string;
  status: 'Submitted' | 'Under Review' | 'Quoted' | 'Farmer Matched' | 'Fulfilled';
}

export interface SupplyAgreement {
  id: string;
  buyerId: string;
  buyerName: string;
  productsSummary: string;
  agreedQuantityMonthly: number;
  unit: string;
  estimatedValueMonthly: number;
  deliveryFrequency: string;
  qualityStandard: string;
  startDate: string;
  endDate: string;
  paymentTerms: 'Net 7 Days' | 'Net 15 Days' | 'Net 30 Days' | 'Advance 50%' | 'Immediate on Delivery';
  deliveryLocation: string;
  status: 'Draft' | 'Sent for Review' | 'Authorized & Signed' | 'Active' | 'Completed' | 'Terminated';
  documentUrl?: string;
  signedByAdmin?: string;
  signedAt?: string;
}

export interface Farm {
  id: string;
  farmerId: string;
  farmName: string;
  village: string;
  district: string;
  state: string;
  totalLandAreaAcres: number;
  cultivatedAreaAcres: number;
  ownershipType: 'Owned' | 'Leased' | 'Cooperative Member';
  waterSource: 'Borewell' | 'Canal Irrigation' | 'River' | 'Rainfed' | 'Drip Micro-irrigation';
  farmingPractice: 'Certified Organic' | 'Natural Farming (ZBNF)' | 'Pesticide Free' | 'Regenerative Agriculture';
  soilType: 'Black Cotton Soil' | 'Red Sandy Loam' | 'Alluvial Soil' | 'Clay Loam';
  soilPh?: number;
  organicCarbonPercentage?: number;
  soilTestLab?: string;
  soilTestDate?: string;
  soilNpkSummary?: string;
  soilTestNotes?: string;
  verificationStatus: 'Verified by Pure Krishi' | 'Inspection Scheduled' | 'Pending Verification';
  latitude: number;
  longitude: number;
  photos: string[];
}

export interface Farmer {
  id: string;
  profileId?: string;
  name: string;
  phone: string;
  email: string;
  village: string;
  district: string;
  state: string;
  totalAcres: number;
  farmingPractices: string;
  mainCrops: string[];
  totalEarnings: number;
  pendingPayment: number;
  marketplaceEnabled?: boolean;
  aiAssistantEnabled?: boolean;
  verificationStatus?: 'pending' | 'verified' | 'rejected' | string;
  accountStatus?: 'active' | 'pending' | 'suspended' | 'rejected' | string;
  farms: Farm[];
  createdAt: string;
}

export interface CropRecord {
  id: string;
  farmId: string;
  farmerId: string;
  farmerName: string;
  cropName: string;
  variety: string;
  category: 'Vegetables' | 'Fruits' | 'Grains' | 'Pulses' | 'Spices';
  cultivatedAcres: number;
  sowingDate: string;
  expectedHarvestDate: string;
  expectedYieldKg: number;
  actualHarvestKg?: number;
  growthStage: 'Germination' | 'Vegetative' | 'Flowering' | 'Fruit Formation' | 'Maturity / Ready to Harvest' | 'Harvested';
  allocatedToDemandKg: number;
  surplusKg: number;
  healthStatus: 'Excellent' | 'Good' | 'Attention Needed';
}

export interface CropPlanAllocation {
  id: string;
  requirementItemId: string;
  buyerName: string;
  cropRecordId: string;
  farmerId: string;
  farmerName: string;
  cropName: string;
  allocatedQuantityKg: number;
  targetHarvestDate: string;
  estimatedDeliveryDate: string;
  status: 'Proposed' | 'Confirmed' | 'Cultivation Tracked' | 'Harvested & Dispatched';
}

export interface HarvestBatch {
  id: string;
  farmerId: string;
  farmerName: string;
  farmId: string;
  cropName: string;
  harvestDate: string;
  harvestQuantity: number;
  unit: 'kg' | 'quintals';
  expectedGrade: 'Grade A Premium' | 'Grade A' | 'Grade B';
  storageRequirements: string;
  photos: string[];
  assignedWarehouseId: string;
  status: 'Harvested' | 'Under Inspection' | 'Approved' | 'Rejected' | 'In Warehouse';
  qualityInspectionId?: string;
}

export interface QualityInspection {
  id: string;
  harvestBatchId: string;
  inspectorId: string;
  inspectorName: string;
  inspectedAt: string;
  assignedGrade: 'Grade A Premium' | 'Grade A' | 'Grade B Standard' | 'Rejected';
  brixSugarContent?: number;
  moisturePercentage?: number;
  visualDefectPercentage: number;
  chemicalResidueStatus: 'Zero Detected (Clean Lab)' | 'Within Organic Permissible' | 'Contaminated (Rejected)';
  observations: string;
  photos: string[];
  status: 'Approved' | 'Rejected' | 'Needs Re-inspection';
}

export interface Warehouse {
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
}

export interface InventoryItem {
  id: string;
  warehouseId: string;
  warehouseName: string;
  productName: string;
  category: string;
  batchId: string;
  farmerName: string;
  grade: string;
  availableQuantityKg: number;
  reservedQuantityKg: number;
  unitPrice: number;
  expiryDate: string;
  storageLocation?: string;
  lastUpdated: string;
}

export interface InventoryMovementRecord {
  id: string;
  batchId: string;
  productName: string;
  movementType: 'Inbound Ingest' | 'Storage Relocation' | 'Order Allocation' | 'Pick & Pack' | 'Dispatch';
  quantityKg: number;
  fromLocation: string;
  toLocation: string;
  staffName: string;
  timestamp: string;
}



export type OrderStatus = 
  | 'Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Dispatched'
  | 'Delivered'
  | 'Completed'
  | 'Cancelled';

export interface B2BOrder {
  id: string;
  buyerId: string;
  buyerName: string;
  orderDate: string;
  deliveryDate: string;
  deliveryAddress: string;
  items: {
    productName: string;
    quantityKg: number;
    unitPrice: number;
    totalPrice: number;
    batchId: string;
  }[];
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: 'Pending' | 'Paid' | 'Partial' | 'Overdue';
  deliveryPartnerId?: string;
  deliveryPartnerName?: string;
  dispatchTimestamp?: string;
  deliveryTimestamp?: string;
  proofOfDeliveryUrl?: string;
  proofOfDeliveryNotes?: string;
  receiverName?: string;
  pickupStatus?: 'Pending' | 'Picked Up';
  deliveryIssueReported?: {
    type: string;
    notes: string;
    reportedAt: string;
  };
}

export interface ProductListing {
  id: string;
  name: string;
  category: 'Vegetables' | 'Fruits' | 'Grains' | 'Pulses' | 'Dry fruits' | 'Spices';
  price: number;
  sellingPrice?: number;
  mrp?: number;
  unit: string;
  availableQuantity: number;
  farmerId?: string;
  farmerName: string;
  farmerLocation: string;
  farmName: string;
  harvestBatchId: string;
  verificationBadge: string;
  imageUrl: string;
  description: string;
  nutritionalBenefits: string[];
  approvalStatus?: 'draft' | 'pending' | 'approved' | 'rejected' | 'archived';
  isPublished?: boolean;
  isActive?: boolean;
  lowStockThreshold?: number;
  updatedAt?: string;
  isLockedForCustomers?: boolean;
  lockedByBuyerName?: string;
  lockedReason?: string;
  lockedAt?: string;
  lockedQuantityKg?: number;
}

export interface CustomerOrderItem {
  product: ProductListing;
  quantity: number;
}

export interface CustomerOrder {
  id: string;
  dbId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  items: CustomerOrderItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  status: 'Order Placed' | 'Confirmed' | 'Packed' | 'Dispatched' | 'Out for Delivery' | 'Delivered' | 'Cancelled';
  orderDate: string;
  estimatedDelivery: string;
  paymentMethod?: 'upi' | 'cod' | 'card' | 'netbanking';
  paymentStatus?: 'Paid' | 'Pending' | 'Refunded';
  deliverySlot?: string;
  assignedWarehouseId?: string;
  assignedFarmerName?: string;
  deliveryPartnerName?: string;
  trackingNotes?: string;
}

export interface AIMessage {
  id: string;
  sender: 'farmer' | 'ai' | 'expert';
  senderName?: string;
  content: string;
  timestamp: string;
  imageUrl?: string;
  confidenceScore?: number; // 0 to 100
  needsExpertReview?: boolean;
  expertReviewed?: boolean;
}

export interface ExpertReviewCase {
  id: string;
  farmerId: string;
  farmerName: string;
  farmerPhone: string;
  cropName: string;
  question: string;
  aiSuggestedAnswer: string;
  confidenceScore: number;
  status: 'Pending Review' | 'In Progress' | 'Resolved';
  assignedExpertId?: string;
  assignedExpertName?: string;
  expertResponse?: string;
  expertComments?: string;
  additionalInfoRequested?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface FinancialMetric {
  totalBuyerSales: number;
  totalCustomerSales: number;
  farmerProcurementCost: number;
  warehouseLogisticsCost: number;
  operationalCosts: number;
  grossRevenue: number;
  netProfit: number;
  grossMarginPercentage: number;
  outstandingBuyerPayments: number;
  pendingFarmerPayments: number;
}

export interface QuotationItem {
  productName: string;
  quantityKg: number;
  unitPrice: number;
  totalPrice: number;
  qualityGrade: string;
}

export interface Quotation {
  id: string;
  buyerId: string;
  buyerName: string;
  requirementId: string;
  quotationNumber: string;
  items: QuotationItem[];
  totalQuotedAmount: number;
  terms: string;
  validUntil: string;
  status: 'Draft' | 'Submitted' | 'Accepted' | 'Rejected' | 'Negotiation';
  negotiationNotes?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  recipientRole: UserRole | 'all';
  recipientId?: string;
  title: string;
  message: string;
  type: 'order' | 'requirement' | 'quotation' | 'alert' | 'expert' | 'payment';
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface FarmerExpense {
  id: string;
  farmerId: string;
  category: 'Seeds & Saplings' | 'Bio-Fertilizer / Jeevamrit' | 'Irrigation & Power' | 'Labor & Harvesting' | 'Equipment & Tools';
  amount: number;
  description: string;
  date: string;
}

export interface SavedAddress {
  id: string;
  title: string;
  fullAddress: string;
  city: string;
  pincode: string;
  isDefault?: boolean;
}

export interface ProductCategory {
  id: string;
  name: ProductListing['category'] | string;
  slug: string;
  description: string;
  icon: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface FarmerProductSubmission {
  id: string;
  farmerId: string;
  farmerName: string;
  farmId?: string;
  submissionType: 'new_product' | 'price_change' | 'description_update' | 'stock_update';
  targetProductId?: string;
  productName: string;
  category: ProductListing['category'];
  description: string;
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
  farmerId: string;
  farmerName: string;
  productId?: string;
  warehouseId?: string;
  harvestBatchId?: string;
  productName: string;
  submittedQuantity: number;
  unit: string;
  harvestDate: string;
  expectedGrade: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface EmployeeRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roleTitle: string;
  department: string;
  accessRole: UserRole;
  assignedWarehouseId?: string;
  status: 'active' | 'on_leave' | 'inactive';
  joinedAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformSettings {
  deliveryFee: number;
  freeDeliveryAbove: number;
  lowStockThresholdKg: number;
  requireAdminApprovalForProducts: boolean;
  requireAdminApprovalForStock: boolean;
  maintenanceMode: boolean;
}

export interface CustomerAccountSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  status: 'active' | 'suspended';
  totalOrders: number;
  totalSpent: number;
  lastOrderAt?: string;
  joinedAt: string;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  orderType: 'B2C' | 'B2B';
  customerOrBuyerName: string;
  destination: string;
  driverName: string;
  vehicleNumber: string;
  currentLocation: string;
  status: 'Assigned' | 'In Transit' | 'Out for Delivery' | 'Delivered' | 'Failed';
  estimatedArrival: string;
  updatedAt: string;
}

export type BulkBusinessTypeId =
  | 'hostel'
  | 'pg'
  | 'restaurant'
  | 'hotel'
  | 'cafe'
  | 'catering'
  | 'mess'
  | 'retail_store'
  | 'other';

export interface BulkBusinessProfile {
  businessName: string;
  businessType: BulkBusinessTypeId;
  contactPerson: string;
  phone: string;
  deliveryAddress: string;
  gstNumber?: string;
}

export interface BulkCartItem {
  product: ProductListing;
  quantity: number;
}

export type BulkDeliveryFrequency = 'one_time' | 'daily' | 'every_2_days' | 'weekly' | 'bi_weekly' | 'monthly';

export interface BulkCustomerOrder {
  id: string;
  customerId: string;
  businessName: string;
  businessType: BulkBusinessTypeId;
  contactPerson: string;
  phone: string;
  deliveryAddress: string;
  requiredDeliveryDate: string;
  deliveryType: 'one_time' | 'recurring';
  recurringFrequency?: Exclude<BulkDeliveryFrequency, 'one_time'>;
  recurringActive?: boolean;
  orderNotes?: string;
  items: Array<{
    product: ProductListing;
    quantity: number;
    appliedUnitPrice: number;
  }>;
  subtotal: number;
  totalAmount: number;
  status: 'Order Placed' | 'Confirmed' | 'Packed' | 'Dispatched' | 'Delivered' | 'Cancelled';
  createdAt: string;
}

export interface BulkQuoteRequest {
  id: string;
  customerId: string;
  businessName: string;
  businessType: BulkBusinessTypeId;
  contactPerson: string;
  phone: string;
  deliveryAddress: string;
  supplyFrequency: string;
  notes?: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unit: string;
    referencePrice: number;
  }>;
  status: 'Submitted' | 'Under Review' | 'Quoted' | 'Approved';
  createdAt: string;
}

export interface SavedPurchaseList {
  id: string;
  name: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  createdAt: string;
}
