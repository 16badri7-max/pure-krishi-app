import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Users,
  Search,
  Eye,
  Ban,
  CheckCircle2,
  MessageSquare,
  ShoppingBag,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  PackageCheck,
  RotateCcw,
  ArrowUpRight,
  Edit2,
  Plus,
  Lock,
  Unlock,
  Archive,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction, normalizeAdminRole } from '../lib/rbac';
import { STARTER_CATALOGUE_PRODUCTS } from '../data/starterCatalogue';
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
  CustomerFeedback,
  CustomerOrder,
  CustomerRecord,
  PaymentRecord,
  ProductRecord,
  WarehouseRecord,
} from '../types/admin';

type CustomerHubTab = 'directory' | 'orders' | 'payments' | 'catalogue' | 'feedback';
const VALID_CUSTOMER_TABS: readonly CustomerHubTab[] = [
  'directory',
  'orders',
  'payments',
  'catalogue',
  'feedback',
];

export const CustomersPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = canPerformAdminAction(user?.role, 'manage_customers');
  const canUpdateOrders = canPerformAdminAction(user?.role, 'update_orders');
  const canApproveProducts = canPerformAdminAction(user?.role, 'approve_products');
  const normalizedRole = normalizeAdminRole(user?.role);
  const canCancelRefund = normalizedRole === 'super_admin' || normalizedRole === 'operations_admin';

  const rawTab = searchParams.get('tab') as CustomerHubTab | null;
  const tab: CustomerHubTab = rawTab && VALID_CUSTOMER_TABS.includes(rawTab) ? rawTab : 'directory';
  const setTab = (next: CustomerHubTab) => setSearchParams({ tab: next }, { replace: true });

  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [feedbackList, setFeedbackList] = useState<CustomerFeedback[]>([]);
  const [customerPayments, setCustomerPayments] = useState<PaymentRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [deliveryPartners, setDeliveryPartners] = useState<AdminUserProfile[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);
  const [nextOrderStatus, setNextOrderStatus] = useState<CustomerOrder['status']>('Confirmed');
  const [warehouseId, setWarehouseId] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [trackingNotes, setTrackingNotes] = useState('');
  const [cancelModalOrder, setCancelModalOrder] = useState<CustomerOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [issueRefund, setIssueRefund] = useState(true);

  const [selectedFeedback, setSelectedFeedback] = useState<CustomerFeedback | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<CustomerFeedback['status']>('resolved');

  // Direct Customer Profile Edit Modal
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    location: '',
    organization: '',
    status: 'active' as 'active' | 'pending' | 'suspended',
  });

  // Direct Customer Storefront Product Control Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [seedingCatalogue, setSeedingCatalogue] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    category: 'Fruits',
    price: 160,
    mrp: 195,
    unit: '1 kg',
    availableQuantity: 100,
    farmerName: 'Pure Krishi Partner Farm',
    farmerLocation: 'India',
    imageUrl: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=600&q=80',
    description: '',
    isPublished: true,
  });

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [{ customers: custs, orders: ords }, fb, ordersBundle, prodBundle] = await Promise.all([
        adminApi.fetchCustomersAndOrders(),
        adminApi.fetchCustomerFeedback().catch(() => [] as CustomerFeedback[]),
        adminApi.fetchOrdersBundle().catch(() => null),
        adminApi.fetchProductsAndSubmissions().catch(() => null),
      ]);
      setCustomers(custs);
      setOrders(ords);
      setFeedbackList(fb);
      if (ordersBundle) {
        setWarehouses(ordersBundle.warehouses);
        setDeliveryPartners(ordersBundle.deliveryPartners);
        setCustomerPayments(
          ordersBundle.payments.filter(
            p => p.entityType === 'Customer Checkout' || p.entityType === 'Customer Refund',
          ),
        );
      }
      if (prodBundle) {
        setProducts(prodBundle.products);
      }
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load customers' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useAdminRealtime(['profiles', 'customer_orders', 'payments', 'customer_feedback'], loadAll);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(c => {
      const matchQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [customers, search, statusFilter]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      const matchQ =
        !q ||
        (o.orderNumber || o.id).toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q);
      const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      return matchQ && matchStatus;
    });
  }, [orders, search, orderStatusFilter]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      p =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.farmerName || '').toLowerCase().includes(q),
    );
  }, [products, search]);

  const liveProductsCount = products.filter(
    p => p.isPublished && p.isActive && p.approvalStatus === 'approved',
  ).length;
  const totalPaidVolume = customerPayments
    .filter(p => p.entityType === 'Customer Checkout' && p.status === 'Success')
    .reduce((s, p) => s + p.amount, 0);
  const totalRefundVolume = customerPayments
    .filter(p => p.entityType === 'Customer Refund')
    .reduce((s, p) => s + p.amount, 0);

  const customerOrders = useMemo(
    () => (selectedCustomer ? orders.filter(o => o.customerId === selectedCustomer.id) : []),
    [orders, selectedCustomer],
  );

  const purchasedProductsSummary = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; spent: number }>();
    customerOrders.forEach(o => {
      o.items.forEach(it => {
        const cur = map.get(it.productName) || { name: it.productName, qty: 0, spent: 0 };
        cur.qty += it.quantity;
        cur.spent += it.totalPrice;
        map.set(it.productName, cur);
      });
    });
    return Array.from(map.values());
  }, [customerOrders]);

  const handleToggleStatus = async (cust: CustomerRecord) => {
    if (!canManage) return;
    const nextStatus = cust.status === 'active' ? 'suspended' : 'active';
    try {
      await adminApi.updateCustomerAccountStatus(cust.id, nextStatus, accessToken);
      setCustomers(prev => prev.map(c => (c.id === cust.id ? { ...c, status: nextStatus } : c)));
      setBanner({ type: 'success', message: `Customer ${cust.name} status updated to ${nextStatus}.` });
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update status' });
    }
  };

  const handleSaveFeedbackReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback) return;
    try {
      await adminApi.updateCustomerFeedback(selectedFeedback.id, {
        status: feedbackStatus,
        adminResponse: responseNote,
      });
      setFeedbackList(prev =>
        prev.map(f =>
          f.id === selectedFeedback.id
            ? { ...f, status: feedbackStatus, adminResponse: responseNote }
            : f,
        ),
      );
      setBanner({ type: 'success', message: `Ticket "${selectedFeedback.subject}" updated to ${feedbackStatus}.` });
      setSelectedFeedback(null);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update feedback' });
    }
  };

  const handleToggleProductVisibility = async (prod: ProductRecord) => {
    if (!canApproveProducts) return;
    const isLive = prod.isPublished && prod.isActive && prod.approvalStatus === 'approved';
    try {
      await adminApi.updateProduct(prod.id, {
        isPublished: !isLive,
        isActive: !isLive,
        approvalStatus: !isLive ? 'approved' : 'draft',
      });
      setBanner({
        type: 'success',
        message: !isLive
          ? `"${prod.name}" published to the live Customer application.`
          : `"${prod.name}" hidden from Customer catalogue.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const openEditCustomer = (cust: CustomerRecord) => {
    setEditingCustomer(cust);
    setCustForm({
      name: cust.name,
      phone: cust.phone || '',
      location: cust.location || '',
      organization: cust.organization || '',
      status: cust.status,
    });
  };

  const handleSaveCustomerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !canManage) return;
    try {
      await adminApi.updateCustomerProfile(editingCustomer.id, custForm);
      setBanner({
        type: 'success',
        message: `Updated customer "${custForm.name}" in shared database.`,
      });
      setEditingCustomer(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update customer' });
    }
  };

  const openNewStorefrontProduct = () => {
    setEditingProduct(null);
    setProdForm({
      name: '',
      category: 'Fruits',
      price: 160,
      mrp: 195,
      unit: '1 kg',
      availableQuantity: 100,
      farmerName: 'Pure Krishi Partner Farm',
      farmerLocation: 'India',
      imageUrl: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=600&q=80',
      description: '',
      isPublished: true,
    });
    setProductModalOpen(true);
  };

  const openEditStorefrontProduct = (prod: ProductRecord) => {
    setEditingProduct(prod);
    setProdForm({
      name: prod.name,
      category: prod.category,
      price: prod.sellingPrice || prod.price,
      mrp: prod.mrp || prod.price,
      unit: prod.unit,
      availableQuantity: prod.availableQuantity,
      farmerName: prod.farmerName || '',
      farmerLocation: prod.farmerLocation || '',
      imageUrl: prod.imageUrl || '',
      description: prod.description || '',
      isPublished: prod.isPublished && prod.isActive && prod.approvalStatus === 'approved',
    });
    setProductModalOpen(true);
  };

  const handleSaveStorefrontProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApproveProducts) return;
    try {
      if (editingProduct) {
        await adminApi.updateProduct(editingProduct.id, {
          name: prodForm.name.trim(),
          category: prodForm.category,
          price: Number(prodForm.price),
          sellingPrice: Number(prodForm.price),
          mrp: Number(prodForm.mrp),
          unit: prodForm.unit,
          availableQuantity: Number(prodForm.availableQuantity),
          farmerName: prodForm.farmerName.trim() || 'Pure Krishi Partner Farm',
          farmerLocation: prodForm.farmerLocation.trim() || 'India',
          imageUrl: prodForm.imageUrl,
          description: prodForm.description,
          isPublished: prodForm.isPublished,
          isActive: prodForm.isPublished,
          approvalStatus: prodForm.isPublished ? 'approved' : 'draft',
        });
        setBanner({ type: 'success', message: `Updated "${prodForm.name}" on the live Customer Storefront.` });
      } else {
        await adminApi.createProduct({
          ...prodForm,
          name: prodForm.name.trim(),
          sellingPrice: Number(prodForm.price),
          isActive: prodForm.isPublished,
          approvalStatus: prodForm.isPublished ? 'approved' : 'draft',
        });
        setBanner({ type: 'success', message: `Added "${prodForm.name}" to the live Customer Storefront.` });
      }
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save storefront product' });
    }
  };

  const handleSeedStorefrontProducts = async () => {
    if (!canApproveProducts || seedingCatalogue) return;
    setSeedingCatalogue(true);
    try {
      const { inserted, skipped } = await adminApi.seedStarterCatalogue(STARTER_CATALOGUE_PRODUCTS);
      setBanner({
        type: 'success',
        message:
          inserted > 0
            ? `Loaded ${inserted} Pure Krishi products (including Apples, Tomatoes & Spices) straight to the live Customer App! (${skipped} already existed).`
            : `All ${skipped} starter Pure Krishi products are already in the live catalogue.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load starter catalogue' });
    } finally {
      setSeedingCatalogue(false);
    }
  };

  const handleToggleProductLock = async (prod: ProductRecord) => {
    if (!canApproveProducts) return;
    try {
      await adminApi.updateProduct(prod.id, { isLockedForCustomers: !prod.isLockedForCustomers });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to toggle B2B lock' });
    }
  };

  const handleDeactivateStorefrontProduct = async (prod: ProductRecord) => {
    if (!canApproveProducts || !window.confirm(`Hide and deactivate "${prod.name}" from Customers?`)) return;
    try {
      await adminApi.deactivateProduct(prod.id);
      setBanner({ type: 'success', message: `Deactivated "${prod.name}" on Customer Storefront.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Deactivate failed' });
    }
  };

  const handleDeleteStorefrontProduct = async (prod: ProductRecord) => {
    if (!canApproveProducts || !window.confirm(`Permanently delete "${prod.name}"?`)) return;
    try {
      await adminApi.deleteProduct(prod.id);
      setBanner({ type: 'success', message: `Deleted "${prod.name}".` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleSaveOrderFulfilment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !canUpdateOrders) return;
    try {
      await adminApi.updateCustomerOrderStatus(
        selectedOrder.id,
        {
          status: nextOrderStatus,
          warehouseId: warehouseId || undefined,
          deliveryPartnerId: partnerId || undefined,
          trackingNotes: trackingNotes || undefined,
        },
        accessToken,
      );
      setBanner({
        type: 'success',
        message: `Order ${selectedOrder.orderNumber || selectedOrder.id.slice(0, 8)} updated to "${nextOrderStatus}".`,
      });
      setSelectedOrder(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Order update failed' });
    }
  };

  const handleConfirmCancelRefund = async (e: React.FormEvent) => {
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
        message: `Cancelled order ${cancelModalOrder.orderNumber || cancelModalOrder.id.slice(0, 8)}${
          issueRefund ? ' and logged refund' : ''
        }.`,
      });
      setCancelModalOrder(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Cancellation failed' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Control Hub"
        subtitle="All customer operations in one place: profiles, B2C orders, checkout payments & refunds, live storefront catalogue, and complaints."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#101C17] p-1 rounded-xl border border-slate-200 dark:border-emerald-900/60">
            {(
              [
                ['directory', `Profiles (${customers.length})`],
                ['orders', `Customer Orders (${orders.length})`],
                ['payments', `Payments & Refunds (${customerPayments.length})`],
                ['catalogue', `Customer Storefront (${liveProductsCount})`],
                ['feedback', `Complaints (${feedbackList.filter(f => f.status === 'open').length} open)`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  tab === k
                    ? 'bg-[#176B45] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Customers"
          value={customers.length}
          hint={`${customers.filter(c => c.status === 'active').length} active accounts`}
          icon={<Users className="w-5 h-5" />}
          onClick={() => setTab('directory')}
        />
        <KpiCard
          label="Customer B2C Orders"
          value={orders.length}
          hint={`₹${orders.reduce((s, o) => s + o.totalAmount, 0).toLocaleString('en-IN')} gross GMV`}
          icon={<ShoppingBag className="w-5 h-5" />}
          accent="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
          onClick={() => setTab('orders')}
        />
        <KpiCard
          label="Customer Payments"
          value={`₹${totalPaidVolume.toLocaleString('en-IN')}`}
          hint={`₹${totalRefundVolume.toLocaleString('en-IN')} refunded • ${liveProductsCount} live SKUs`}
          icon={<CreditCard className="w-5 h-5" />}
          accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          onClick={() => setTab('payments')}
        />
        <KpiCard
          label="Open Complaints / Feedback"
          value={feedbackList.filter(f => f.status === 'open' || f.status === 'in_progress').length}
          hint={`${feedbackList.length} total support tickets`}
          icon={<MessageSquare className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          onClick={() => setTab('feedback')}
        />
      </div>

      {tab === 'directory' && (
        <DataCard
          title="Registered Customers Directory"
          subtitle="Click view to inspect full profile, product purchases, and order timeline"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          }
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading customer profiles...</div>
          ) : filteredCustomers.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="No matching customers"
              description="Adjust your search query or wait for customers to register on the Customer app."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Orders</th>
                    <th className="px-4 py-3">Total Spent</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredCustomers.map(cust => (
                    <tr key={cust.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">{cust.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{cust.id.slice(0, 8)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{cust.email}</span>
                        </div>
                        {cust.phone && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{cust.phone}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {cust.location || 'India'}
                      </td>
                      <td className="px-4 py-3 font-bold">{cust.totalOrders}</td>
                      <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                        ₹{cust.totalSpent.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            cust.status === 'active'
                              ? 'emerald'
                              : cust.status === 'suspended'
                              ? 'rose'
                              : 'amber'
                          }
                        >
                          {cust.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setSelectedCustomer(cust)}
                            className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                            title="View profile & purchase history"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canManage && (
                            <button
                              onClick={() => openEditCustomer(cust)}
                              className="p-1.5 rounded-lg text-[#176B45] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              title="Edit customer profile"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (
                            <button
                              onClick={() => void handleToggleStatus(cust)}
                              className={`p-1.5 rounded-lg ${
                                cust.status === 'active'
                                  ? 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                  : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                              title={cust.status === 'active' ? 'Suspend customer' : 'Activate customer'}
                            >
                              {cust.status === 'active' ? (
                                <Ban className="w-4 h-4" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" />
                              )}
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

      {tab === 'orders' && (
        <DataCard
          title="Customer B2C Orders"
          subtitle="Track customer purchases, assign dispatch warehouse, update status, or issue cancellations & refunds"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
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
                value={orderStatusFilter}
                onChange={e => setOrderStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Statuses</option>
                {['Order Placed', 'Confirmed', 'Packed', 'Dispatched', 'Out for Delivery', 'Delivered', 'Cancelled'].map(
                  st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ),
                )}
              </select>
            </div>
          }
        >
          {filteredOrders.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="w-6 h-6" />}
              title="No customer orders match filters"
              description="Customer orders synchronized from checkout appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items & Address</th>
                    <th className="px-4 py-3">Amount & Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredOrders.map(ord => (
                    <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#176B45] dark:text-emerald-400">
                          {ord.orderNumber || ord.id.slice(0, 8)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(ord.orderDate).toLocaleDateString('en-IN')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{ord.customerName}</div>
                        <div className="text-[11px] text-slate-500">{ord.customerPhone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{ord.items.map(i => `${i.productName} ×${i.quantity}`).join(', ') || '—'}</div>
                        <div className="text-[11px] text-slate-400">{ord.shippingAddress}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold">₹{ord.totalAmount.toLocaleString('en-IN')}</div>
                        <div className="text-[11px] text-slate-500">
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
                          {canUpdateOrders && ord.status !== 'Cancelled' && (
                            <button
                              onClick={() => {
                                setSelectedOrder(ord);
                                setNextOrderStatus(ord.status);
                                setWarehouseId(ord.warehouseId || warehouses[0]?.id || '');
                                setPartnerId(ord.deliveryPartnerId || '');
                                setTrackingNotes(ord.trackingNotes || '');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#176B45] text-white font-bold"
                            >
                              Update
                            </button>
                          )}
                          {canCancelRefund && ord.status !== 'Cancelled' && ord.status !== 'Delivered' && (
                            <button
                              onClick={() => {
                                setCancelReason('');
                                setIssueRefund(ord.paymentStatus === 'Paid');
                                setCancelModalOrder(ord);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold"
                            >
                              <RotateCcw className="w-3 h-3" /> Cancel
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

      {tab === 'payments' && (
        <DataCard
          title="Customer Payments & Refunds Ledger"
          subtitle="All customer checkout settlements and refunds recorded in PostgreSQL"
          headerRight={
            <button
              onClick={() => navigate('/finance?tab=customer_payments')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline"
            >
              <span>Full Finance Hub</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {customerPayments.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="No customer payment records yet"
              description="Customer checkout and refund transactions from payments appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Transaction Ref</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Order Ref</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {customerPayments.map(p => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-bold">{p.transactionRef}</td>
                      <td className="px-4 py-3">{p.entityType}</td>
                      <td className="px-4 py-3 font-mono text-slate-500">{p.entityId.slice(0, 8)}</td>
                      <td className="px-4 py-3">{p.paymentMethod}</td>
                      <td className="px-4 py-3 font-extrabold">₹{p.amount.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            p.status === 'Success'
                              ? 'emerald'
                              : p.status === 'Refunded' || p.status === 'Failed'
                              ? 'rose'
                              : 'amber'
                          }
                        >
                          {p.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{new Date(p.recordedAt).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      {tab === 'catalogue' && (
        <DataCard
          title="Live Customer Storefront Catalogue"
          subtitle="Products visible and purchasable inside the existing Customer application"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search storefront SKU..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
                />
              </div>
              {canApproveProducts && (
                <>
                  <button
                    onClick={() => void handleSeedStorefrontProducts()}
                    disabled={seedingCatalogue}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {seedingCatalogue ? 'Loading...' : `Load Starter (${STARTER_CATALOGUE_PRODUCTS.length})`}
                  </button>
                  <button
                    onClick={openNewStorefrontProduct}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B45] text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Product
                  </button>
                </>
              )}
              <button
                onClick={() => navigate('/products')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/60 text-slate-700 dark:text-slate-200 text-xs font-bold"
              >
                <PackageCheck className="w-3.5 h-3.5" /> Full Catalogue
              </button>
            </div>
          }
        >
          {filteredProducts.length === 0 ? (
            <EmptyState
              icon={<PackageCheck className="w-6 h-6" />}
              title="No storefront products match"
              description="Approve farmer submissions or add products in Catalogue & Products."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Available Stock</th>
                    <th className="px-4 py-3">Customer App Status</th>
                    <th className="px-4 py-3 text-right">Publish Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredProducts.map(prod => {
                    const isLive = prod.isPublished && prod.isActive && prod.approvalStatus === 'approved';
                    return (
                      <tr key={prod.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">{prod.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {prod.category} • {prod.farmerName || 'Pure Krishi'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                          ₹{prod.sellingPrice || prod.price}/{prod.unit}
                        </td>
                        <td className="px-4 py-3 font-bold">{prod.availableQuantity}</td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={isLive ? 'emerald' : 'slate'}>
                            {isLive ? 'Live for Customers' : 'Hidden'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canApproveProducts && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => openEditStorefrontProduct(prod)}
                                title="Edit price, stock, image & details"
                                className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/50"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => void handleToggleProductLock(prod)}
                                title={prod.isLockedForCustomers ? 'Unlock for B2C customers' : 'Lock for B2B only'}
                                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50"
                              >
                                {prod.isLockedForCustomers ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => void handleToggleProductVisibility(prod)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                                  isLive
                                    ? 'bg-slate-100 dark:bg-emerald-950/60 text-slate-700 dark:text-slate-200'
                                    : 'bg-[#176B45] text-white'
                                }`}
                              >
                                {isLive ? 'Unpublish' : 'Publish'}
                              </button>
                              {prod.isActive && (
                                <button
                                  onClick={() => void handleDeactivateStorefrontProduct(prod)}
                                  title="Safely deactivate"
                                  className="p-1.5 rounded-lg text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/50"
                                >
                                  <Archive className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => void handleDeleteStorefrontProduct(prod)}
                                title="Delete product"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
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

      {tab === 'feedback' && (
        <DataCard
          title="Customer Complaints & Feedback"
          subtitle="Submitted complaints, refund inquiries, and quality feedback from customers"
        >
          {feedbackList.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="w-6 h-6" />}
              title="No customer complaints or feedback"
              description="Customer support tickets and product feedback entries from customer_feedback will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {feedbackList.map(item => (
                <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={
                          item.priority === 'critical' || item.priority === 'high' ? 'rose' : 'amber'
                        }
                      >
                        {item.priority} priority
                      </StatusBadge>
                      <StatusBadge tone="indigo">{item.feedbackType.replace('_', ' ')}</StatusBadge>
                      <StatusBadge
                        tone={
                          item.status === 'resolved'
                            ? 'emerald'
                            : item.status === 'dismissed'
                            ? 'slate'
                            : 'amber'
                        }
                      >
                        {item.status}
                      </StatusBadge>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{item.subject}</h3>
                    <p className="text-slate-600 dark:text-slate-300">{item.message}</p>
                    <p className="text-[11px] text-slate-400">
                      By <strong>{item.customerName}</strong> ({item.customerEmail || item.customerPhone || 'Customer'}) •{' '}
                      {new Date(item.createdAt).toLocaleString('en-IN')}
                    </p>
                    {item.adminResponse && (
                      <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200">
                        <strong>Admin Response:</strong> {item.adminResponse}
                      </div>
                    )}
                  </div>
                  {canManage && (
                    <button
                      onClick={() => {
                        setSelectedFeedback(item);
                        setResponseNote(item.adminResponse || '');
                        setFeedbackStatus(item.status === 'open' ? 'resolved' : item.status);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#176B45] hover:bg-[#104D35] text-white font-bold shrink-0"
                    >
                      Respond & Resolve
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {/* Customer Order Update Modal */}
      <AdminModal
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Update Order: ${selectedOrder?.orderNumber || selectedOrder?.id.slice(0, 8) || ''}`}
        subtitle={selectedOrder ? `${selectedOrder.customerName} • ₹${selectedOrder.totalAmount.toLocaleString('en-IN')}` : ''}
      >
        {selectedOrder && (
          <form onSubmit={handleSaveOrderFulfilment} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold mb-1">Fulfilment Status</label>
              <select
                value={nextOrderStatus}
                onChange={e => setNextOrderStatus(e.target.value as CustomerOrder['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                {['Order Placed', 'Confirmed', 'Packed', 'Dispatched', 'Out for Delivery', 'Delivered'].map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Dispatch Warehouse</label>
              <select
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
              <label className="block font-bold mb-1">Delivery Partner</label>
              <select
                value={partnerId}
                onChange={e => setPartnerId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="">Unassigned</option>
                {deliveryPartners.map(dp => (
                  <option key={dp.id} value={dp.id}>
                    {dp.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Tracking Notes</label>
              <input
                value={trackingNotes}
                onChange={e => setTrackingNotes(e.target.value)}
                placeholder="Optional dispatch note..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
                Save & Notify
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Cancel & Refund Modal */}
      <AdminModal
        isOpen={Boolean(cancelModalOrder)}
        onClose={() => setCancelModalOrder(null)}
        title={`Cancel & Refund: ${cancelModalOrder?.orderNumber || cancelModalOrder?.id.slice(0, 8) || ''}`}
      >
        {cancelModalOrder && (
          <form onSubmit={handleConfirmCancelRefund} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold mb-1">Reason *</label>
              <textarea
                required
                rows={3}
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation / refund..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={issueRefund}
                onChange={e => setIssueRefund(e.target.checked)}
              />
              <span>Record refund entry in customer payments ledger</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold">
                Confirm Cancel
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Customer Profile Inspector Modal */}
      <AdminModal
        isOpen={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer ? `Customer Profile: ${selectedCustomer.name}` : ''}
        subtitle={selectedCustomer ? `${selectedCustomer.email} • Joined ${new Date(selectedCustomer.createdAt).toLocaleDateString('en-IN')}` : ''}
        maxWidth="2xl"
      >
        {selectedCustomer && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50">
              <div>
                <span className="text-slate-400 block">Phone</span>
                <strong>{selectedCustomer.phone || 'Not provided'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Location</span>
                <strong className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {selectedCustomer.location || 'India'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Lifetime Value</span>
                <strong className="text-[#176B45] dark:text-emerald-400">
                  ₹{selectedCustomer.totalSpent.toLocaleString('en-IN')} ({selectedCustomer.totalOrders} orders)
                </strong>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 dark:text-white mb-2">
                Purchased Products Breakdown
              </h4>
              {purchasedProductsSummary.length === 0 ? (
                <p className="text-slate-400">No product purchases recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {purchasedProductsSummary.map(item => (
                    <div
                      key={item.name}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-emerald-900/50 flex justify-between"
                    >
                      <span className="font-semibold">{item.name}</span>
                      <span>
                        {item.qty} units • <strong>₹{item.spent.toLocaleString('en-IN')}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-slate-900 dark:text-white mb-2">
                Order History ({customerOrders.length})
              </h4>
              {customerOrders.length === 0 ? (
                <p className="text-slate-400">No orders placed yet.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {customerOrders.map(ord => (
                    <div
                      key={ord.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-emerald-900/50 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#176B45] dark:text-emerald-400">
                          {ord.orderNumber || ord.id.slice(0, 8)}
                        </span>
                        <div className="text-[11px] text-slate-500">
                          {new Date(ord.orderDate).toLocaleString('en-IN')} • {ord.shippingAddress}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">₹{ord.totalAmount.toLocaleString('en-IN')}</div>
                        <StatusBadge tone={ord.status === 'Delivered' ? 'emerald' : 'sky'}>
                          {ord.status}
                        </StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>

      {/* Customer Complaint / Feedback Response Modal */}
      <AdminModal
        isOpen={Boolean(selectedFeedback)}
        onClose={() => setSelectedFeedback(null)}
        title={`Resolve Ticket: ${selectedFeedback?.subject || ''}`}
        subtitle={selectedFeedback ? `Customer: ${selectedFeedback.customerName}` : ''}
      >
        {selectedFeedback && (
          <form onSubmit={handleSaveFeedbackReply} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#09120E] border border-slate-200 dark:border-emerald-900/50">
              {selectedFeedback.message}
            </div>
            <div>
              <label className="block font-bold mb-1">Ticket Status</label>
              <select
                value={feedbackStatus}
                onChange={e => setFeedbackStatus(e.target.value as CustomerFeedback['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Resolution / Admin Response</label>
              <textarea
                rows={4}
                required
                value={responseNote}
                onChange={e => setResponseNote(e.target.value)}
                placeholder="Write response to customer..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold"
              >
                Save Resolution
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Edit Customer Profile Modal */}
      <AdminModal
        isOpen={Boolean(editingCustomer)}
        onClose={() => setEditingCustomer(null)}
        title={`Edit Customer: ${editingCustomer?.name || ''}`}
        subtitle="Changes synchronize directly to the shared Supabase profiles table"
      >
        {editingCustomer && (
          <form onSubmit={handleSaveCustomerProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">Full Name *</label>
                <input
                  required
                  value={custForm.name}
                  onChange={e => setCustForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Phone</label>
                <input
                  value={custForm.phone}
                  onChange={e => setCustForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Location / City</label>
                <input
                  value={custForm.location}
                  onChange={e => setCustForm(p => ({ ...p, location: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Account Status</label>
                <select
                  value={custForm.status}
                  onChange={e => setCustForm(p => ({ ...p, status: e.target.value as typeof custForm.status }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">Organization / Household</label>
              <input
                value={custForm.organization}
                onChange={e => setCustForm(p => ({ ...p, organization: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
                Save Customer Changes
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Add / Edit Customer Storefront Product Modal */}
      <AdminModal
        isOpen={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit Storefront Product: ${editingProduct.name}` : 'Add Product to Customer Storefront'}
        subtitle="Published products immediately appear in the Customer Application"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveStorefrontProduct} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Product Name *</label>
              <input
                required
                value={prodForm.name}
                onChange={e => setProdForm(p => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Himalayan Golden Shimla Apples"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Category</label>
              <select
                value={prodForm.category}
                onChange={e => setProdForm(p => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                {['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Dry fruits', 'Spices'].map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Unit *</label>
              <input
                required
                value={prodForm.unit}
                onChange={e => setProdForm(p => ({ ...p, unit: e.target.value }))}
                placeholder="1 kg pack"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                required
                min={1}
                value={prodForm.price}
                onChange={e => setProdForm(p => ({ ...p, price: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Available Stock *</label>
              <input
                type="number"
                required
                min={0}
                value={prodForm.availableQuantity}
                onChange={e => setProdForm(p => ({ ...p, availableQuantity: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Image URL</label>
              <input
                value={prodForm.imageUrl}
                onChange={e => setProdForm(p => ({ ...p, imageUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">Description</label>
              <textarea
                rows={2}
                value={prodForm.description}
                onChange={e => setProdForm(p => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={prodForm.isPublished}
              onChange={e => setProdForm(p => ({ ...p, isPublished: e.target.checked }))}
            />
            <span>Publish immediately to live Customer Application</span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              {editingProduct ? 'Save Changes' : 'Add & Publish Product'}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
