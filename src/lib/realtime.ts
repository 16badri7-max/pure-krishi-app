import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface CustomerRealtimeHandlers {
  customerId?: string;
  onCatalogueChanged: () => void;
  onOrdersChanged: () => void;
  onFeedbackOrNotificationsChanged: () => void;
}

export interface FarmerRealtimeHandlers {
  farmerId?: string;
  profileId?: string;
  onFarmerWorkspaceChanged: () => void;
}

/**
 * Subscribe Customer App to live Supabase Postgres Changes across:
 * - products & inventory (catalogue, prices, stock updates from Admin)
 * - customer_orders & payments (order status, cancellations & refunds)
 * - notifications & customer_feedback (Admin replies & announcements)
 */
export function subscribeCustomerRealtime(handlers: CustomerRealtimeHandlers): () => void {
  if (!supabase) return () => undefined;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = (fn: () => void) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(fn, 250);
  };

  const channel: RealtimeChannel = supabase
    .channel(`pk-customer-sync-${handlers.customerId || 'public'}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
      trigger(handlers.onCatalogueChanged);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
      trigger(handlers.onCatalogueChanged);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_orders' }, () => {
      trigger(handlers.onOrdersChanged);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => {
      trigger(handlers.onOrdersChanged);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_feedback' }, () => {
      trigger(handlers.onFeedbackOrNotificationsChanged);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
      trigger(handlers.onFeedbackOrNotificationsChanged);
    })
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase?.removeChannel(channel);
  };
}

/**
 * Subscribe Farmer App to live Supabase Postgres Changes across:
 * - farmers, farms, crops, harvest_batches
 * - buyer_requirements, buyer_requirement_items, farmer_allocations
 * - farmer_product_submissions, stock_submissions, expert_reviews, notifications
 */
export function subscribeFarmerRealtime(handlers: FarmerRealtimeHandlers): () => void {
  if (!supabase) return () => undefined;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const refresh = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => handlers.onFarmerWorkspaceChanged(), 250);
  };

  const tables = [
    'farmers',
    'farms',
    'crops',
    'harvest_batches',
    'buyer_requirements',
    'buyer_requirement_items',
    'farmer_allocations',
    'farmer_product_submissions',
    'stock_submissions',
    'expert_reviews',
    'notifications',
  ];

  let channel: RealtimeChannel = supabase.channel(
    `pk-farmer-sync-${handlers.profileId || handlers.farmerId || 'portal'}`,
  );
  for (const table of tables) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
  }
  channel.subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase?.removeChannel(channel);
  };
}
