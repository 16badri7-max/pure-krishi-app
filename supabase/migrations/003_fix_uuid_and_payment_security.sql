-- =============================================================================
-- PURE KRISHI — UUID STANDARDIZATION & CHECKOUT PAYMENT SECURITY MIGRATION
-- File: 003_fix_uuid_and_payment_security.sql
--
-- Fixes critical checkout error:
--   ERROR: function uuid_generate_v4() does not exist
--
-- Root cause:
--   In Supabase PostgreSQL, uuid-ossp lives in the `extensions` schema, not
--   `public`. SECURITY DEFINER RPCs with `SET search_path = public` (such as
--   place_customer_order and admin_cancel_and_refund_order) and defaults using
--   uuid_generate_v4() fail when `extensions` is not on search_path.
--
-- Safe & idempotent:
--   - Uses built-in PostgreSQL core `gen_random_uuid()` (no extension needed).
--   - Does NOT drop, recreate, or truncate any existing tables.
--   - Preserves all primary keys, foreign keys, and existing rows.
--   - Safe to run whether 002_admin_rbac_and_features.sql is already applied or not.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. STANDARDIZE ALL public TABLE UUID DEFAULTS FROM uuid_generate_v4()
--    TO gen_random_uuid() (preserves all PKs, FKs, constraints, and data)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT table_schema, table_name, column_name, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'uuid'
      AND column_default IS NOT NULL
      AND column_default ILIKE '%uuid_generate_v4%'
    ORDER BY table_name, column_name
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT gen_random_uuid()',
      r.table_schema,
      r.table_name,
      r.column_name
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. SAFE PAYMENT DEFAULTS ON customer_orders & payments
--    (never default unverified payments to Paid/Success; does not alter existing rows)
-- ---------------------------------------------------------------------------
ALTER TABLE public.customer_orders
  ALTER COLUMN payment_status SET DEFAULT 'Pending';
ALTER TABLE public.payments
  ALTER COLUMN status SET DEFAULT 'Pending';

-- Ensure additive notification metadata columns exist (matches 002)
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS recipient_role TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'info';

-- Ensure platform_settings delivery_fee entry exists (matches 001)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'platform_settings'
  ) THEN
    INSERT INTO public.platform_settings (key, value, description)
    VALUES ('delivery_fee', '{"standard": 40, "free_above": 999}', 'Customer delivery pricing rules')
    ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. REPLACE place_customer_order WITH gen_random_uuid(), TRANSACTIONAL
--    INTEGRITY, IDEMPOTENCY OWNERSHIP CHECK, AND SAFE PAYMENT STATUS
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.place_customer_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT);
DROP FUNCTION IF EXISTS public.place_customer_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, UUID);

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
  v_is_service       BOOLEAN := current_setting('role', TRUE) IN ('service_role', 'postgres');
  v_user_id          UUID := CASE
                               WHEN v_is_service THEN COALESCE(p_customer_id, (SELECT auth.uid()))
                               ELSE (SELECT auth.uid())
                             END;
  v_existing_order   RECORD;
  v_item             RECORD;
  v_product          RECORD;
  v_payment_method   TEXT := LOWER(TRIM(COALESCE(p_payment_method, 'upi')));
  v_clean_phone      TEXT := TRIM(COALESCE(p_customer_phone, ''));
  v_clean_address    TEXT := TRIM(COALESCE(p_shipping_address, ''));
  v_clean_name       TEXT := TRIM(COALESCE(p_customer_name, ''));
  v_clean_slot       TEXT := COALESCE(NULLIF(TRIM(p_delivery_slot), ''), 'Tomorrow Morning (07:00 AM - 10:00 AM)');
  v_clean_idem       TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  v_subtotal         NUMERIC(10,2) := 0;
  v_std_delivery_fee NUMERIC(10,2) := 40.00;
  v_free_above       NUMERIC(10,2) := 999.00;
  v_delivery_fee     NUMERIC(10,2) := 40.00;
  v_total            NUMERIC(10,2);
  v_order_id         UUID;
  v_order_number     TEXT;
  v_item_count       INT := 0;
  v_fee_cfg          JSONB;
BEGIN
  -- 1. Authentication check
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order';
  END IF;

  -- 2. Input validation
  IF v_clean_phone = '' THEN
    RAISE EXCEPTION 'Contact phone number is required';
  END IF;
  IF v_clean_address = '' THEN
    RAISE EXCEPTION 'Delivery address is required';
  END IF;
  IF v_clean_name = '' THEN
    SELECT COALESCE(NULLIF(TRIM(name), ''), email, 'Pure Krishi Customer')
      INTO v_clean_name
      FROM public.profiles
     WHERE id = v_user_id;
    v_clean_name := COALESCE(v_clean_name, 'Pure Krishi Customer');
  END IF;
  IF v_payment_method NOT IN ('upi', 'cod', 'card', 'netbanking') THEN
    RAISE EXCEPTION 'Unsupported payment method "%". Allowed: upi, cod, card, netbanking', v_payment_method;
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  -- 3. Idempotency check (prevents duplicate orders on repeated submits; scoped to owner)
  IF v_clean_idem IS NOT NULL THEN
    SELECT id, customer_id, order_number, subtotal, delivery_fee, total_amount,
           status, payment_method, payment_status, delivery_slot
      INTO v_existing_order
      FROM public.customer_orders
     WHERE idempotency_key = v_clean_idem;
    IF FOUND THEN
      IF v_existing_order.customer_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'Invalid idempotency key';
      END IF;
      RETURN jsonb_build_object(
        'id',             v_existing_order.id,
        'customer_id',    v_existing_order.customer_id,
        'order_number',   v_existing_order.order_number,
        'subtotal',       v_existing_order.subtotal,
        'delivery_fee',   v_existing_order.delivery_fee,
        'total_amount',   v_existing_order.total_amount,
        'status',         v_existing_order.status,
        'payment_method', v_existing_order.payment_method,
        'payment_status', v_existing_order.payment_status,
        'delivery_slot',  v_existing_order.delivery_slot,
        'deduplicated',   TRUE
      );
    END IF;
  END IF;

  -- 4. Validate raw JSON item structure before aggregating
  FOR v_item IN
    SELECT value AS obj FROM jsonb_array_elements(p_items)
  LOOP
    IF COALESCE(v_item.obj->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Invalid product_id format: %', COALESCE(v_item.obj->>'product_id', 'NULL');
    END IF;
    IF COALESCE((v_item.obj->>'quantity')::INT, 0) <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for product %', v_item.obj->>'product_id';
    END IF;
  END LOOP;

  -- 5. Pass 1: Aggregate duplicate product_ids, lock rows in deterministic UUID order
  --    to prevent deadlocks, validate publish/lock/stock, and calculate subtotal server-side
  FOR v_item IN
    SELECT
      (obj->>'product_id')::UUID AS product_id,
      SUM((obj->>'quantity')::INT)::INT AS quantity
    FROM jsonb_array_elements(p_items) AS t(obj)
    GROUP BY (obj->>'product_id')::UUID
    ORDER BY (obj->>'product_id')::UUID
  LOOP
    v_item_count := v_item_count + 1;

    SELECT * INTO v_product
      FROM public.products
     WHERE id = v_item.product_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item.product_id;
    END IF;
    IF NOT v_product.is_active OR NOT v_product.is_published OR v_product.approval_status <> 'approved' THEN
      RAISE EXCEPTION 'Product "%" is not currently available for purchase', v_product.name;
    END IF;
    IF COALESCE(v_product.is_locked_for_customers, FALSE) THEN
      RAISE EXCEPTION 'Product "%" is exclusively reserved for B2B supply', v_product.name;
    END IF;
    IF v_product.available_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %',
        v_product.name, v_product.available_quantity, v_item.quantity;
    END IF;

    v_subtotal := v_subtotal + (COALESCE(v_product.selling_price, v_product.price) * v_item.quantity);
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one valid item';
  END IF;

  -- 6. Read delivery fee policy from platform_settings if available
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'platform_settings'
  ) THEN
    SELECT value INTO v_fee_cfg FROM public.platform_settings WHERE key = 'delivery_fee';
    IF v_fee_cfg IS NOT NULL THEN
      v_std_delivery_fee := COALESCE((v_fee_cfg->>'standard')::NUMERIC, 40.00);
      v_free_above := COALESCE((v_fee_cfg->>'free_above')::NUMERIC, 999.00);
    END IF;
  END IF;

  v_delivery_fee := CASE WHEN v_subtotal >= v_free_above THEN 0.00 ELSE v_std_delivery_fee END;
  v_total := v_subtotal + v_delivery_fee;

  -- Generate order reference using built-in gen_random_uuid() (no extension required)
  v_order_number := 'ORD-CUST-' || to_char(NOW(), 'YYMMDD') || '-'
                    || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 6));

  -- 7. Insert order header with safe unverified payment_status = 'Pending'
  --    Online payments MUST stay Pending until verified by a real payment gateway or authorized Admin.
  INSERT INTO public.customer_orders (
    customer_id, customer_name, customer_phone, shipping_address,
    subtotal, delivery_fee, total_amount, status, order_number,
    payment_method, payment_status, delivery_slot, estimated_delivery, idempotency_key
  ) VALUES (
    v_user_id, v_clean_name, v_clean_phone, v_clean_address,
    v_subtotal, v_delivery_fee, v_total, 'Order Placed', v_order_number,
    v_payment_method,
    'Pending',
    v_clean_slot,
    NOW() + INTERVAL '24 hours',
    v_clean_idem
  )
  RETURNING id INTO v_order_id;

  -- 8. Pass 2: Deduct product stock and insert order line items atomically
  FOR v_item IN
    SELECT
      (obj->>'product_id')::UUID AS product_id,
      SUM((obj->>'quantity')::INT)::INT AS quantity
    FROM jsonb_array_elements(p_items) AS t(obj)
    GROUP BY (obj->>'product_id')::UUID
    ORDER BY (obj->>'product_id')::UUID
  LOOP
    SELECT * INTO v_product FROM public.products WHERE id = v_item.product_id;

    UPDATE public.products
       SET available_quantity = available_quantity - v_item.quantity,
           updated_at = NOW()
     WHERE id = v_product.id;

    INSERT INTO public.customer_order_items (
      order_id, product_id, product_name, unit_price, quantity, total_price, farmer_id, farmer_name
    ) VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      COALESCE(v_product.selling_price, v_product.price),
      v_item.quantity,
      COALESCE(v_product.selling_price, v_product.price) * v_item.quantity,
      v_product.farmer_id,
      v_product.farmer_name
    );
  END LOOP;

  -- 9. Record payment intent as 'Pending' (never 'Success' without verified confirmation)
  INSERT INTO public.payments (entity_type, entity_id, amount, payment_method, status, transaction_ref)
  VALUES (
    'Customer Checkout',
    v_order_id::TEXT,
    v_total,
    UPPER(v_payment_method),
    'Pending',
    'TXN-' || v_order_number
  );

  -- 10. Notify Admin in real time
  INSERT INTO public.notifications (recipient_role, type, title, message, link)
  VALUES (
    'super_admin',
    'order',
    'New Customer Order: ' || v_order_number,
    v_clean_name || ' placed an order worth INR ' || v_total || ' (' || UPPER(v_payment_method) || ' - Pending).',
    '/orders'
  );

  -- 11. Audit log
  INSERT INTO public.audit_logs (user_id, actor_name, actor_role, action, entity_type, entity_id, new_values)
  VALUES (
    v_user_id,
    v_clean_name,
    'customer',
    'CUSTOMER_ORDER_PLACED',
    'customer_orders',
    v_order_id::TEXT,
    jsonb_build_object(
      'order_number', v_order_number,
      'total_amount', v_total,
      'payment_method', v_payment_method,
      'payment_status', 'Pending',
      'delivery_slot', v_clean_slot,
      'items', p_items
    )
  );

  RETURN jsonb_build_object(
    'id',             v_order_id,
    'customer_id',    v_user_id,
    'order_number',   v_order_number,
    'subtotal',       v_subtotal,
    'delivery_fee',   v_delivery_fee,
    'total_amount',   v_total,
    'status',         'Order Placed',
    'payment_method', v_payment_method,
    'payment_status', 'Pending',
    'delivery_slot',  v_clean_slot,
    'deduplicated',   FALSE
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_customer_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_customer_order(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, UUID) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. PATCH ANY EXISTING public FUNCTIONS STILL CALLING uuid_generate_v4()
--    (e.g. admin_cancel_and_refund_order from 002 if already applied)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
  fn_def TEXT;
BEGIN
  FOR fn IN
    SELECT p.oid, n.nspname, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.prosrc ILIKE '%uuid_generate_v4%'
  LOOP
    fn_def := pg_get_functiondef(fn.oid);
    fn_def := regexp_replace(fn_def, 'extensions\.uuid_generate_v4\s*\(\s*\)', 'gen_random_uuid()', 'gi');
    fn_def := regexp_replace(fn_def, 'uuid_generate_v4\s*\(\s*\)', 'gen_random_uuid()', 'gi');
    EXECUTE fn_def;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 5. ENSURE CHECKOUT & ADMIN ORDER TABLES ARE IN supabase_realtime PUBLICATION
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY['customer_orders', 'customer_order_items', 'payments', 'products', 'notifications'];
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
-- END OF 003_fix_uuid_and_payment_security.sql
-- =============================================================================
