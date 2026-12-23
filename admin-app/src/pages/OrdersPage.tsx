import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingCart, Search, Truck, Building2, Eye, RotateCcw, Sprout, CreditCard } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction, normalizeAdminRole } from '../lib/rbac';
import {
  AdminModal,
  DataCard,
  EmptyState,
  FeedbackBanner,
  KpiCard,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type {
  AdminUserProfile,
  CustomerOrder,
  DeliveryRecord,
  PaymentRecord,
  PurchaseOrder,
  WarehouseRecord,
} from '../types/admin';

const B2C_STATUSES: CustomerOrder['status'][] = [
  'Order Placed',
  'Confirmed',
  'Packed',
  'Dispatched',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const B2B_STATUSES = [
  'Requested',
  'Quoted',
  'Confirmed',
  'Processing',
  'Packed',
  'Dispatched',
  'Delivered',
  'Completed',
  'Cancelled',
];

export const OrdersPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const normalizedRole = normalizeAdminRole(user?.role);
  const canUpdateOrders = canPerformAdminAction(user?.role, 'update_orders');
  const canCancelRefund = normalizedRole === 'super_admin' || normalizedRole === 'operations_admin';

  const permittedB2CStatuses = useMemo<CustomerOrder['status'][]>(() => {
    if (normalizedRole === 'warehouse_staff') return ['Confirmed', 'Packed'];
    if (normalizedRole === 'delivery_partner') return ['Dispatched', 'Out for Delivery', 'Delivered'];
    if (canCancelRefund) {
      return ['Order Placed', 'Confirmed', 'Packed', 'Dispatched', 'Out for Delivery', 'Delivered'];
    }
    return [];
  }, [normalizedRole, canCancelRefund]);

  const [tab, setTab] = useState<'b2c' | 'farmer_orders' | 'b2b' | 'deliveries'>('b2c');
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<AdminUserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);
  const [nextStatus, setNextStatus] = useState<CustomerOrder['status']>('Confirmed');
  const [warehouseId, setWarehouseId] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [trackingNotes, setTrackingNotes] = useState('');
  const [cancelModalOrder, setCancelModalOrder] = useState<CustomerOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [issueRefund, setIssueRefund] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminApi.fetchOrdersBundle();
      setCustomerOrders(data.customerOrders);
      setPurchaseOrders(data.purchaseOrders);
      setDeliveries(data.deliveries);
      setWarehouses(data.warehouses);
      setDeliveryPartners(data.deliveryPartners);
      setPayments(data.payments || []);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load orders' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(['customer_orders', 'customer_order_items', 'payments', 'deliveries', 'b2b_orders'], load);

  const filteredB2C = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customerOrders.filter(o => {
      const matchQ =
        !q ||
        (o.orderNumber || o.id).toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || o.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [customerOrders, search, statusFilter]);

  const farmerLinkedOrders = useMemo(() => {
    return customerOrders.filter(
      o => Boolean(o.assignedFarmerId) || o.items.some(it => Boolean(it.farmerId || it.farmerName)),
    );
  }, [customerOrders]);

  const selectedOrderPayments = useMemo(() => {
    if (!selectedOrder) return [];
    return payments.filter(p => p.entityId === selectedOrder.id);
  }, [payments, selectedOrder]);

  const openManageOrder = (ord: CustomerOrder) => {
    setSelectedOrder(ord);
    setNextStatus(
      permittedB2CStatuses.includes(ord.status) ? ord.status : permittedB2CStatuses[0] || ord.status,
    );
    setWarehouseId(ord.warehouseId || warehouses[0]?.id || '');
    setPartnerId(ord.deliveryPartnerId || '');
    setTrackingNotes(ord.trackingNotes || '');
  };

  const handleCancelAndRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalOrder || !canCancelRefund || !cancelReason.trim()) return;
    try {
      await adminApi.cancelAndRefundOrder(
        cancelModalOrder.id,
        { reason: cancelReason.trim(), issueRefund },
        accessToken,
      );
      setBanner({
        type: 'success',
        message: `Order ${cancelModalOrder.orderNumber || cancelModalOrder.id.slice(0, 8)} cancelled${
          issueRefund ? ' and refund ledger entry recorded' : ''
        }. Inventory stock restored.`,
      });
      setCancelModalOrder(null);
      setSelectedOrder(null);
      setCancelReason('');
      await load();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to cancel and refund order',
      });
    }
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !canUpdateOrders) return;
    try {
      await adminApi.updateCustomerOrderStatus(
        selectedOrder.id,
        {
          status: nextStatus,
          warehouseId: warehouseId || undefined,
          deliveryPartnerId: partnerId || undefined,
          trackingNotes: trackingNotes || undefined,
        },
        accessToken,
      );
      setBanner({
        type: 'success',
        message: `Order ${selectedOrder.orderNumber || selectedOrder.id.slice(0, 8)} updated to "${nextStatus}". Customer notified.`,
      });
      setSelectedOrder(null);
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update order' });
    }
  };

  const handleUpdateB2BStatus = async (po: PurchaseOrder, status: string) => {
    if (!canUpdateOrders) return;
    try {
      await adminApi.updatePurchaseOrderStatus(po.id, status);
      setPurchaseOrders(prev => prev.map(p => (p.id === po.id ? { ...p, status } : p)));
      setBanner({ type: 'success', message: `B2B Purchase Order ${po.id.slice(0, 8)} marked "${status}".` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update B2B order' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Management & Fulfilment"
        subtitle="Monitor customer orders, assign agro-hubs & delivery partners, and track B2B purchase orders."
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard
          label="Customer Orders (B2C)"
          value={customerOrders.length}
          hint={`${customerOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled').length} active`}
          icon={<ShoppingCart className="w-5 h-5" />}
        />
        <KpiCard
          label="B2B Purchase Orders"
          value={purchaseOrders.length}
          hint={`₹${purchaseOrders.reduce((s, o) => s + o.totalAmount, 0).toLocaleString('en-IN')}`}
          icon={<Building2 className="w-5 h-5" />}
          accent="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
        />
        <KpiCard
          label="Active Deliveries"
          value={deliveries.filter(d => d.deliveryStatus !== 'Delivered').length}
          hint={`${deliveries.length} fleet runs`}
          icon={<Truck className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Delivered B2C Orders"
          value={customerOrders.filter(o => o.status === 'Delivered').length}
          icon={<ShoppingCart className="w-5 h-5" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['b2c', `Customer Orders (${customerOrders.length})`],
            ['farmer_orders', `Farmer-Related Orders (${farmerLinkedOrders.length})`],
            ['b2b', `B2B Orders (${purchaseOrders.length})`],
            ['deliveries', `Fleet Deliveries (${deliveries.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === k
                ? 'bg-[#176B45] text-white'
                : 'bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'b2c' && (
        <DataCard
          title="Customer Orders Queue"
          subtitle="Synchronized in real time with customer_orders & customer_order_items"
          headerRight={
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Order #, customer, phone..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Statuses</option>
                {B2C_STATUSES.map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading customer orders...</div>
          ) : filteredB2C.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="w-6 h-6" />}
              title="No matching customer orders"
              description="Customer orders placed in the Customer App will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items & Farmers</th>
                    <th className="px-4 py-3">Amount & Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredB2C.map(ord => (
                    <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#176B45] dark:text-emerald-400">
                          {ord.orderNumber || ord.id.slice(0, 8)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(ord.orderDate).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{ord.customerName}</div>
                        <div className="text-[11px] text-slate-500">{ord.customerPhone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{ord.items.map(i => `${i.productName} ×${i.quantity}`).join(', ') || '—'}</div>
                        <div className="text-[11px] text-slate-400">
                          {ord.shippingAddress}
                        </div>
                        {ord.deliverySlot && (
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                            Slot: {ord.deliverySlot}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold">₹{ord.totalAmount.toLocaleString('en-IN')}</div>
                        <div className="text-[11px] text-slate-500 uppercase">
                          {ord.paymentMethod || 'UPI'} • {ord.paymentStatus || 'Pending'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            ord.status === 'Delivered'
                              ? 'emerald'
                              : ord.status === 'Cancelled'
                              ? 'rose'
                              : 'sky'
                          }
                        >
                          {ord.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openManageOrder(ord)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B45] text-white font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{canUpdateOrders ? 'Fulfil' : 'View'}</span>
                          </button>
                          {canCancelRefund && ord.status !== 'Cancelled' && ord.status !== 'Delivered' && (
                            <button
                              onClick={() => {
                                setCancelReason('');
                                setIssueRefund(ord.paymentStatus === 'Paid');
                                setCancelModalOrder(ord);
                              }}
                              title="Cancel & Refund Order"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 font-bold"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'farmer_orders' && (
        <DataCard
          title="Farmer-Related Customer Orders"
          subtitle="Orders containing produce sourced directly from verified partner farmers"
        >
          {farmerLinkedOrders.length === 0 ? (
            <EmptyState
              icon={<Sprout className="w-6 h-6" />}
              title="No farmer-sourced orders found"
              description="Customer orders linked to farmer-supplied SKUs will appear here for dispatch and payout reconciliation."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Source Farmer(s)</th>
                    <th className="px-4 py-3">Produce Items</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {farmerLinkedOrders.map(ord => {
                    const farmerNames = Array.from(
                      new Set(ord.items.map(i => i.farmerName).filter(Boolean)),
                    );
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-[#176B45] dark:text-emerald-400">
                            {ord.orderNumber || ord.id.slice(0, 8)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {ord.customerName} • {new Date(ord.orderDate).toLocaleDateString('en-IN')}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">
                          {farmerNames.length > 0 ? farmerNames.join(', ') : ord.assignedFarmerId || 'Partner Farm'}
                        </td>
                        <td className="px-4 py-3">
                          {ord.items.map(i => `${i.productName} ×${i.quantity}`).join(', ')}
                        </td>
                        <td className="px-4 py-3 font-extrabold">
                          ₹{ord.totalAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={
                              ord.status === 'Delivered'
                                ? 'emerald'
                                : ord.status === 'Cancelled'
                                ? 'rose'
                                : 'sky'
                            }
                          >
                            {ord.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => openManageOrder(ord)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B45] text-white font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Manage</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'b2b' && (
        <DataCard title="B2B Wholesale Purchase Orders" subtitle="Supermarket & institutional purchase orders">
          {purchaseOrders.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-6 h-6" />}
              title="No B2B purchase orders"
              description="Wholesale buyer purchase orders will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">PO ID</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Delivery Date</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {purchaseOrders.map(po => (
                    <tr key={po.id}>
                      <td className="px-4 py-3 font-mono font-bold">{po.id.slice(0, 8)}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{po.buyerName || po.buyerId}</div>
                        <div className="text-[11px] text-slate-500">{po.deliveryAddress}</div>
                      </td>
                      <td className="px-4 py-3">{po.deliveryDate}</td>
                      <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                        ₹{po.totalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        {canUpdateOrders ? (
                          <select
                            value={po.status}
                            onChange={e => void handleUpdateB2BStatus(po, e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                          >
                            {B2B_STATUSES.map(st => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusBadge tone="indigo">{po.status}</StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'deliveries' && (
        <DataCard title="Fleet & Delivery Dispatch Runs" subtitle="Active delivery partner vehicles and POD status">
          {deliveries.length === 0 ? (
            <EmptyState
              icon={<Truck className="w-6 h-6" />}
              title="No active fleet deliveries"
              description="Assigned deliveries from purchase_orders will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {deliveries.map(d => (
                <div key={d.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">
                      {d.driverName} • {d.vehicleNumber}
                    </div>
                    <div className="text-slate-500">
                      Order: {d.orderId.slice(0, 8)} • Location: {d.currentLocation || 'En route'}
                    </div>
                  </div>
                  <StatusBadge tone={d.deliveryStatus === 'Delivered' ? 'emerald' : 'sky'}>
                    {d.deliveryStatus}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {/* Manage B2C Order Modal */}
      <AdminModal
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Order Fulfilment: ${selectedOrder?.orderNumber || selectedOrder?.id.slice(0, 8) || ''}`}
        subtitle={selectedOrder ? `${selectedOrder.customerName} • ${selectedOrder.customerPhone}` : ''}
        maxWidth="2xl"
      >
        {selectedOrder && (
          <form onSubmit={handleUpdateOrder} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50 space-y-1.5">
              <div className="font-bold">Items Ordered ({selectedOrder.items.length})</div>
              {selectedOrder.items.map(it => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.productName} × {it.quantity} ({it.farmerName || 'Pure Krishi'})
                  </span>
                  <strong>₹{it.totalPrice.toLocaleString('en-IN')}</strong>
                </div>
              ))}
              <div className="pt-1.5 border-t border-slate-200 dark:border-emerald-900/50 flex justify-between font-extrabold">
                <span>Total (incl. ₹{selectedOrder.deliveryFee} delivery)</span>
                <span>₹{selectedOrder.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold">
                  <CreditCard className="w-3.5 h-3.5 text-[#176B45]" />
                  <span>Payment Telemetry ({selectedOrder.paymentMethod || 'UPI'} • {selectedOrder.paymentStatus || 'Pending'})</span>
                </div>
                <span className="text-[11px] text-slate-400">Current Status: {selectedOrder.status}</span>
              </div>
              {selectedOrderPayments.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No separate ledger entries linked in payments table for this order ID.
                </p>
              ) : (
                <div className="space-y-1">
                  {selectedOrderPayments.map(p => (
                    <div key={p.id} className="flex items-center justify-between text-[11px]">
                      <span>
                        {p.entityType} • {p.paymentMethod} ({p.transactionRef})
                      </span>
                      <span className="font-bold">
                        ₹{p.amount.toLocaleString('en-IN')} • {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">
                  Permitted Fulfilment Status ({normalizedRole || 'staff'})
                </label>
                <select
                  disabled={!canUpdateOrders || selectedOrder.status === 'Cancelled'}
                  value={nextStatus}
                  onChange={e => setNextStatus(e.target.value as CustomerOrder['status'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                >
                  {permittedB2CStatuses.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Dispatch Warehouse</label>
                <select
                  disabled={!canUpdateOrders}
                  value={warehouseId}
                  onChange={e => setWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                >
                  <option value="">Select Agro-Hub</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Assign Delivery Partner</label>
                <select
                  disabled={!canUpdateOrders}
                  value={partnerId}
                  onChange={e => setPartnerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                >
                  <option value="">Unassigned</option>
                  {deliveryPartners.map(dp => (
                    <option key={dp.id} value={dp.id}>
                      {dp.name} ({dp.phone || dp.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Tracking Notes</label>
                <input
                  disabled={!canUpdateOrders}
                  value={trackingNotes}
                  onChange={e => setTrackingNotes(e.target.value)}
                  placeholder="e.g. Dispatched in Reefer Van #4"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {canCancelRefund &&
                  selectedOrder.status !== 'Cancelled' &&
                  selectedOrder.status !== 'Delivered' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelReason('');
                        setIssueRefund(selectedOrder.paymentStatus === 'Paid');
                        setCancelModalOrder(selectedOrder);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Cancel & Refund Order</span>
                    </button>
                  )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  Close
                </button>
                {canUpdateOrders && selectedOrder.status !== 'Cancelled' && (
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
                    Save & Notify Customer
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Cancel & Refund Workflow Modal */}
      <AdminModal
        isOpen={Boolean(cancelModalOrder)}
        onClose={() => setCancelModalOrder(null)}
        title={`Cancel & Refund: ${cancelModalOrder?.orderNumber || cancelModalOrder?.id.slice(0, 8) || ''}`}
        subtitle="Authorized atomic cancellation restores product inventory and logs an audit entry."
      >
        {cancelModalOrder && (
          <form onSubmit={handleCancelAndRefund} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200">
              Total Order Value: <strong>₹{cancelModalOrder.totalAmount.toLocaleString('en-IN')}</strong> • Current
              Payment Status: <strong>{cancelModalOrder.paymentStatus || 'Pending'}</strong>
            </div>
            <div>
              <label className="block font-bold mb-1">Cancellation Reason *</label>
              <textarea
                required
                rows={3}
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder="Document verified reason for cancellation / refund..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={issueRefund}
                onChange={e => setIssueRefund(e.target.checked)}
              />
              <span>Record customer refund entry in payments ledger (only if verified collected)</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Keep Order
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold">
                Confirm Cancellation
              </button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
};
