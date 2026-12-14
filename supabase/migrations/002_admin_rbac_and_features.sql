-- =============================================================================
-- PURE KRISHI — ADMIN RBAC, VERIFICATION & CUSTOMER FEEDBACK MIGRATION
-- File: 002_admin_rbac_and_features.sql
-- Additive, idempotent migration preserving all existing Customer & Farmer data.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. EXTEND USER ROLE ENUM FOR ALL FIVE AUTHORIZED ADMIN PORTAL ROLES
--    Note: Compare role::TEXT in functions/policies below to avoid PG's
--    same-transaction new-enum-value restriction.
-- ---------------------------------------------------------------------------
ALTER TYPE user_role_enum ADD VALUE IF NOT EXISTS 'agricultural_expert';

-- ---------------------------------------------------------------------------
-- 2. ADDITIVE FARMER VERIFICATION & ACCOUNT STATUS COLUMNS
-- ---------------------------------------------------------------------------
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS account_status      TEXT NOT NULL DEFAULT 'active';
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS verification_notes  TEXT;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS verified_by         UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS verified_at         TIMESTAMPTZ;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS kyc_document_url    TEXT;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS marketplace_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS ai_assistant_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE farmers ADD COLUMN IF NOT EXISTS updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Soil testing metadata columns on farms (additive)
ALTER TABLE farms ADD COLUMN IF NOT EXISTS soil_test_lab    TEXT;
ALTER TABLE farms ADD COLUMN IF NOT EXISTS soil_test_date   DATE;
ALTER TABLE farms ADD COLUMN IF NOT EXISTS soil_npk_summary TEXT;
ALTER TABLE farms ADD COLUMN IF NOT EXISTS soil_test_notes  TEXT;

-- Set default for newly inserted farmers to 'pending' while preserving existing rows
ALTER TABLE farmers ALTER COLUMN verification_status SET DEFAULT 'pending';

ALTER TABLE farmers DROP CONSTRAINT IF EXISTS farmers_verification_status_check;
ALTER TABLE farmers ADD CONSTRAINT farmers_verification_status_check
  CHECK (verification_status IN ('pending', 'under_review', 'approved', 'rejected'));

ALTER TABLE farmers DROP CONSTRAINT IF EXISTS farmers_account_status_check;
ALTER TABLE farmers ADD CONSTRAINT farmers_account_status_check
  CHECK (account_status IN ('active', 'pending', 'suspended', 'rejected'));

-- Allow 'Rejected' on farms verification_status as well
ALTER TABLE farms DROP CONSTRAINT IF EXISTS farms_verification_status_check;
ALTER TABLE farms ADD CONSTRAINT farms_verification_status_check
  CHECK (verification_status IN ('Verified by Pure Krishi', 'Inspection Scheduled', 'Pending Verification', 'Rejected'));

-- Allow refund status and entity type on payments for authorized cancellation/refund workflow
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE payments ADD CONSTRAINT payments_status_check
  CHECK (status IN ('Success', 'Pending', 'Failed', 'Refunded'));

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_entity_type_check;
ALTER TABLE payments ADD CONSTRAINT payments_entity_type_check
  CHECK (entity_type IN ('Buyer Inbound', 'Farmer Disbursement', 'Customer Checkout', 'Customer Refund'));

-- ---------------------------------------------------------------------------
-- 3. ADDITIVE NOTIFICATION METADATA COLUMNS
-- ---------------------------------------------------------------------------
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS recipient_role TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'info';

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('info', 'order', 'requirement', 'quotation', 'alert', 'expert', 'payment', 'verification'));

-- ---------------------------------------------------------------------------
-- 4. CUSTOMER COMPLAINTS & FEEDBACK TABLE
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customer_feedback (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  customer_name  TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT,
  order_id       UUID REFERENCES customer_orders(id) ON DELETE SET NULL,
  product_id     UUID REFERENCES products(id) ON DELETE SET NULL,
  feedback_type  TEXT NOT NULL DEFAULT 'feedback'
    CHECK (feedback_type IN ('complaint', 'feedback', 'refund_request', 'quality_issue')),
  rating         INT CHECK (rating >= 1 AND rating <= 5),
  subject        TEXT NOT NULL,
  message        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'dismissed')),
  priority       TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  admin_response TEXT,
  assigned_to    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE customer_feedback ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 5. ROLE PERMISSIONS CONFIGURATION TABLE (ADMIN RBAC GOVERNANCE)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS role_permissions (
  role        TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_by  UUID REFERENCES profiles(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;

INSERT INTO role_permissions (role, label, description, permissions) VALUES
  (
    'super_admin',
    'Super Administrator',
    'Unrestricted executive governance across all Pure Krishi portals, RBAC, finance, and system configuration.',
    '["dashboard","customers","farmers","farmer_verification","products","orders","warehouses","inventory","experts","finance","ai_analytics","notifications","roles","audit_logs","settings"]'::JSONB
  ),
  (
    'operations_admin',
    'Operations Administrator',
    'End-to-end daily marketplace, farmer onboarding, product approval, order fulfilment, and financial oversight.',
    '["dashboard","customers","farmers","farmer_verification","products","orders","warehouses","inventory","experts","finance","ai_analytics","notifications","roles","audit_logs","settings"]'::JSONB
  ),
  (
    'warehouse_staff',
    'Warehouse Staff',
    'Cold-chain hub operations, stock intake approval, inventory movement, and order picking/packing.',
    '["dashboard","warehouses","inventory","orders","notifications","settings"]'::JSONB
  ),
  (
    'agricultural_expert',
    'Agricultural Expert',
    'ICAR agronomy escalations, AI confidence review, farm inspections, crop health, and quality certification.',
    '["dashboard","farmers","farmer_verification","experts","ai_analytics","notifications","settings"]'::JSONB
  ),
  (
    'delivery_partner',
    'Delivery Partner',
    'Cold-chain dispatch tracking, route fulfilment updates, and proof-of-delivery verification.',
    '["dashboard","orders","warehouses","notifications","settings"]'::JSONB
  )
ON CONFLICT (role) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 6. PERFORMANCE & FOREIGN KEY INDEXES
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_farmers_verification_status   ON farmers(verification_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_farmers_verified_by           ON farmers(verified_by);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_customer    ON customer_feedback(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_order       ON customer_feedback(order_id);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_product     ON customer_feedback(product_id);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_assigned    ON customer_feedback(assigned_to);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_status      ON customer_feedback(status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_orders_status_date   ON customer_orders(status, order_date DESC);
CREATE INDEX IF NOT EXISTS idx_customer_orders_warehouse     ON customer_orders(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_customer_orders_partner       ON customer_orders(delivery_partner_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_buyer_status  ON purchase_orders(buyer_id, status);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_batch     ON quality_inspections(harvest_batch_id);
CREATE INDEX IF NOT EXISTS idx_expert_reviews_status_created ON expert_reviews(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_role_created    ON notifications(recipient_role, created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. NON-EXPOSED SECURITY SCHEMA & HELPER FUNCTIONS
--    Always verify auth.uid() inside SECURITY DEFINER helpers and restrict
--    EXECUTE privileges from PUBLIC / anon.
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.current_active_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role::TEXT
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
    AND status = 'active';
$$;

CREATE OR REPLACE FUNCTION private.is_admin_staff(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'active'
      AND role::TEXT = ANY(allowed_roles)
  );
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_active_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_active_role() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_admin_staff(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin_staff(TEXT[]) TO authenticated, service_role;

-- Update existing public helpers to use cached (select auth.uid()) & text role checks
CREATE OR REPLACE FUNCTION public.is_pure_krishi_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = (SELECT auth.uid())
      AND role::TEXT IN ('super_admin', 'operations_admin')
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role::TEXT FROM profiles WHERE id = (SELECT auth.uid()) AND status = 'active';
$$;

-- Strengthen role-escalation trigger: only super_admin/service_role can grant or alter super_admin
CREATE OR REPLACE FUNCTION enforce_profile_role_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role TEXT := private.current_active_role();
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_service
       AND v_caller_role NOT IN ('super_admin', 'operations_admin')
       AND NEW.role::TEXT NOT IN ('customer', 'farmer') THEN
      NEW.role := 'customer';
    END IF;
    IF NOT v_is_service
       AND v_caller_role <> 'super_admin'
       AND NEW.role::TEXT = 'super_admin' THEN
      RAISE EXCEPTION 'Unauthorized: only Super Admin can create Super Admin accounts';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT v_is_service THEN
      IF v_caller_role NOT IN ('super_admin', 'operations_admin') THEN
        RAISE EXCEPTION 'Unauthorized: only Admin can modify user roles';
      END IF;
      IF (NEW.role::TEXT = 'super_admin' OR OLD.role::TEXT = 'super_admin')
         AND v_caller_role <> 'super_admin' THEN
        RAISE EXCEPTION 'Unauthorized: only Super Admin can assign or modify Super Admin roles';
      END IF;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT v_is_service THEN
      IF v_caller_role NOT IN ('super_admin', 'operations_admin') THEN
        RAISE EXCEPTION 'Unauthorized: only Admin can change account status';
      END IF;
      IF OLD.role::TEXT = 'super_admin' AND v_caller_role <> 'super_admin' THEN
        RAISE EXCEPTION 'Unauthorized: only Super Admin can change Super Admin account status';
      END IF;
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. UPDATED ROLE-BASED RLS POLICIES FOR ALL FIVE ADMIN ROLES
--    All policies use TO authenticated + (select auth.uid()) where appropriate.
-- ---------------------------------------------------------------------------

-- profiles: admins & experts/warehouse/delivery can read scoped records
DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
    OR (
      private.is_admin_staff(ARRAY['agricultural_expert', 'expert'])
      AND role::TEXT IN ('farmer', 'agricultural_expert', 'expert')
    )
    OR (
      private.is_admin_staff(ARRAY['warehouse_staff', 'delivery_partner'])
      AND role::TEXT IN ('farmer', 'delivery_partner', 'warehouse_staff')
    )
  );

-- farmers: agricultural_expert/expert can also update verification fields
DROP POLICY IF EXISTS "farmers_self_or_admin_write" ON farmers;
CREATE POLICY "farmers_self_or_admin_write" ON farmers
  FOR ALL TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- farms: agricultural_expert/expert can inspect & update farm verification
DROP POLICY IF EXISTS "farms_farmer_or_admin" ON farms;
CREATE POLICY "farms_farmer_or_admin" ON farms
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- farm_documents: agricultural_expert can read/verify
DROP POLICY IF EXISTS "farm_docs_farmer_or_admin" ON farm_documents;
CREATE POLICY "farm_docs_farmer_or_admin" ON farm_documents
  FOR ALL TO authenticated
  USING (
    farm_id IN (
      SELECT f.id FROM farms f
      JOIN farmers fr ON fr.id = f.farmer_id
      WHERE fr.profile_id = (SELECT auth.uid())
    )
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farm_id IN (
      SELECT f.id FROM farms f
      JOIN farmers fr ON fr.id = f.farmer_id
      WHERE fr.profile_id = (SELECT auth.uid())
    )
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- crops: allow agricultural_expert alongside expert
DROP POLICY IF EXISTS "crops_farmer_or_admin" ON crops;
CREATE POLICY "crops_farmer_or_admin" ON crops
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

-- harvest_batches: allow warehouse_staff & agricultural_expert to update status
DROP POLICY IF EXISTS "harvest_batches_farmer_or_admin" ON harvest_batches;
CREATE POLICY "harvest_batches_farmer_or_admin" ON harvest_batches
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'expert'])
  );

-- quality_inspections: allow agricultural_expert & warehouse_staff
DROP POLICY IF EXISTS "quality_inspections_admin_expert" ON quality_inspections;
CREATE POLICY "quality_inspections_admin_expert" ON quality_inspections
  FOR ALL TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert', 'warehouse_staff'])
    OR inspector_id = (SELECT auth.uid())
  )
  WITH CHECK (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- warehouse_inventory & inventory_movements: warehouse_staff can read & update stock
DROP POLICY IF EXISTS "warehouse_inventory_staff_select" ON warehouse_inventory;
DROP POLICY IF EXISTS "warehouse_inventory_staff_write"  ON warehouse_inventory;
CREATE POLICY "warehouse_inventory_staff_write" ON warehouse_inventory
  FOR ALL TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

DROP POLICY IF EXISTS "inventory_movements_staff_select" ON inventory_movements;
DROP POLICY IF EXISTS "inventory_movements_staff_insert" ON inventory_movements;
CREATE POLICY "inventory_movements_staff_select" ON inventory_movements
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

CREATE POLICY "inventory_movements_staff_insert" ON inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

-- stock_submissions: warehouse_staff can view and review stock submissions
DROP POLICY IF EXISTS "ss_farmer_or_admin_select" ON stock_submissions;
CREATE POLICY "ss_farmer_or_admin_select" ON stock_submissions
  FOR SELECT TO authenticated
  USING (
    submitted_by = (SELECT auth.uid())
    OR farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff'])
  );

DROP POLICY IF EXISTS "ss_admin_update" ON stock_submissions;
CREATE POLICY "ss_admin_update" ON stock_submissions
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

-- customer_orders: warehouse_staff & delivery_partner can view & advance order fulfilment
DROP POLICY IF EXISTS "customer_orders_customer_select" ON customer_orders;
CREATE POLICY "customer_orders_customer_select" ON customer_orders
  FOR SELECT TO authenticated
  USING (
    customer_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
  );

DROP POLICY IF EXISTS "customer_orders_admin_update" ON customer_orders;
CREATE POLICY "customer_orders_admin_update" ON customer_orders
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

DROP POLICY IF EXISTS "customer_order_items_customer_select" ON customer_order_items;
CREATE POLICY "customer_order_items_customer_select" ON customer_order_items
  FOR SELECT TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
    OR order_id IN (SELECT id FROM customer_orders WHERE customer_id = (SELECT auth.uid()))
    OR farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
  );

-- deliveries & purchase_orders: delivery_partner and warehouse_staff access
DROP POLICY IF EXISTS "deliveries_partner_select" ON deliveries;
DROP POLICY IF EXISTS "deliveries_partner_update" ON deliveries;
CREATE POLICY "deliveries_partner_select" ON deliveries
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

CREATE POLICY "deliveries_partner_update" ON deliveries
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

DROP POLICY IF EXISTS "purchase_orders_delivery_select" ON purchase_orders;
CREATE POLICY "purchase_orders_delivery_select" ON purchase_orders
  FOR SELECT TO authenticated
  USING (
    delivery_partner_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
  );

DROP POLICY IF EXISTS "purchase_orders_ops_update" ON purchase_orders;
CREATE POLICY "purchase_orders_ops_update" ON purchase_orders
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

-- ai_conversations, ai_messages, expert_reviews: support both 'agricultural_expert' and 'expert'
DROP POLICY IF EXISTS "ai_conversations_farmer_or_admin" ON ai_conversations;
CREATE POLICY "ai_conversations_farmer_or_admin" ON ai_conversations
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

DROP POLICY IF EXISTS "ai_messages_farmer_or_admin" ON ai_messages;
CREATE POLICY "ai_messages_farmer_or_admin" ON ai_messages
  FOR ALL TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
    OR conversation_id IN (
      SELECT ac.id FROM ai_conversations ac
      JOIN farmers f ON f.id = ac.farmer_id
      WHERE f.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
    OR conversation_id IN (
      SELECT ac.id FROM ai_conversations ac
      JOIN farmers f ON f.id = ac.farmer_id
      WHERE f.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "expert_reviews_farmer_select" ON expert_reviews;
CREATE POLICY "expert_reviews_farmer_select" ON expert_reviews
  FOR SELECT TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- Allow ANY active farmer (even non-suppliers) to submit AI/Expert support requests
DROP POLICY IF EXISTS "expert_reviews_farmer_insert" ON expert_reviews;
CREATE POLICY "expert_reviews_farmer_insert" ON expert_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    farmer_id IS NULL
    OR farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- Farmers can inspect Supermarket Demands & manage their own demand allocations
DROP POLICY IF EXISTS "buyer_requirements_farmer_select" ON buyer_requirements;
CREATE POLICY "buyer_requirements_farmer_select" ON buyer_requirements
  FOR SELECT TO authenticated
  USING (
    private.current_active_role() = 'farmer'
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "buyer_req_items_farmer_select" ON buyer_requirement_items;
CREATE POLICY "buyer_req_items_farmer_select" ON buyer_requirement_items
  FOR SELECT TO authenticated
  USING (
    private.current_active_role() = 'farmer'
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "farmer_allocations_farmer_or_admin" ON farmer_allocations;
CREATE POLICY "farmer_allocations_farmer_or_admin" ON farmer_allocations
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    (
      farmer_id IN (SELECT id FROM farmers WHERE profile_id = (SELECT auth.uid()) AND marketplace_enabled = TRUE)
    )
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

-- Restrict commercial product & stock submissions if Admin explicitly revokes supplier permission
DROP POLICY IF EXISTS "fps_farmer_insert" ON farmer_product_submissions;
CREATE POLICY "fps_farmer_insert" ON farmer_product_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      submitted_by = (SELECT auth.uid())
      AND NOT EXISTS (
        SELECT 1 FROM farmers f
        WHERE f.profile_id = (SELECT auth.uid())
          AND f.marketplace_enabled = FALSE
      )
    )
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

DROP POLICY IF EXISTS "ss_farmer_insert" ON stock_submissions;
CREATE POLICY "ss_farmer_insert" ON stock_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      submitted_by = (SELECT auth.uid())
      AND NOT EXISTS (
        SELECT 1 FROM farmers f
        WHERE f.profile_id = (SELECT auth.uid())
          AND f.marketplace_enabled = FALSE
      )
    )
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff'])
  );

DROP POLICY IF EXISTS "expert_reviews_expert_update" ON expert_reviews;
CREATE POLICY "expert_reviews_expert_update" ON expert_reviews
  FOR UPDATE TO authenticated
  USING (
    assigned_expert_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    assigned_expert_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- customer_feedback policies
DROP POLICY IF EXISTS "customer_feedback_select" ON customer_feedback;
DROP POLICY IF EXISTS "customer_feedback_insert" ON customer_feedback;
DROP POLICY IF EXISTS "customer_feedback_admin_update" ON customer_feedback;
DROP POLICY IF EXISTS "customer_feedback_admin_delete" ON customer_feedback;

CREATE POLICY "customer_feedback_select" ON customer_feedback
  FOR SELECT TO authenticated
  USING (
    customer_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

CREATE POLICY "customer_feedback_insert" ON customer_feedback
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

CREATE POLICY "customer_feedback_admin_update" ON customer_feedback
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin']));

CREATE POLICY "customer_feedback_admin_delete" ON customer_feedback
  FOR DELETE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin']));

-- role_permissions policies
DROP POLICY IF EXISTS "role_permissions_staff_select" ON role_permissions;
DROP POLICY IF EXISTS "role_permissions_super_admin_write" ON role_permissions;

CREATE POLICY "role_permissions_staff_select" ON role_permissions
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'expert', 'delivery_partner']));

CREATE POLICY "role_permissions_super_admin_write" ON role_permissions
  FOR ALL TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin']));

-- notifications: allow admin staff to see role-scoped or personal notifications
DROP POLICY IF EXISTS "notifications_recipient_select" ON notifications;
DROP POLICY IF EXISTS "notifications_recipient_update" ON notifications;

CREATE POLICY "notifications_recipient_select" ON notifications
  FOR SELECT TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    OR recipient_role = private.current_active_role()
    OR recipient_role = 'all'
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

CREATE POLICY "notifications_recipient_update" ON notifications
  FOR UPDATE TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    OR recipient_role = private.current_active_role()
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  )
  WITH CHECK (
    recipient_id = (SELECT auth.uid())
    OR recipient_role = private.current_active_role()
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

-- ---------------------------------------------------------------------------
-- 9. ATOMIC ADMIN RPCS (BACKWARD-COMPATIBLE SIGNATURES + NEW ADMIN WORKFLOWS)
-- ---------------------------------------------------------------------------

-- Update admin_review_product_submission with optional trailing p_admin_id
DROP FUNCTION IF EXISTS public.admin_review_product_submission(UUID, TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.admin_review_product_submission(
  p_submission_id        UUID,
  p_decision             TEXT,
  p_admin_notes          TEXT    DEFAULT NULL,
  p_override_price       NUMERIC DEFAULT NULL,
  p_override_quantity    NUMERIC DEFAULT NULL,
  p_override_title       TEXT    DEFAULT NULL,
  p_override_description TEXT    DEFAULT NULL,
  p_admin_id             UUID    DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id    UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_sub         RECORD;
  v_product_id  UUID;
  v_final_price NUMERIC(10,2);
  v_final_qty   NUMERIC(10,2);
  v_final_name  TEXT;
  v_final_desc  TEXT;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin']) THEN
    RAISE EXCEPTION 'Forbidden: only Admin can review product submissions';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected', 'under_review') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  SELECT * INTO v_sub FROM farmer_product_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found: %', p_submission_id; END IF;

  v_final_price := COALESCE(p_override_price,    v_sub.proposed_price);
  v_final_qty   := COALESCE(p_override_quantity, v_sub.proposed_quantity);
  v_final_name  := COALESCE(NULLIF(p_override_title, ''),       v_sub.product_name);
  v_final_desc  := COALESCE(NULLIF(p_override_description, ''), v_sub.description);

  IF p_decision = 'approved' THEN
    IF v_sub.target_product_id IS NOT NULL THEN
      UPDATE products SET
        name               = v_final_name,
        description        = COALESCE(v_final_desc, description),
        price              = v_final_price,
        selling_price      = v_final_price,
        available_quantity = CASE
          WHEN v_sub.submission_type = 'stock_update' THEN available_quantity + v_final_qty
          ELSE v_final_qty END,
        approval_status    = 'approved',
        is_published       = TRUE,
        is_active          = TRUE,
        approved_by        = v_admin_id,
        approved_at        = NOW(),
        updated_at         = NOW()
      WHERE id = v_sub.target_product_id
      RETURNING id INTO v_product_id;
    ELSE
      INSERT INTO products (
        name, category, price, selling_price, unit, available_quantity,
        image_url, description, farmer_id, farm_id, farmer_name,
        approval_status, is_published, is_active, approved_by, approved_at
      ) VALUES (
        v_final_name, v_sub.category, v_final_price, v_final_price, v_sub.unit, v_final_qty,
        COALESCE(v_sub.images[1], 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80'),
        v_final_desc, v_sub.farmer_id, v_sub.farm_id, v_sub.farmer_name,
        'approved', TRUE, TRUE, v_admin_id, NOW()
      ) RETURNING id INTO v_product_id;
    END IF;
  END IF;

  UPDATE farmer_product_submissions SET
    status             = p_decision,
    admin_notes        = p_admin_notes,
    reviewed_by        = v_admin_id,
    reviewed_at        = NOW(),
    created_product_id = COALESCE(v_product_id, created_product_id),
    updated_at         = NOW()
  WHERE id = p_submission_id;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    v_admin_id, v_caller_role,
    'ADMIN_REVIEW_SUBMISSION_' || UPPER(p_decision),
    'farmer_product_submissions', p_submission_id::TEXT,
    jsonb_build_object('status', v_sub.status, 'proposed_price', v_sub.proposed_price),
    jsonb_build_object('status', p_decision, 'product_id', v_product_id, 'final_price', v_final_price)
  );

  IF v_sub.submitted_by IS NOT NULL THEN
    INSERT INTO notifications (recipient_id, recipient_role, type, title, message, link) VALUES (
      v_sub.submitted_by, 'farmer', 'alert',
      'Submission ' || INITCAP(p_decision) || ': ' || v_final_name,
      CASE
        WHEN p_decision = 'approved' THEN 'Your product was approved and published to the marketplace.'
        ELSE COALESCE('Admin note: ' || p_admin_notes, 'Your submission status was updated to ' || p_decision)
      END,
      '/farmer'
    );
  END IF;

  RETURN jsonb_build_object('submission_id', p_submission_id, 'status', p_decision, 'product_id', v_product_id);
END;
$$;

-- Update admin_approve_stock_submission with optional trailing p_admin_id
DROP FUNCTION IF EXISTS public.admin_approve_stock_submission(UUID, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.admin_approve_stock_submission(
  p_submission_id UUID,
  p_decision      TEXT,
  p_admin_notes   TEXT DEFAULT NULL,
  p_admin_id      UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id    UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_sub         RECORD;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']) THEN
    RAISE EXCEPTION 'Forbidden: only authorized Admin/Warehouse staff can approve stock submissions';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  SELECT * INTO v_sub FROM stock_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock submission not found: %', p_submission_id; END IF;
  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Stock submission already processed as %', v_sub.status;
  END IF;

  UPDATE stock_submissions SET
    status      = p_decision,
    admin_notes = p_admin_notes,
    reviewed_by = v_admin_id,
    reviewed_at = NOW()
  WHERE id = p_submission_id;

  IF p_decision = 'approved' THEN
    IF v_sub.product_id IS NOT NULL THEN
      UPDATE products SET
        available_quantity = available_quantity + v_sub.submitted_quantity,
        updated_at         = NOW()
      WHERE id = v_sub.product_id;
    END IF;
    IF v_sub.warehouse_id IS NOT NULL THEN
      INSERT INTO inventory_movements (warehouse_id, movement_type, quantity_kg, batch_id, created_by)
      VALUES (v_sub.warehouse_id, 'Inbound Harvest', v_sub.submitted_quantity, v_sub.harvest_batch_id, v_admin_id);
    END IF;
  END IF;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, new_values)
  VALUES (
    v_admin_id, v_caller_role,
    'ADMIN_STOCK_SUBMISSION_' || UPPER(p_decision),
    'stock_submissions', p_submission_id::TEXT,
    jsonb_build_object('product_name', v_sub.product_name, 'quantity', v_sub.submitted_quantity, 'status', p_decision)
  );

  RETURN jsonb_build_object('submission_id', p_submission_id, 'status', p_decision);
END;
$$;

-- Update place_customer_order with optional trailing p_customer_id (service_role only)
DROP FUNCTION IF EXISTS public.place_customer_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT);
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_customer_name    TEXT,
  p_customer_phone   TEXT,
  p_shipping_address TEXT,
  p_payment_method   TEXT    DEFAULT 'upi',
  p_delivery_slot    TEXT    DEFAULT 'Tomorrow Morning (07:00 AM - 10:00 AM)',
  p_items            JSONB   DEFAULT '[]'::JSONB,
  p_idempotency_key  TEXT    DEFAULT NULL,
  p_customer_id      UUID    DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service     BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_user_id        UUID := CASE WHEN v_is_service THEN COALESCE(p_customer_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_existing_order RECORD;
  v_item           JSONB;
  v_product        RECORD;
  v_qty            INT;
  v_subtotal       NUMERIC(10,2) := 0;
  v_delivery_fee   NUMERIC(10,2) := 40.00;
  v_total          NUMERIC(10,2);
  v_order_id       UUID;
  v_order_number   TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id, order_number, total_amount, status
      INTO v_existing_order
      FROM customer_orders WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'id',           v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'total_amount', v_existing_order.total_amount,
        'status',       v_existing_order.status,
        'deduplicated', TRUE
      );
    END IF;
  END IF;

  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := COALESCE((v_item->>'quantity')::INT, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for product %', v_item->>'product_id';
    END IF;

    SELECT * INTO v_product
    FROM products
    WHERE id = (v_item->>'product_id')::UUID
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;
    IF NOT v_product.is_active OR NOT v_product.is_published OR v_product.approval_status <> 'approved' THEN
      RAISE EXCEPTION 'Product "%" is not currently available for purchase', v_product.name;
    END IF;
    IF COALESCE(v_product.is_locked_for_customers, FALSE) THEN
      RAISE EXCEPTION 'Product "%" is exclusively reserved for B2B supply', v_product.name;
    END IF;
    IF v_product.available_quantity < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %',
        v_product.name, v_product.available_quantity, v_qty;
    END IF;

    v_subtotal := v_subtotal + (COALESCE(v_product.selling_price, v_product.price) * v_qty);
  END LOOP;

  IF v_subtotal >= 999 THEN v_delivery_fee := 0; END IF;
  v_total := v_subtotal + v_delivery_fee;
  v_order_number := 'ORD-CUST-' || to_char(NOW(), 'YYMMDD') || '-'
                    || substr(replace(uuid_generate_v4()::TEXT, '-', ''), 1, 5);

  INSERT INTO customer_orders (
    customer_id, customer_name, customer_phone, shipping_address,
    subtotal, delivery_fee, total_amount, status, order_number,
    payment_method, payment_status, delivery_slot, estimated_delivery, idempotency_key
  ) VALUES (
    v_user_id, p_customer_name, p_customer_phone, p_shipping_address,
    v_subtotal, v_delivery_fee, v_total, 'Order Placed', v_order_number,
    p_payment_method,
    CASE WHEN p_payment_method = 'cod' THEN 'Pending' ELSE 'Paid' END,
    p_delivery_slot, NOW() + INTERVAL '24 hours', p_idempotency_key
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::INT;
    SELECT * INTO v_product FROM products WHERE id = (v_item->>'product_id')::UUID;

    UPDATE products
    SET available_quantity = available_quantity - v_qty, updated_at = NOW()
    WHERE id = v_product.id;

    INSERT INTO customer_order_items (
      order_id, product_id, product_name, unit_price, quantity, total_price, farmer_id, farmer_name
    ) VALUES (
      v_order_id, v_product.id, v_product.name,
      COALESCE(v_product.selling_price, v_product.price),
      v_qty,
      COALESCE(v_product.selling_price, v_product.price) * v_qty,
      v_product.farmer_id, v_product.farmer_name
    );
  END LOOP;

  INSERT INTO payments (entity_type, entity_id, amount, payment_method, status, transaction_ref)
  VALUES (
    'Customer Checkout', v_order_id::TEXT, v_total,
    UPPER(p_payment_method),
    CASE WHEN p_payment_method = 'cod' THEN 'Pending' ELSE 'Success' END,
    'TXN-' || v_order_number
  );

  INSERT INTO audit_logs (user_id, actor_name, actor_role, action, entity_type, entity_id, new_values)
  VALUES (
    v_user_id, p_customer_name, 'customer', 'CUSTOMER_ORDER_PLACED',
    'customer_orders', v_order_id::TEXT,
    jsonb_build_object('order_number', v_order_number, 'total_amount', v_total, 'items', p_items)
  );

  RETURN jsonb_build_object(
    'id',           v_order_id,
    'order_number', v_order_number,
    'subtotal',     v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'status',       'Order Placed'
  );
END;
$$;

-- New RPC: Atomic Farmer Verification (reflects across farmers, farms, profiles, notifications, audit_logs)
CREATE OR REPLACE FUNCTION public.admin_verify_farmer(
  p_farmer_id UUID,
  p_decision  TEXT,
  p_notes     TEXT DEFAULT NULL,
  p_admin_id  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id    UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_farmer      RECORD;
  v_acct_status TEXT;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert']) THEN
    RAISE EXCEPTION 'Forbidden: only Admin or Agricultural Expert can verify farmers';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected', 'under_review', 'pending') THEN
    RAISE EXCEPTION 'Invalid farmer verification decision: %', p_decision;
  END IF;

  SELECT * INTO v_farmer FROM farmers WHERE id = p_farmer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Farmer not found: %', p_farmer_id; END IF;

  v_acct_status := CASE
    WHEN p_decision = 'approved' THEN 'active'
    WHEN p_decision = 'rejected' THEN 'rejected'
    ELSE 'pending'
  END;

  UPDATE farmers SET
    verification_status = p_decision,
    account_status      = v_acct_status,
    marketplace_enabled = CASE WHEN p_decision = 'rejected' THEN FALSE WHEN p_decision = 'approved' THEN TRUE ELSE marketplace_enabled END,
    verification_notes  = p_notes,
    verified_by         = v_admin_id,
    verified_at         = CASE WHEN p_decision IN ('approved', 'rejected') THEN NOW() ELSE NULL END,
    updated_at          = NOW()
  WHERE id = p_farmer_id;

  IF v_farmer.profile_id IS NOT NULL THEN
    -- Keep farmer profile 'active' so farmers can always use AI Agriculture Assistant independently even if supplier status is rejected/pending
    UPDATE profiles SET
      status     = 'active',
      updated_at = NOW()
    WHERE id = v_farmer.profile_id;

    INSERT INTO notifications (recipient_id, recipient_role, type, title, message, link)
    VALUES (
      v_farmer.profile_id,
      'farmer',
      'verification',
      'Farmer Verification ' || INITCAP(REPLACE(p_decision, '_', ' ')),
      CASE
        WHEN p_decision = 'approved' THEN 'Your farmer profile and verification have been approved. You can now submit products to the marketplace.'
        WHEN p_decision = 'rejected' THEN COALESCE('Commercial supplier onboarding not approved (' || p_notes || '). You can continue using the AI Agriculture Assistant independently.', 'Commercial supplier onboarding was not approved. AI Agriculture Assistant remains active.')
        ELSE COALESCE('Verification note: ' || p_notes, 'Your farmer verification status is now ' || p_decision)
      END,
      '/farmer'
    );
  END IF;

  IF p_decision = 'approved' THEN
    UPDATE farms SET verification_status = 'Verified by Pure Krishi'
    WHERE farmer_id = p_farmer_id AND verification_status = 'Pending Verification';
  ELSIF p_decision = 'under_review' THEN
    UPDATE farms SET verification_status = 'Inspection Scheduled'
    WHERE farmer_id = p_farmer_id AND verification_status = 'Pending Verification';
  END IF;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    v_admin_id,
    v_caller_role,
    'ADMIN_FARMER_VERIFICATION_' || UPPER(p_decision),
    'farmers',
    p_farmer_id::TEXT,
    jsonb_build_object('verification_status', v_farmer.verification_status, 'account_status', v_farmer.account_status),
    jsonb_build_object('verification_status', p_decision, 'account_status', v_acct_status, 'notes', p_notes)
  );

  RETURN jsonb_build_object(
    'farmer_id',           p_farmer_id,
    'verification_status', p_decision,
    'account_status',      v_acct_status
  );
END;
$$;

-- New RPC: Atomic Customer Order Status & Logistics Update
CREATE OR REPLACE FUNCTION public.admin_update_customer_order_status(
  p_order_id            UUID,
  p_status              TEXT,
  p_warehouse_id        UUID DEFAULT NULL,
  p_delivery_partner_id UUID DEFAULT NULL,
  p_tracking_notes      TEXT DEFAULT NULL,
  p_admin_id            UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id    UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_order       RECORD;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']) THEN
    RAISE EXCEPTION 'Forbidden: insufficient role to update order status';
  END IF;
  IF p_status NOT IN ('Order Placed', 'Confirmed', 'Packed', 'Dispatched', 'Out for Delivery', 'Delivered', 'Cancelled') THEN
    RAISE EXCEPTION 'Invalid order status: %', p_status;
  END IF;

  SELECT * INTO v_order FROM customer_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found: %', p_order_id; END IF;

  UPDATE customer_orders SET
    status              = p_status,
    warehouse_id        = COALESCE(p_warehouse_id, warehouse_id),
    delivery_partner_id = COALESCE(p_delivery_partner_id, delivery_partner_id),
    tracking_notes      = COALESCE(p_tracking_notes, tracking_notes),
    updated_at          = NOW()
  WHERE id = p_order_id;

  IF v_order.customer_id IS NOT NULL THEN
    INSERT INTO notifications (recipient_id, recipient_role, type, title, message, link)
    VALUES (
      v_order.customer_id,
      'customer',
      'order',
      'Order ' || COALESCE(v_order.order_number, p_order_id::TEXT) || ': ' || p_status,
      COALESCE(p_tracking_notes, 'Your Pure Krishi order status has been updated to ' || p_status || '.'),
      '/customer'
    );
  END IF;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    v_admin_id,
    v_caller_role,
    'ADMIN_CUSTOMER_ORDER_UPDATED',
    'customer_orders',
    p_order_id::TEXT,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', p_status, 'warehouse_id', p_warehouse_id, 'delivery_partner_id', p_delivery_partner_id)
  );

  RETURN jsonb_build_object('order_id', p_order_id, 'status', p_status);
END;
$$;

-- New RPC: Secure Authorized Order Cancellation & Refund (restores stock atomically)
CREATE OR REPLACE FUNCTION public.admin_cancel_and_refund_order(
  p_order_id     UUID,
  p_reason       TEXT,
  p_issue_refund BOOLEAN DEFAULT TRUE,
  p_admin_id     UUID    DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service       BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id         UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role      TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_order            RECORD;
  v_item             RECORD;
  v_next_pay_status  TEXT;
  v_refund_recorded  BOOLEAN := FALSE;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin']) THEN
    RAISE EXCEPTION 'Forbidden: only Super Admin or Operations Admin can cancel and refund orders';
  END IF;

  SELECT * INTO v_order FROM customer_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found: %', p_order_id;
  END IF;
  IF v_order.status = 'Cancelled' THEN
    RAISE EXCEPTION 'Order % is already cancelled', COALESCE(v_order.order_number, p_order_id::TEXT);
  END IF;
  IF v_order.status = 'Delivered' THEN
    RAISE EXCEPTION 'Delivered orders cannot be cancelled directly via quick cancel';
  END IF;

  -- Restore product stock atomically for every item on the order
  FOR v_item IN SELECT product_id, quantity FROM customer_order_items WHERE order_id = p_order_id LOOP
    IF v_item.product_id IS NOT NULL THEN
      UPDATE products
      SET available_quantity = available_quantity + v_item.quantity,
          updated_at = NOW()
      WHERE id = v_item.product_id;
    END IF;
  END LOOP;

  v_next_pay_status := CASE
    WHEN p_issue_refund AND COALESCE(v_order.payment_status, 'Pending') = 'Paid' THEN 'Refunded'
    ELSE COALESCE(v_order.payment_status, 'Pending')
  END;

  UPDATE customer_orders SET
    status         = 'Cancelled',
    payment_status = v_next_pay_status,
    tracking_notes = COALESCE(NULLIF(TRIM(p_reason), ''), 'Cancelled by Administrator'),
    updated_at     = NOW()
  WHERE id = p_order_id;

  IF p_issue_refund AND COALESCE(v_order.payment_status, 'Pending') = 'Paid' THEN
    INSERT INTO payments (entity_type, entity_id, amount, payment_method, status, transaction_ref)
    VALUES (
      'Customer Refund',
      p_order_id::TEXT,
      v_order.total_amount,
      UPPER(COALESCE(v_order.payment_method, 'UPI')),
      'Refunded',
      'RFD-' || COALESCE(v_order.order_number, substr(p_order_id::TEXT, 1, 8)) || '-' || substr(replace(uuid_generate_v4()::TEXT, '-', ''), 1, 4)
    );
    v_refund_recorded := TRUE;
  END IF;

  IF v_order.customer_id IS NOT NULL THEN
    INSERT INTO notifications (recipient_id, recipient_role, type, title, message, link)
    VALUES (
      v_order.customer_id,
      'customer',
      'order',
      'Order Cancelled: ' || COALESCE(v_order.order_number, p_order_id::TEXT),
      CASE
        WHEN v_refund_recorded THEN 'Your order was cancelled and a refund of INR ' || v_order.total_amount || ' has been initiated. Reason: ' || COALESCE(p_reason, 'Admin cancellation')
        ELSE 'Your order was cancelled. Reason: ' || COALESCE(p_reason, 'Admin cancellation')
      END,
      '/customer'
    );
  END IF;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    v_admin_id,
    v_caller_role,
    'ADMIN_ORDER_CANCELLED_REFUNDED',
    'customer_orders',
    p_order_id::TEXT,
    jsonb_build_object('status', v_order.status, 'payment_status', v_order.payment_status),
    jsonb_build_object('status', 'Cancelled', 'payment_status', v_next_pay_status, 'reason', p_reason, 'refund_recorded', v_refund_recorded)
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'status', 'Cancelled',
    'payment_status', v_next_pay_status,
    'refund_recorded', v_refund_recorded
  );
END;
$$;

-- New RPC: Independent Marketplace Supplier Permission Toggle (keeps AI Assistant independent)
CREATE OR REPLACE FUNCTION public.admin_set_farmer_marketplace_permission(
  p_farmer_id UUID,
  p_enabled   BOOLEAN,
  p_notes     TEXT DEFAULT NULL,
  p_admin_id  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_admin_id    UUID := CASE WHEN v_is_service THEN COALESCE(p_admin_id, (SELECT auth.uid())) ELSE (SELECT auth.uid()) END;
  v_caller_role TEXT := COALESCE(private.current_active_role(), 'super_admin');
  v_farmer      RECORD;
BEGIN
  IF NOT v_is_service AND NOT private.is_admin_staff(ARRAY['super_admin', 'operations_admin']) THEN
    RAISE EXCEPTION 'Forbidden: only Admin can manage supplier marketplace permissions';
  END IF;

  SELECT * INTO v_farmer FROM farmers WHERE id = p_farmer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Farmer not found: %', p_farmer_id; END IF;

  UPDATE farmers SET
    marketplace_enabled = p_enabled,
    verification_notes  = COALESCE(NULLIF(TRIM(p_notes), ''), verification_notes),
    updated_at          = NOW()
  WHERE id = p_farmer_id;

  IF v_farmer.profile_id IS NOT NULL THEN
    INSERT INTO notifications (recipient_id, recipient_role, type, title, message, link)
    VALUES (
      v_farmer.profile_id,
      'farmer',
      'verification',
      CASE WHEN p_enabled THEN 'Supplier Marketplace Access Enabled' ELSE 'Supplier Marketplace Access Paused' END,
      CASE
        WHEN p_enabled THEN 'Admin enabled your commercial supplier permissions. You may submit products & stock.'
        ELSE COALESCE('Commercial supplier submissions paused: ' || p_notes || '. AI Agriculture Assistant remains available.', 'Commercial supplier submissions paused. AI Agriculture Assistant remains available.')
      END,
      '/farmer'
    );
  END IF;

  INSERT INTO audit_logs (user_id, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    v_admin_id, v_caller_role,
    'ADMIN_FARMER_MARKETPLACE_PERMISSION',
    'farmers', p_farmer_id::TEXT,
    jsonb_build_object('marketplace_enabled', v_farmer.marketplace_enabled),
    jsonb_build_object('marketplace_enabled', p_enabled, 'notes', p_notes)
  );

  RETURN jsonb_build_object('farmer_id', p_farmer_id, 'marketplace_enabled', p_enabled);
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. REALTIME PUBLICATION FOR ALL SHARED ECOSYSTEM TABLES
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY[
    'profiles', 'farmers', 'farms', 'crops', 'harvest_batches',
    'products', 'product_categories', 'farmer_product_submissions', 'stock_submissions',
    'customer_orders', 'customer_order_items', 'payments', 'customer_feedback',
    'expert_reviews', 'notifications', 'buyer_requirements', 'buyer_requirement_items',
    'farmer_allocations', 'warehouses', 'warehouse_inventory', 'inventory_movements'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY tbls LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tbl
      ) AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

-- =============================================================================
-- END OF 002_admin_rbac_and_features.sql
-- =============================================================================
