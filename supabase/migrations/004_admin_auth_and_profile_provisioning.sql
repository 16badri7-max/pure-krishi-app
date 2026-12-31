-- =============================================================================
-- PURE KRISHI — ADMIN AUTHENTICATION, RBAC HARDENING & PROFILE PROVISIONING
-- File: 004_admin_auth_and_profile_provisioning.sql
--
-- Safe, additive, idempotent migration. Does NOT:
--   - Disable RLS on any table
--   - Drop or recreate any existing tables or delete user data
--   - Overwrite place_customer_order or checkout changes from 003
--   - Allow public signup to grant any admin/staff role
--
-- What it does:
--   1. Hardens private schema RBAC helpers (search_path = '', auth.uid() caching)
--   2. Fixes NULL-comparison fail-open gap in enforce_profile_role_security()
--   3. Hardens handle_auth_user_created() to prevent duplicates & admin escalation
--   4. Adds server-side-only bootstrap_first_super_admin() (locks once 1 exists)
--   5. Adds admin_provision_staff_profile() RPC for ongoing authorized provisioning
--   6. Adds service-only sync_missing_auth_profiles() backfill (customer/farmer only)
--   7. Ensures role_permissions + scoped RLS for all 5 authorized Admin roles:
--      super_admin, operations_admin, warehouse_staff, agricultural_expert, delivery_partner
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. ENSURE ROLE ENUM INCLUDES agricultural_expert (idempotent)
-- ---------------------------------------------------------------------------
ALTER TYPE user_role_enum ADD VALUE IF NOT EXISTS 'agricultural_expert';

-- ---------------------------------------------------------------------------
-- 2. PRIVATE SECURITY SCHEMA & AUTHORITATIVE ACTIVE-ROLE HELPERS
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.is_trusted_service_role()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(current_setting('role', TRUE), '') IN ('service_role', 'postgres')
      OR (
        COALESCE(current_setting('role', TRUE), '') IN ('', 'none')
        AND session_user = 'postgres'
      );
$$;

CREATE OR REPLACE FUNCTION private.current_active_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role::TEXT
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
    AND p.status = 'active';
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
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.status = 'active'
      AND p.role::TEXT = ANY(allowed_roles)
  );
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_trusted_service_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_trusted_service_role() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_active_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_active_role() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_admin_staff(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin_staff(TEXT[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_pure_krishi_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role::TEXT IN ('super_admin', 'operations_admin')
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role::TEXT
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
    AND p.status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- 3. HARDENED AUTH SIGNUP TRIGGER (NO DUPLICATES, NO ADMIN ESCALATION)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_auth_user_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_email    TEXT := LOWER(TRIM(COALESCE(NEW.email, NEW.id::TEXT || '@purekrishi.local')));
  v_requested_role TEXT := LOWER(TRIM(COALESCE(NEW.raw_user_meta_data->>'role', 'customer')));
  v_safe_role      user_role_enum;
  v_display_name   TEXT;
BEGIN
  -- Public signup may ONLY create 'customer' or 'farmer'. Every other role
  -- (super_admin, operations_admin, warehouse_staff, agricultural_expert,
  -- expert, delivery_partner, buyer) is strictly downgraded to 'customer'.
  v_safe_role := CASE
    WHEN v_requested_role = 'farmer' THEN 'farmer'::user_role_enum
    ELSE 'customer'::user_role_enum
  END;

  v_display_name := COALESCE(
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'name', '')), ''),
    NULLIF(split_part(v_clean_email, '@', 1), ''),
    'User'
  );

  -- Prevent duplicate profiles on email collisions without aborting auth creation
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE LOWER(email) = v_clean_email AND id <> NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, name, phone, role, status)
  VALUES (
    NEW.id,
    v_clean_email,
    v_display_name,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), ''),
    v_safe_role,
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Ensure trigger on auth.users exists without duplicating it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND t.tgname = 'on_auth_user_created'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_created();
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. FAIL-CLOSED ROLE & STATUS SECURITY TRIGGER ON public.profiles
--    Fixes NULL comparison bug: COALESCE(v_caller_role, '') prevents
--    NULL NOT IN (...) / NULL <> 'super_admin' from failing open.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_profile_role_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role TEXT := COALESCE(private.current_active_role(), '');
  v_is_service  BOOLEAN := private.is_trusted_service_role();
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.email := LOWER(TRIM(NEW.email));
    IF NOT v_is_service THEN
      IF v_caller_role NOT IN ('super_admin', 'operations_admin')
         AND NEW.role::TEXT NOT IN ('customer', 'farmer') THEN
        NEW.role := 'customer'::user_role_enum;
      END IF;
      IF NEW.role::TEXT = 'super_admin' AND v_caller_role <> 'super_admin' THEN
        RAISE EXCEPTION 'Unauthorized: only Super Admin can create Super Admin accounts';
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.email := LOWER(TRIM(NEW.email));
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Immutable field: profile id cannot be changed';
    END IF;
    IF NOT v_is_service THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        IF v_caller_role NOT IN ('super_admin', 'operations_admin') THEN
          RAISE EXCEPTION 'Unauthorized: only Admin can modify user roles';
        END IF;
        IF (NEW.role::TEXT = 'super_admin' OR OLD.role::TEXT = 'super_admin')
           AND v_caller_role <> 'super_admin' THEN
          RAISE EXCEPTION 'Unauthorized: only Super Admin can assign or modify Super Admin roles';
        END IF;
      END IF;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF v_caller_role NOT IN ('super_admin', 'operations_admin') THEN
          RAISE EXCEPTION 'Unauthorized: only Admin can change account status';
        END IF;
        IF OLD.role::TEXT = 'super_admin' AND v_caller_role <> 'super_admin' THEN
          RAISE EXCEPTION 'Unauthorized: only Super Admin can change Super Admin account status';
        END IF;
      END IF;
      IF NEW.email IS DISTINCT FROM OLD.email
         AND OLD.role::TEXT = 'super_admin'
         AND v_caller_role <> 'super_admin' THEN
        RAISE EXCEPTION 'Unauthorized: only Super Admin can update Super Admin account details';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_role_security ON public.profiles;
CREATE TRIGGER trg_enforce_profile_role_security
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role_security();

-- ---------------------------------------------------------------------------
-- 5. SECURE PROVISIONING RPCS (NO DUPLICATES, NO PUBLIC ESCALATION)
-- ---------------------------------------------------------------------------

-- 5a. One-time first super_admin bootstrap (SQL Editor / service_role ONLY)
CREATE OR REPLACE FUNCTION public.bootstrap_first_super_admin(
  p_email TEXT,
  p_name  TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_auth_user   RECORD;
  v_display     TEXT;
  v_conflict_id UUID;
BEGIN
  IF NOT private.is_trusted_service_role() THEN
    RAISE EXCEPTION 'Forbidden: bootstrap_first_super_admin may only run via service_role or Postgres SQL Editor';
  END IF;

  IF v_clean_email = '' THEN
    RAISE EXCEPTION 'Email is required to bootstrap the first super_admin';
  END IF;

  -- Lock permanently once at least one active super_admin exists
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE role::TEXT = 'super_admin' AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Bootstrap locked: an active super_admin already exists. Use admin_provision_staff_profile instead.';
  END IF;

  SELECT id, email, email_confirmed_at, raw_user_meta_data
    INTO v_auth_user
    FROM auth.users
   WHERE LOWER(email) = v_clean_email
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No Supabase Auth account found for "%". Create and confirm the user in Supabase Auth first.', v_clean_email;
  END IF;

  IF v_auth_user.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Auth account "%" is not email-confirmed yet. Confirm the email before provisioning super_admin.', v_clean_email;
  END IF;

  SELECT id INTO v_conflict_id
    FROM public.profiles
   WHERE LOWER(email) = v_clean_email AND id <> v_auth_user.id
   LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate profile conflict: email "%" is already linked to profile id %', v_clean_email, v_conflict_id;
  END IF;

  v_display := COALESCE(
    NULLIF(TRIM(COALESCE(p_name, '')), ''),
    NULLIF(TRIM(COALESCE(v_auth_user.raw_user_meta_data->>'name', '')), ''),
    split_part(v_clean_email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, name, role, status)
  VALUES (v_auth_user.id, v_clean_email, v_display, 'super_admin'::user_role_enum, 'active')
  ON CONFLICT (id) DO UPDATE SET
    email      = EXCLUDED.email,
    name       = COALESCE(NULLIF(TRIM(public.profiles.name), ''), EXCLUDED.name),
    role       = 'super_admin'::user_role_enum,
    status     = 'active',
    updated_at = NOW();

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'employees'
  ) THEN
    INSERT INTO public.employees (profile_id, full_name, email, role_title, department, access_role, status)
    VALUES (v_auth_user.id, v_display, v_clean_email, 'Super Administrator', 'Executive Governance', 'super_admin'::user_role_enum, 'active')
    ON CONFLICT (email) DO UPDATE SET
      profile_id  = EXCLUDED.profile_id,
      full_name   = COALESCE(NULLIF(TRIM(public.employees.full_name), ''), EXCLUDED.full_name),
      access_role = 'super_admin'::user_role_enum,
      status      = 'active',
      updated_at  = NOW();
  END IF;

  INSERT INTO public.audit_logs (user_id, actor_name, actor_role, action, entity_type, entity_id, new_values)
  VALUES (
    v_auth_user.id,
    v_display,
    'super_admin',
    'SUPER_ADMIN_BOOTSTRAPPED',
    'profiles',
    v_auth_user.id::TEXT,
    jsonb_build_object('email', v_clean_email, 'role', 'super_admin', 'status', 'active')
  );

  RETURN jsonb_build_object(
    'id', v_auth_user.id,
    'email', v_clean_email,
    'name', v_display,
    'role', 'super_admin',
    'status', 'active'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_first_super_admin(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_super_admin(TEXT, TEXT) TO service_role;

-- 5b. Authorized Admin / Staff profile provisioning (for existing confirmed auth.users)
CREATE OR REPLACE FUNCTION public.admin_provision_staff_profile(
  p_email        TEXT,
  p_role         TEXT,
  p_name         TEXT DEFAULT NULL,
  p_phone        TEXT DEFAULT NULL,
  p_department   TEXT DEFAULT 'Operations',
  p_role_title   TEXT DEFAULT NULL,
  p_warehouse_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service  BOOLEAN := private.is_trusted_service_role();
  v_caller_id   UUID := (SELECT auth.uid());
  v_caller_role TEXT := COALESCE(private.current_active_role(), '');
  v_caller_name TEXT := 'System Service';
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_clean_role  TEXT := LOWER(TRIM(COALESCE(p_role, '')));
  v_auth_user   RECORD;
  v_existing    RECORD;
  v_conflict_id UUID;
  v_display     TEXT;
  v_title       TEXT;
BEGIN
  IF NOT v_is_service AND v_caller_role NOT IN ('super_admin', 'operations_admin') THEN
    RAISE EXCEPTION 'Forbidden: only Super Admin or Operations Admin can provision staff profiles';
  END IF;

  IF v_clean_email = '' THEN
    RAISE EXCEPTION 'Email is required to provision a staff profile';
  END IF;

  IF v_clean_role NOT IN ('super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'delivery_partner') THEN
    RAISE EXCEPTION 'Invalid admin role "%". Allowed: super_admin, operations_admin, warehouse_staff, agricultural_expert, delivery_partner', v_clean_role;
  END IF;

  IF NOT v_is_service AND v_clean_role = 'super_admin' AND v_caller_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Forbidden: only Super Admin can provision or promote Super Admin accounts';
  END IF;

  SELECT id, email, email_confirmed_at, raw_user_meta_data
    INTO v_auth_user
    FROM auth.users
   WHERE LOWER(email) = v_clean_email
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No Supabase Auth account found for "%". Create/invite this user in Supabase Authentication first.', v_clean_email;
  END IF;

  IF v_auth_user.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Email "%" must be confirmed in Supabase Auth before assigning admin access.', v_clean_email;
  END IF;

  SELECT id INTO v_conflict_id
    FROM public.profiles
   WHERE LOWER(email) = v_clean_email AND id <> v_auth_user.id
   LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate profile conflict: email "%" is already assigned to profile id %', v_clean_email, v_conflict_id;
  END IF;

  SELECT id, role::TEXT AS role, status
    INTO v_existing
    FROM public.profiles
   WHERE id = v_auth_user.id
   LIMIT 1;

  IF FOUND AND v_existing.role = 'super_admin' AND NOT v_is_service AND v_caller_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Forbidden: only Super Admin can modify an existing Super Admin profile';
  END IF;

  IF v_caller_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(TRIM(name), ''), email, 'Admin Operator')
      INTO v_caller_name
      FROM public.profiles
     WHERE id = v_caller_id;
  END IF;

  v_display := COALESCE(
    NULLIF(TRIM(COALESCE(p_name, '')), ''),
    NULLIF(TRIM(COALESCE(v_auth_user.raw_user_meta_data->>'name', '')), ''),
    split_part(v_clean_email, '@', 1)
  );

  v_title := COALESCE(
    NULLIF(TRIM(COALESCE(p_role_title, '')), ''),
    INITCAP(REPLACE(v_clean_role, '_', ' '))
  );

  INSERT INTO public.profiles (id, email, name, phone, role, status)
  VALUES (
    v_auth_user.id,
    v_clean_email,
    v_display,
    NULLIF(TRIM(COALESCE(p_phone, '')), ''),
    v_clean_role::user_role_enum,
    'active'
  )
  ON CONFLICT (id) DO UPDATE SET
    email      = EXCLUDED.email,
    name       = COALESCE(NULLIF(TRIM(COALESCE(p_name, '')), ''), public.profiles.name),
    phone      = COALESCE(NULLIF(TRIM(COALESCE(p_phone, '')), ''), public.profiles.phone),
    role       = EXCLUDED.role,
    status     = 'active',
    updated_at = NOW();

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'employees'
  ) THEN
    INSERT INTO public.employees (
      profile_id, full_name, email, phone, role_title, department,
      access_role, assigned_warehouse_id, status
    )
    VALUES (
      v_auth_user.id,
      v_display,
      v_clean_email,
      NULLIF(TRIM(COALESCE(p_phone, '')), ''),
      v_title,
      COALESCE(NULLIF(TRIM(COALESCE(p_department, '')), ''), 'Operations'),
      v_clean_role::user_role_enum,
      p_warehouse_id,
      'active'
    )
    ON CONFLICT (email) DO UPDATE SET
      profile_id            = EXCLUDED.profile_id,
      full_name             = EXCLUDED.full_name,
      phone                 = COALESCE(EXCLUDED.phone, public.employees.phone),
      role_title            = EXCLUDED.role_title,
      department            = EXCLUDED.department,
      access_role           = EXCLUDED.access_role,
      assigned_warehouse_id = COALESCE(EXCLUDED.assigned_warehouse_id, public.employees.assigned_warehouse_id),
      status                = 'active',
      updated_at            = NOW();
  END IF;

  INSERT INTO public.notifications (recipient_id, recipient_role, type, title, message, link)
  VALUES (
    v_auth_user.id,
    v_clean_role,
    'verification',
    'Admin Access Provisioned: ' || v_title,
    'Your Pure Krishi Admin account is active with role ' || v_clean_role || '.',
    '/dashboard'
  );

  INSERT INTO public.audit_logs (user_id, actor_name, actor_role, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    COALESCE(v_caller_id, v_auth_user.id),
    v_caller_name,
    CASE WHEN v_is_service AND v_caller_role = '' THEN 'service_role' ELSE v_caller_role END,
    'ADMIN_PROFILE_PROVISIONED',
    'profiles',
    v_auth_user.id::TEXT,
    CASE WHEN v_existing.id IS NOT NULL THEN jsonb_build_object('role', v_existing.role, 'status', v_existing.status) ELSE NULL END,
    jsonb_build_object('email', v_clean_email, 'role', v_clean_role, 'status', 'active', 'department', COALESCE(NULLIF(TRIM(COALESCE(p_department, '')), ''), 'Operations'))
  );

  RETURN jsonb_build_object(
    'id', v_auth_user.id,
    'email', v_clean_email,
    'name', v_display,
    'role', v_clean_role,
    'status', 'active'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_provision_staff_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_provision_staff_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) TO authenticated, service_role;

-- 5c. Service-only backfill for auth.users missing profiles (customer/farmer ONLY)
CREATE OR REPLACE FUNCTION public.sync_missing_auth_profiles()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user          RECORD;
  v_inserted      INT := 0;
  v_clean_email   TEXT;
  v_safe_role     user_role_enum;
  v_display_name  TEXT;
BEGIN
  IF NOT private.is_trusted_service_role() THEN
    RAISE EXCEPTION 'Forbidden: sync_missing_auth_profiles may only run via service_role or Postgres SQL Editor';
  END IF;

  FOR v_user IN
    SELECT u.id, u.email, u.raw_user_meta_data
      FROM auth.users u
      LEFT JOIN public.profiles p ON p.id = u.id
     WHERE p.id IS NULL
  LOOP
    v_clean_email := LOWER(TRIM(COALESCE(v_user.email, v_user.id::TEXT || '@purekrishi.local')));
    IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(email) = v_clean_email) THEN
      CONTINUE;
    END IF;

    v_safe_role := CASE
      WHEN LOWER(TRIM(COALESCE(v_user.raw_user_meta_data->>'role', ''))) = 'farmer' THEN 'farmer'::user_role_enum
      ELSE 'customer'::user_role_enum
    END;

    v_display_name := COALESCE(
      NULLIF(TRIM(COALESCE(v_user.raw_user_meta_data->>'name', '')), ''),
      NULLIF(split_part(v_clean_email, '@', 1), ''),
      'User'
    );

    INSERT INTO public.profiles (id, email, name, phone, role, status)
    VALUES (
      v_user.id,
      v_clean_email,
      v_display_name,
      NULLIF(TRIM(COALESCE(v_user.raw_user_meta_data->>'phone', '')), ''),
      v_safe_role,
      'active'
    )
    ON CONFLICT (id) DO NOTHING;

    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_missing_auth_profiles() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_missing_auth_profiles() TO service_role;

-- ---------------------------------------------------------------------------
-- 6. ROLE PERMISSIONS TABLE & SEED (5 AUTHORIZED ADMIN ROLES)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role        TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

INSERT INTO public.role_permissions (role, label, description, permissions) VALUES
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
-- 7. SCOPED RLS POLICIES FOR ALL 5 ADMIN ROLES (PRESERVES RLS ON EVERY TABLE)
-- ---------------------------------------------------------------------------

-- profiles: strict self-read + scoped admin staff reads; protect super_admin deletes
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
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

DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;
CREATE POLICY "profiles_delete_admin" ON public.profiles
  FOR DELETE TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin'])
    OR (
      private.is_admin_staff(ARRAY['operations_admin'])
      AND role::TEXT <> 'super_admin'
    )
  );

-- role_permissions
DROP POLICY IF EXISTS "role_permissions_staff_select" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_super_admin_write" ON public.role_permissions;

CREATE POLICY "role_permissions_staff_select" ON public.role_permissions
  FOR SELECT TO authenticated
  USING (
    private.is_admin_staff(ARRAY[
      'super_admin', 'operations_admin', 'warehouse_staff',
      'agricultural_expert', 'expert', 'delivery_partner'
    ])
  );

CREATE POLICY "role_permissions_super_admin_write" ON public.role_permissions
  FOR ALL TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin']));

-- warehouse_inventory & inventory_movements: warehouse_staff read/write
DROP POLICY IF EXISTS "warehouse_inventory_staff_select" ON public.warehouse_inventory;
DROP POLICY IF EXISTS "warehouse_inventory_staff_write" ON public.warehouse_inventory;
DROP POLICY IF EXISTS "warehouse_inventory_admin_write" ON public.warehouse_inventory;
CREATE POLICY "warehouse_inventory_staff_write" ON public.warehouse_inventory
  FOR ALL TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

DROP POLICY IF EXISTS "inventory_movements_staff_select" ON public.inventory_movements;
DROP POLICY IF EXISTS "inventory_movements_staff_insert" ON public.inventory_movements;
CREATE POLICY "inventory_movements_staff_select" ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));
CREATE POLICY "inventory_movements_staff_insert" ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

-- warehouses: ensure agricultural_expert is excluded; warehouse_staff & delivery_partner can read
DROP POLICY IF EXISTS "warehouses_staff_select" ON public.warehouses;
CREATE POLICY "warehouses_staff_select" ON public.warehouses
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

-- stock_submissions: warehouse_staff can inspect & review
DROP POLICY IF EXISTS "ss_farmer_or_admin_select" ON public.stock_submissions;
CREATE POLICY "ss_farmer_or_admin_select" ON public.stock_submissions
  FOR SELECT TO authenticated
  USING (
    submitted_by = (SELECT auth.uid())
    OR farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff'])
  );

DROP POLICY IF EXISTS "ss_admin_update" ON public.stock_submissions;
CREATE POLICY "ss_admin_update" ON public.stock_submissions
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff']));

-- customer_orders & customer_order_items: warehouse_staff & delivery_partner fulfilment scope
DROP POLICY IF EXISTS "customer_orders_customer_select" ON public.customer_orders;
CREATE POLICY "customer_orders_customer_select" ON public.customer_orders
  FOR SELECT TO authenticated
  USING (
    customer_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
  );

DROP POLICY IF EXISTS "customer_orders_admin_update" ON public.customer_orders;
CREATE POLICY "customer_orders_admin_update" ON public.customer_orders
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

DROP POLICY IF EXISTS "customer_order_items_customer_select" ON public.customer_order_items;
CREATE POLICY "customer_order_items_customer_select" ON public.customer_order_items
  FOR SELECT TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
    OR order_id IN (SELECT id FROM public.customer_orders WHERE customer_id = (SELECT auth.uid()))
    OR farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
  );

-- deliveries & purchase_orders: delivery_partner and warehouse_staff
DROP POLICY IF EXISTS "deliveries_partner_select" ON public.deliveries;
DROP POLICY IF EXISTS "deliveries_partner_update" ON public.deliveries;
CREATE POLICY "deliveries_partner_select" ON public.deliveries
  FOR SELECT TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));
CREATE POLICY "deliveries_partner_update" ON public.deliveries
  FOR UPDATE TO authenticated
  USING (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']))
  WITH CHECK (private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner']));

DROP POLICY IF EXISTS "purchase_orders_delivery_select" ON public.purchase_orders;
CREATE POLICY "purchase_orders_delivery_select" ON public.purchase_orders
  FOR SELECT TO authenticated
  USING (
    delivery_partner_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'])
  );

-- agricultural_expert + legacy expert scope across farmers, farms, crops, batches, inspections, AI, reviews
DROP POLICY IF EXISTS "farmers_self_or_admin_write" ON public.farmers;
CREATE POLICY "farmers_self_or_admin_write" ON public.farmers
  FOR ALL TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    profile_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "farms_farmer_or_admin" ON public.farms;
CREATE POLICY "farms_farmer_or_admin" ON public.farms
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "crops_farmer_or_admin" ON public.crops;
CREATE POLICY "crops_farmer_or_admin" ON public.crops
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

DROP POLICY IF EXISTS "harvest_batches_farmer_or_admin" ON public.harvest_batches;
CREATE POLICY "harvest_batches_farmer_or_admin" ON public.harvest_batches
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'warehouse_staff', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "quality_inspections_admin_expert" ON public.quality_inspections;
CREATE POLICY "quality_inspections_admin_expert" ON public.quality_inspections
  FOR ALL TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert', 'warehouse_staff'])
    OR inspector_id = (SELECT auth.uid())
  )
  WITH CHECK (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "ai_conversations_farmer_or_admin" ON public.ai_conversations;
CREATE POLICY "ai_conversations_farmer_or_admin" ON public.ai_conversations
  FOR ALL TO authenticated
  USING (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

DROP POLICY IF EXISTS "ai_messages_farmer_or_admin" ON public.ai_messages;
CREATE POLICY "ai_messages_farmer_or_admin" ON public.ai_messages
  FOR ALL TO authenticated
  USING (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
    OR conversation_id IN (
      SELECT ac.id FROM public.ai_conversations ac
      JOIN public.farmers f ON f.id = ac.farmer_id
      WHERE f.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
    OR conversation_id IN (
      SELECT ac.id FROM public.ai_conversations ac
      JOIN public.farmers f ON f.id = ac.farmer_id
      WHERE f.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "expert_reviews_farmer_select" ON public.expert_reviews;
CREATE POLICY "expert_reviews_farmer_select" ON public.expert_reviews
  FOR SELECT TO authenticated
  USING (
    farmer_id IN (SELECT id FROM public.farmers WHERE profile_id = (SELECT auth.uid()))
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

DROP POLICY IF EXISTS "expert_reviews_expert_update" ON public.expert_reviews;
CREATE POLICY "expert_reviews_expert_update" ON public.expert_reviews
  FOR UPDATE TO authenticated
  USING (
    assigned_expert_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  )
  WITH CHECK (
    assigned_expert_id = (SELECT auth.uid())
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin', 'agricultural_expert', 'expert'])
  );

-- notifications: allow admin staff to see role-scoped or personal notifications
DROP POLICY IF EXISTS "notifications_recipient_select" ON public.notifications;
DROP POLICY IF EXISTS "notifications_recipient_update" ON public.notifications;

CREATE POLICY "notifications_recipient_select" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    OR recipient_role = private.current_active_role()
    OR recipient_role = 'all'
    OR private.is_admin_staff(ARRAY['super_admin', 'operations_admin'])
  );

CREATE POLICY "notifications_recipient_update" ON public.notifications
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

-- =============================================================================
-- END OF 004_admin_auth_and_profile_provisioning.sql
-- =============================================================================
