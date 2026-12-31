import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateCustomerStatusDto {
  @IsIn(['active', 'pending', 'suspended'])
  status!: 'active' | 'pending' | 'suspended';
}

export class VerifyFarmerDto {
  @IsIn(['approved', 'rejected', 'under_review', 'pending'])
  decision!: 'approved' | 'rejected' | 'under_review' | 'pending';

  @IsOptional()
  @IsString()
  notes?: string;
}

export class SetMarketplacePermissionDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateOrderStatusDto {
  @IsIn([
    'Order Placed',
    'Confirmed',
    'Packed',
    'Dispatched',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
  ])
  status!: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  deliveryPartnerId?: string;

  @IsOptional()
  @IsString()
  trackingNotes?: string;
}

export class CancelRefundOrderDto {
  @IsString()
  reason!: string;

  @IsOptional()
  @IsBoolean()
  issueRefund?: boolean;
}

export class CreateProductBatchDto {
  @IsString()
  productId!: string;

  @IsOptional()
  @IsString()
  harvestBatchId?: string;

  @IsOptional()
  @IsString()
  farmerId?: string;

  @IsString()
  grade!: string;

  @IsNumber()
  @Min(0)
  packedQuantity!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @IsOptional()
  @IsString()
  expiryDate?: string;
}

export class AdjustInventoryDto {
  @IsNumber()
  @Min(0)
  availableQuantityKg!: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateUserRoleDto {
  @IsOptional()
  @IsIn([
    'super_admin',
    'operations_admin',
    'warehouse_staff',
    'agricultural_expert',
    'expert',
    'delivery_partner',
    'buyer',
    'farmer',
    'customer',
  ])
  role?: string;

  @IsOptional()
  @IsIn(['active', 'pending', 'suspended'])
  status?: string;
}

export class ProvisionStaffProfileDto {
  @IsString()
  email!: string;

  @IsIn([
    'super_admin',
    'operations_admin',
    'warehouse_staff',
    'agricultural_expert',
    'delivery_partner',
  ])
  role!: 'super_admin' | 'operations_admin' | 'warehouse_staff' | 'agricultural_expert' | 'delivery_partner';

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  roleTitle?: string;

  @IsOptional()
  @IsString()
  warehouseId?: string;
}
