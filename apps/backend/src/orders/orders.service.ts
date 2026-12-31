import { BadRequestException, Injectable } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class OrdersService {
  private orders: any[] = [];

  constructor(private readonly supabaseService: SupabaseService) {}

  async findAll(user: { userId: string; role: string; sbToken?: string }) {
    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (client) {
      let query = client
        .from('customer_orders')
        .select('*, customer_order_items(*)')
        .order('order_date', { ascending: false });
      if (!['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'].includes(user.role)) {
        query = query.eq('customer_id', user.userId);
      }
      const { data, error } = await query;
      if (!error && data) return data;
    }

    if (['super_admin', 'operations_admin', 'warehouse_staff', 'delivery_partner'].includes(user.role)) {
      return this.orders;
    }
    return this.orders.filter(o => o.customerId === user.userId);
  }

  async create(order: any, user: { userId: string; email: string; sbToken?: string }) {
    if (!order?.items || !Array.isArray(order.items) || order.items.length === 0) {
      throw new BadRequestException('Order items are required');
    }

    const allowedMethods = ['upi', 'cod', 'card', 'netbanking'];
    const paymentMethod = String(order.paymentMethod || 'upi').trim().toLowerCase();
    if (!allowedMethods.includes(paymentMethod)) {
      throw new BadRequestException(
        `Unsupported payment method "${paymentMethod}". Allowed: ${allowedMethods.join(', ')}`,
      );
    }

    const customerPhone = String(order.customerPhone || '').trim();
    const shippingAddress = String(order.shippingAddress || '').trim();
    if (!customerPhone) {
      throw new BadRequestException('Contact phone number is required');
    }
    if (!shippingAddress) {
      throw new BadRequestException('Delivery address is required');
    }

    const deliverySlot =
      String(order.deliverySlot || '').trim() || 'Tomorrow Morning (07:00 AM - 10:00 AM)';

    const normalizedItems = order.items.map((it: any) => {
      const qty = Number(it?.quantity);
      if (!it?.productId || !Number.isInteger(qty) || qty <= 0) {
        throw new BadRequestException('Each order item must include a valid productId and positive integer quantity');
      }
      return { product_id: it.productId, quantity: qty };
    });

    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (client) {
      const { data, error } = await client.rpc('place_customer_order', {
        p_customer_name: order.customerName || user.email,
        p_customer_phone: customerPhone,
        p_shipping_address: shippingAddress,
        p_payment_method: paymentMethod,
        p_delivery_slot: deliverySlot,
        p_items: normalizedItems,
        p_idempotency_key: order.idempotencyKey || null,
        p_customer_id: user.userId,
      });
      if (error) throw new BadRequestException(error.message);
      return data;
    }

    const newOrder = {
      ...order,
      id: `ORD-${Date.now()}`,
      customerId: user.userId,
      customerPhone,
      shippingAddress,
      paymentMethod,
      paymentStatus: 'Pending',
      deliverySlot,
      status: 'Order Placed',
      createdAt: new Date().toISOString(),
    };
    this.orders.unshift(newOrder);
    return newOrder;
  }

  async createBulkOrder(order: any, user: { userId: string; email: string; sbToken?: string }) {
    if (!order?.items || !Array.isArray(order.items) || order.items.length === 0) {
      throw new BadRequestException('Bulk order items are required');
    }
    if (!order?.businessName || !order?.deliveryAddress || !order?.requiredDeliveryDate) {
      throw new BadRequestException('Business name, delivery address, and required delivery date are required');
    }

    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (client) {
      const slotNote = `${order.deliveryType === 'recurring' ? `Recurring (${order.recurringFrequency || 'weekly'})` : 'One-Time'} • ${order.requiredDeliveryDate}${order.orderNotes ? ` • ${order.orderNotes}` : ''}`;
      const { data, error } = await client.rpc('place_customer_order', {
        p_customer_name: `${order.businessName} (${order.contactPerson || user.email})`,
        p_customer_phone: order.phone || '',
        p_shipping_address: order.deliveryAddress,
        p_payment_method: 'invoice',
        p_delivery_slot: slotNote,
        p_items: order.items.map((it: any) => ({ product_id: it.productId, quantity: it.quantity })),
        p_idempotency_key: order.idempotencyKey || null,
        p_customer_id: user.userId,
      });
      if (error) throw new BadRequestException(error.message);
      return data;
    }

    const newBulkOrder = {
      ...order,
      id: `BULK-${Date.now()}`,
      customerId: user.userId,
      status: 'Order Placed',
      createdAt: new Date().toISOString(),
    };
    this.orders.unshift(newBulkOrder);
    return newBulkOrder;
  }

  async createBulkQuote(quote: any, user: { userId: string; email: string; sbToken?: string }) {
    if (!quote?.businessName || !quote?.items || !Array.isArray(quote.items) || quote.items.length === 0) {
      throw new BadRequestException('Business name and quote items are required');
    }
    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (client) {
      await client.from('notifications').insert({
        recipient_role: 'super_admin',
        title: `New Bulk Quote Request (${quote.businessName})`,
        message: `${quote.contactPerson || user.email} requested a quote for ${quote.items.length} item(s).`,
        type: 'quotation',
      });
    }
    return {
      id: `QT-B2B-${Date.now()}`,
      customerId: user.userId,
      ...quote,
      status: 'Submitted',
      createdAt: new Date().toISOString(),
    };
  }

  async updateStatus(id: string, status: string, adminUserId: string, sbToken?: string) {
    const client = this.supabaseService.getClientForUser(sbToken);
    if (client) {
      const { data, error } = await client
        .from('customer_orders')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw new BadRequestException(error.message);
      await client.from('audit_logs').insert({
        user_id: adminUserId,
        actor_role: 'super_admin',
        action: 'ADMIN_ORDER_STATUS_UPDATED',
        entity_type: 'customer_orders',
        entity_id: id,
        new_values: { status },
      });
      return data;
    }

    const order = this.orders.find(o => o.id === id);
    if (order) order.status = status;
    return order;
  }

  async listCustomerFeedback(user: { userId: string; role: string; sbToken?: string }) {
    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (!client) return [];
    let query = client.from('customer_feedback').select('*').order('created_at', { ascending: false });
    if (!['super_admin', 'operations_admin'].includes(user.role)) {
      query = query.eq('customer_id', user.userId);
    }
    const { data, error } = await query;
    if (error) throw new BadRequestException(error.message);
    return data || [];
  }

  async createCustomerFeedback(body: any, user: { userId: string; email: string; sbToken?: string }) {
    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');

    const { data, error } = await client
      .from('customer_feedback')
      .insert({
        customer_id: user.userId,
        customer_name: body.customerName || user.email,
        customer_email: body.customerEmail || user.email,
        customer_phone: body.customerPhone || null,
        order_id: body.orderId || null,
        product_id: body.productId || null,
        feedback_type: body.feedbackType || 'feedback',
        rating: body.rating != null ? Number(body.rating) : null,
        subject: body.subject || 'Customer Support Request',
        message: body.message,
        priority: body.priority || 'medium',
        status: 'open',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);

    await client.from('notifications').insert({
      recipient_role: 'super_admin',
      type: 'alert',
      title: `Customer ${body.feedbackType || 'Support'}: ${body.subject || 'New Ticket'}`,
      message: `${body.customerName || user.email}: ${body.message}`,
    });

    return data;
  }

  async requestOrderCancellation(
    orderId: string,
    body: { reason: string; customerName?: string; customerPhone?: string },
    user: { userId: string; email: string; sbToken?: string },
  ) {
    const client = this.supabaseService.getClientForUser(user.sbToken);
    if (!client) throw new BadRequestException('Supabase is not configured');

    const { data: order, error: ordErr } = await client
      .from('customer_orders')
      .select('id, order_number, customer_id, customer_name, status, total_amount')
      .eq('id', orderId)
      .maybeSingle();
    if (ordErr || !order) throw new BadRequestException('Order not found');
    if (order.customer_id !== user.userId) {
      throw new BadRequestException('Unauthorized: You can only request cancellation on your own orders');
    }

    const { data: ticket, error } = await client
      .from('customer_feedback')
      .insert({
        customer_id: user.userId,
        customer_name: body.customerName || order.customer_name || user.email,
        customer_email: user.email,
        customer_phone: body.customerPhone || null,
        order_id: orderId,
        feedback_type: 'refund_request',
        subject: `Cancellation / Refund Request for ${order.order_number || orderId.slice(0, 8)}`,
        message: body.reason || 'Customer requested order cancellation and refund review.',
        priority: 'high',
        status: 'open',
      })
      .select()
      .single();
    if (error) throw new BadRequestException(error.message);

    await client.from('notifications').insert({
      recipient_role: 'super_admin',
      type: 'order',
      title: `Cancellation Requested: ${order.order_number || orderId.slice(0, 8)}`,
      message: `${order.customer_name} requested cancellation/refund (INR ${order.total_amount}): ${body.reason}`,
    });

    return ticket;
  }
}
