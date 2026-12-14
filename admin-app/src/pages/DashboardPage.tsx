import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Tractor,
  PackageCheck,
  ShoppingCart,
  BadgeIndianRupee,
  AlertTriangle,
  UserCheck,
  GraduationCap,
  RefreshCw,
  ArrowUpRight,
  MessageSquareWarning,
  Clock,
  Warehouse,
  Activity,
  CreditCard,
  ThermometerSnowflake,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { hasModulePermission } from '../lib/rbac';
import { DataCard, FeedbackBanner, KpiCard, PageHeader, StatusBadge } from '../components/ui/Primitives';
import type { CustomerOrder, FarmerProductSubmission, PaymentRecord, ProductRecord } from '../types/admin';

interface DashboardState {
  customersCount: number;
  activeCustomersCount: number;
  farmersCount: number;
  pendingFarmers: Array<Record<string, unknown>>;
  warehousesCount: number;
  totalWarehouseCapacityTonnes: number;
  products: ProductRecord[];
  orders: CustomerOrder[];
  b2bOrdersCount: number;
  b2bRevenue: number;
  submissions: FarmerProductSubmission[];
  pendingStockCount: number;
  pendingExpertsCount: number;
  openComplaintsCount: number;
  totalPaymentsVolume: number;
  recentTransactions: PaymentRecord[];
  recentActivity: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAdminAuth();
  const [data, setData] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const bundle = await adminApi.fetchDashboardBundle();
      setData(bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(
    [
      'profiles',
      'farmers',
      'farms',
      'products',
      'customer_orders',
      'payments',
      'farmer_product_submissions',
      'stock_submissions',
      'customer_feedback',
      'expert_reviews',
      'warehouses',
    ],
    load,
  );

  const orders = data?.orders || [];
  const products = data?.products || [];
  const submissions = data?.submissions || [];
  const pendingSubs = submissions.filter(s => s.status === 'pending' || s.status === 'under_review');
  const publishedProducts = products.filter(p => p.isPublished && p.isActive && p.approvalStatus === 'approved');
  const lowStockProducts = products.filter(p => p.availableQuantity <= (p.lowStockThreshold || 25));
  const customerRevenue = orders.reduce((s, o) => s + o.totalAmount, 0);
  const totalRevenue = customerRevenue + (data?.b2bRevenue || 0);
  const pendingOrders = orders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled');

  // Revenue by day (last 7 days or grouped order dates)
  const revenueSeries = React.useMemo(() => {
    const byDate = new Map<string, { date: string; revenue: number; orders: number }>();
    orders.slice(0, 60).forEach(ord => {
      const key = new Date(ord.orderDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      const prev = byDate.get(key) || { date: key, revenue: 0, orders: 0 };
      prev.revenue += ord.totalAmount;
      prev.orders += 1;
      byDate.set(key, prev);
    });
    const list = Array.from(byDate.values()).reverse();
    return list.length > 0 ? list : [{ date: 'Today', revenue: totalRevenue, orders: orders.length }];
  }, [orders, totalRevenue]);

  // Catalogue stock & SKU distribution by category
  const categorySeries = React.useMemo(() => {
    const map = new Map<string, { category: string; skus: number; stock: number }>();
    products.forEach(p => {
      const prev = map.get(p.category) || { category: p.category, skus: 0, stock: 0 };
      prev.skus += 1;
      prev.stock += p.availableQuantity;
      map.set(p.category, prev);
    });
    return Array.from(map.values());
  }, [products]);

  return (
    <div className="space-y-6">
      {/* Pure Krishi Forest-Green Control Banner (matching Farmer Portal Hero Card) */}
      <div className="bg-gradient-to-r from-[#176B45] to-[#104D35] rounded-3xl p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold font-display tracking-tight">
              {user?.name || 'Pure Krishi Control Centre'}
            </h1>
            <span className="bg-white/20 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
              {(user?.role || 'admin').replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-emerald-100 mt-1">
            Unified Demand-First Command • {data?.customersCount ?? 0} Customers • {data?.farmersCount ?? 0} Partner Farmers • {products.length} SKUs
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate('/farmers?tab=demands')}
            className="bg-amber-400 hover:bg-amber-300 text-stone-900 px-3.5 py-2 rounded-xl text-xs font-bold shadow-md transition-all"
          >
            + Match Buyer Demand
          </button>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#104D35] hover:bg-emerald-50 text-xs font-bold shadow-md"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Sync</span>
          </button>
        </div>
      </div>

      <PageHeader
        title="Enterprise Command Dashboard"
        subtitle="Real-time telemetry synchronized with Customer Marketplace, Farmer Portal, and PostgreSQL RLS."
      />

      {error && <FeedbackBanner feedback={{ type: 'error', message: error }} onDismiss={() => setError(null)} />}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          label="Total Customers"
          value={data?.customersCount ?? '—'}
          hint={`${data?.activeCustomersCount ?? 0} active buyer profiles`}
          icon={<Users className="w-5 h-5" />}
          onClick={() => navigate('/customers')}
        />
        <KpiCard
          label="Total Farmers"
          value={data?.farmersCount ?? '—'}
          hint={`${data?.pendingFarmers.length ?? 0} awaiting verification`}
          icon={<Tractor className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          onClick={() => navigate('/farmers')}
        />
        <KpiCard
          label="Total Products"
          value={products.length}
          hint={`${publishedProducts.length} live published in marketplace`}
          icon={<PackageCheck className="w-5 h-5" />}
          accent="bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
          onClick={() => navigate('/products')}
        />
        <KpiCard
          label="Total Orders"
          value={orders.length + (data?.b2bOrdersCount ?? 0)}
          hint={`${orders.length} B2C • ${data?.b2bOrdersCount ?? 0} B2B purchase orders`}
          icon={<ShoppingCart className="w-5 h-5" />}
          accent="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
          onClick={() => navigate('/orders')}
        />
        <KpiCard
          label="Total Revenue"
          value={`₹${totalRevenue.toLocaleString('en-IN')}`}
          hint={`₹${(data?.totalPaymentsVolume ?? 0).toLocaleString('en-IN')} recorded in payments ledger`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          onClick={() => navigate('/finance')}
        />
        <KpiCard
          label="Active Warehouses"
          value={data?.warehousesCount ?? 0}
          hint={`${(data?.totalWarehouseCapacityTonnes ?? 0).toLocaleString('en-IN')} MT storage capacity`}
          icon={<Warehouse className="w-5 h-5" />}
          accent="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          onClick={() => navigate('/warehouses')}
        />
        <KpiCard
          label="Pending Orders"
          value={pendingOrders.length}
          hint={`${pendingSubs.length} product approvals • ${data?.pendingStockCount ?? 0} stock queued`}
          icon={<Clock className="w-5 h-5" />}
          accent="bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
          onClick={() => navigate('/orders')}
        />
        <KpiCard
          label="Low-Stock Products"
          value={lowStockProducts.length}
          hint="Below threshold quantity"
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          onClick={() => navigate('/inventory')}
        />
        <KpiCard
          label="Expert & Support Queue"
          value={(data?.pendingExpertsCount ?? 0) + (data?.openComplaintsCount ?? 0)}
          hint={`${data?.pendingExpertsCount ?? 0} agronomy • ${data?.openComplaintsCount ?? 0} complaints`}
          icon={<GraduationCap className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
          onClick={() => navigate('/experts')}
        />
      </div>

      {/* Divided Operational Domain Hubs */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {hasModulePermission(user?.role, 'customers') && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#101C17] border border-slate-200/80 dark:border-emerald-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-emerald-50 text-[#176B45] dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Users className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Customer Hub</h3>
                  <p className="text-[11px] text-slate-500">{data?.customersCount ?? 0} profiles • {orders.length} orders</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/customers')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Open <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['Profiles', '/customers?tab=directory'],
                ['Orders', '/customers?tab=orders'],
                ['Payments', '/customers?tab=payments'],
                ['Storefront', '/customers?tab=catalogue'],
                ['Feedback', '/customers?tab=feedback'],
              ].map(([label, to]) => (
                <button
                  key={to}
                  onClick={() => navigate(to)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#09120E] border border-slate-200/70 dark:border-emerald-900/50 text-[11px] font-semibold hover:border-[#176B45]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasModulePermission(user?.role, 'farmers') && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#101C17] border border-slate-200/80 dark:border-emerald-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  <Tractor className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Farmer Hub</h3>
                  <p className="text-[11px] text-slate-500">
                    {data?.farmersCount ?? 0} growers • {data?.pendingFarmers.length ?? 0} KYC queued
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate('/farmers')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Open <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['Farms', '/farmers?tab=directory'],
                ['Verify KYC', '/farmers?tab=verification'],
                ['Crops & Harvest', '/farmers?tab=crops'],
                ['Demands & Contracts', '/farmers?tab=demands'],
                ['Submissions', '/farmers?tab=submissions'],
                ['Orders & Payouts', '/farmers?tab=orders_payouts'],
              ].map(([label, to]) => (
                <button
                  key={to}
                  onClick={() => navigate(to)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#09120E] border border-slate-200/70 dark:border-emerald-900/50 text-[11px] font-semibold hover:border-[#176B45]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasModulePermission(user?.role, 'warehouses') && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#101C17] border border-slate-200/80 dark:border-emerald-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  <ThermometerSnowflake className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Warehouse & Cold Storage</h3>
                  <p className="text-[11px] text-slate-500">
                    {data?.warehousesCount ?? 0} hubs • {(data?.totalWarehouseCapacityTonnes ?? 0).toLocaleString('en-IN')} MT
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate('/warehouses')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Open <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['All Hubs', '/warehouses?tab=all_hubs'],
                ['Cold Storage', '/warehouses?tab=cold_storage'],
                ['Ambient', '/warehouses?tab=ambient'],
                ['Batches', '/warehouses?tab=inventory'],
                ['Movements', '/warehouses?tab=movements'],
              ].map(([label, to]) => (
                <button
                  key={to}
                  onClick={() => navigate(to)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#09120E] border border-slate-200/70 dark:border-emerald-900/50 text-[11px] font-semibold hover:border-[#176B45]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasModulePermission(user?.role, 'finance') && (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#101C17] border border-slate-200/80 dark:border-emerald-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                  <BadgeIndianRupee className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">Financial Hub</h3>
                  <p className="text-[11px] text-slate-500">
                    ₹{(data?.totalPaymentsVolume ?? 0).toLocaleString('en-IN')} settled volume
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate('/finance')}
                className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
              >
                Open <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['Cashflow', '/finance?tab=overview'],
                ['Customer Pay', '/finance?tab=customer_payments'],
                ['Farmer Dues', '/finance?tab=farmer_payouts'],
                ['B2B Inflow', '/finance?tab=b2b'],
                ['Expenses', '/finance?tab=expenses'],
              ].map(([label, to]) => (
                <button
                  key={to}
                  onClick={() => navigate(to)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#09120E] border border-slate-200/70 dark:border-emerald-900/50 text-[11px] font-semibold hover:border-[#176B45]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DataCard
          title="Order Revenue Trajectory"
          subtitle="B2C checkout revenue grouped by order date"
        >
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries}>
                <defs>
                  <linearGradient id="krishiRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#176B45" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#176B45" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => `₹${Number(val).toLocaleString('en-IN')}`} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#176B45"
                  strokeWidth={2.5}
                  fill="url(#krishiRev)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </DataCard>

        <DataCard
          title="Catalogue Depth by Category"
          subtitle="Published & staged SKUs across agricultural categories"
        >
          <div className="p-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="skus" name="SKUs" fill="#176B45" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DataCard>
      </div>

      {/* Operational Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Product Submissions */}
        <DataCard
          title="Product Approval Queue"
          subtitle="Submitted by farmers for marketplace publishing"
          headerRight={
            <button
              onClick={() => navigate('/products')}
              className="text-xs font-bold text-[#176B45] dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
            >
              Review all <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {pendingSubs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No pending product submissions.</p>
            ) : (
              pendingSubs.slice(0, 5).map(sub => (
                <div key={sub.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{sub.productName}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {sub.farmerName} • {sub.proposedQuantity} {sub.unit} @ ₹{sub.proposedPrice}
                    </div>
                  </div>
                  <StatusBadge tone="amber">{sub.status}</StatusBadge>
                </div>
              ))
            )}
          </div>
        </DataCard>

        {/* Farmer Verification Queue */}
        <DataCard
          title="Farmer Verification Queue"
          subtitle="Pending & under-review grower onboarding"
          headerRight={
            <button
              onClick={() => navigate('/farmer-verification')}
              className="text-xs font-bold text-[#176B45] dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
            >
              Verify <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {(data?.pendingFarmers.length || 0) === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">
                All registered farmers are verified.
              </p>
            ) : (
              data?.pendingFarmers.slice(0, 5).map(f => (
                <div key={String(f.id)} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {String(f.name)}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {String(f.district)}, {String(f.state)}
                      </div>
                    </div>
                  </div>
                  <StatusBadge tone="amber">{String(f.verification_status)}</StatusBadge>
                </div>
              ))
            )}
          </div>
        </DataCard>

        {/* Recent Customer Orders */}
        <DataCard
          title="Recent Customer Orders"
          subtitle="Live checkout activity from Customer App"
          headerRight={
            <button
              onClick={() => navigate('/orders')}
              className="text-xs font-bold text-[#176B45] dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
            >
              Manage <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {orders.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No customer orders recorded yet.</p>
            ) : (
              orders.slice(0, 5).map(ord => (
                <div key={ord.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      {ord.orderNumber || ord.id.slice(0, 8)} • {ord.customerName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      ₹{ord.totalAmount.toLocaleString('en-IN')} • {ord.items.length} item(s)
                    </div>
                  </div>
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
                </div>
              ))
            )}
          </div>
        </DataCard>
      </div>

      {/* Recent Transactions & Platform Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DataCard
          title="Recent Transactions"
          subtitle="Live payment ledger entries from PostgreSQL"
          headerRight={
            <button
              onClick={() => navigate('/finance')}
              className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Finance Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/60">
            {(data?.recentTransactions || []).length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No payment transactions recorded yet.</p>
            ) : (
              (data?.recentTransactions || []).slice(0, 6).map(tx => (
                <div key={tx.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {tx.entityType} • {tx.paymentMethod || 'Digital'}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {tx.transactionRef || tx.id.slice(0, 8)} • {new Date(tx.recordedAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-slate-900 dark:text-white">
                      ₹{tx.amount.toLocaleString('en-IN')}
                    </div>
                    <StatusBadge
                      tone={
                        tx.status === 'Success'
                          ? 'emerald'
                          : tx.status === 'Refunded' || tx.status === 'Failed'
                          ? 'rose'
                          : 'amber'
                      }
                    >
                      {tx.status}
                    </StatusBadge>
                  </div>
                </div>
              ))
            )}
          </div>
        </DataCard>

        <DataCard
          title="Platform Activity"
          subtitle="Immutable admin & system audit trail"
          headerRight={
            <button
              onClick={() => navigate('/audit-logs')}
              className="text-xs font-bold text-[#176B45] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Full Audit Log</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-emerald-950/60">
            {(data?.recentActivity || []).length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No platform activity logs recorded yet.</p>
            ) : (
              (data?.recentActivity || []).slice(0, 6).map(act => (
                <div key={act.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-emerald-950/40 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {act.action.replace(/_/g, ' ')}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {act.actorName} ({act.actorRole}) • {act.entityType}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">
                    {new Date(act.createdAt).toLocaleString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </DataCard>
      </div>

      {/* Low Stock & Complaint Strip */}
      {(lowStockProducts.length > 0 || (data?.openComplaintsCount ?? 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {lowStockProducts.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                <div>
                  <div className="font-bold text-rose-900 dark:text-rose-200">
                    {lowStockProducts.length} SKU(s) Below Low Stock Threshold
                  </div>
                  <div className="text-rose-700 dark:text-rose-300 mt-0.5">
                    {lowStockProducts.slice(0, 3).map(p => `${p.name} (${p.availableQuantity})`).join(', ')}
                  </div>
                </div>
              </div>
              <button
                onClick={() => navigate('/inventory')}
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold shrink-0"
              >
                Restock
              </button>
            </div>
          )}

          {(data?.openComplaintsCount ?? 0) > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <MessageSquareWarning className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <div className="font-bold text-amber-900 dark:text-amber-200">
                    {data?.openComplaintsCount} Open Customer Complaint / Feedback Ticket(s)
                  </div>
                  <div className="text-amber-700 dark:text-amber-300 mt-0.5">
                    Requires customer care review and resolution.
                  </div>
                </div>
              </div>
              <button
                onClick={() => navigate('/customers')}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold shrink-0"
              >
                Respond
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
