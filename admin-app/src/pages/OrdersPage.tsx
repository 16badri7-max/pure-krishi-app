import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingCart, Search, Truck, Building2, Eye } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction } from '../lib/rbac';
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
  const canUpdateOrders = canPerformAdminAction(user?.role, 'update_orders');

  const [tab, setTab] = useState<'b2c' | 'b2b' | 'deliveries'>('b2c');
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<AdminUserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);
  const [nextStatus, setNextStatus] = useState<CustomerOrder['status']>('Confirmed');
  const [warehouseId, setWarehouseId] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [trackingNotes, setTrackingNotes] = useState('');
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
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load orders' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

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

  const openManageOrder = (ord: CustomerOrder) => {
    setSelectedOrder(ord);
    setNextStatus(ord.status);
    setWarehouseId(ord.warehouseId || warehouses[0]?.id || '');
    setPartnerId(ord.deliveryPartnerId || '');
    setTrackingNotes(ord.trackingNotes || '');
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
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold">₹{ord.totalAmount.toLocaleString('en-IN')}</div>
                        <div className="text-[11px] text-slate-500 uppercase">
                          {ord.paymentMethod || 'UPI'} • {ord.paymentStatus || 'Paid'}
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
                        <button
                          onClick={() => openManageOrder(ord)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B45] text-white font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{canUpdateOrders ? 'Fulfil' : 'View'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Fulfilment Status</label>
                <select
                  disabled={!canUpdateOrders}
                  value={nextStatus}
                  onChange={e => setNextStatus(e.target.value as CustomerOrder['status'])}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                >
                  {B2C_STATUSES.map(st => (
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

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Close
              </button>
              {canUpdateOrders && (
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
                  Save & Notify Customer
                </button>
              )}
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
};
