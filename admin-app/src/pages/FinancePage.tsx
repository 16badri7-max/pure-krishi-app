import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BadgeIndianRupee,
  Download,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Users,
  Tractor,
  Warehouse,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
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
  CustomerOrder,
  ExpenseRecord,
  FarmerRecord,
  PaymentRecord,
  PurchaseOrder,
} from '../types/admin';

type FinanceHubTab = 'overview' | 'customer_payments' | 'farmer_payouts' | 'b2b' | 'expenses';
const VALID_FINANCE_TABS: readonly FinanceHubTab[] = [
  'overview',
  'customer_payments',
  'farmer_payouts',
  'b2b',
  'expenses',
];

export const FinancePage: React.FC = () => {
  const { user } = useAdminAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canRecord = canPerformAdminAction(user?.role, 'record_finance');

  const rawTab = searchParams.get('tab') as FinanceHubTab | null;
  const tab: FinanceHubTab = rawTab && VALID_FINANCE_TABS.includes(rawTab) ? rawTab : 'overview';
  const setTab = (next: FinanceHubTab) => setSearchParams({ tab: next }, { replace: true });

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);

  const [typeFilter, setTypeFilter] = useState('all');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    entityType: 'Farmer Disbursement' as PaymentRecord['entityType'],
    entityId: '',
    amount: 5000,
    paymentMethod: 'NEFT',
    status: 'Success' as PaymentRecord['status'],
    transactionRef: '',
  });
  const [expForm, setExpForm] = useState({
    category: 'Warehousing & Cold Storage',
    amount: 2500,
    description: '',
    expenseDate: new Date().toISOString().split('T')[0],
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [finRes, farmRes, ordRes] = await Promise.all([
        adminApi.fetchFinanceBundle(),
        adminApi.fetchFarmersPortfolio().catch(() => null),
        adminApi.fetchOrdersBundle().catch(() => null),
      ]);
      setPayments(finRes.payments);
      setExpenses(finRes.expenses);
      if (farmRes) setFarmers(farmRes.farmers);
      if (ordRes) {
        setCustomerOrders(ordRes.customerOrders);
        setPurchaseOrders(ordRes.purchaseOrders);
      }
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load financial data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(['payments', 'expenses', 'customer_orders', 'b2b_orders', 'farmers'], load);

  const customerCheckoutPayments = useMemo(
    () => payments.filter(p => p.entityType === 'Customer Checkout' || p.entityType === 'Customer Refund'),
    [payments],
  );
  const farmerDisbursements = useMemo(
    () => payments.filter(p => p.entityType === 'Farmer Disbursement'),
    [payments],
  );
  const buyerPayments = useMemo(
    () => payments.filter(p => p.entityType === 'Buyer Inbound'),
    [payments],
  );

  const customerInflowTotal = payments
    .filter(p => p.status === 'Success' && p.entityType === 'Customer Checkout')
    .reduce((s, p) => s + p.amount, 0);
  const b2bInflowTotal = buyerPayments
    .filter(p => p.status === 'Success')
    .reduce((s, p) => s + p.amount, 0);
  const refundTotal = payments
    .filter(p => p.entityType === 'Customer Refund')
    .reduce((s, p) => s + p.amount, 0);
  const farmerPayoutTotal = farmerDisbursements
    .filter(p => p.status === 'Success')
    .reduce((s, p) => s + p.amount, 0);
  const pendingFarmerDues = farmers.reduce((s, f) => s + f.pendingPayment, 0);
  const coldStorageExpenseTotal = expenses
    .filter(e => e.category.toLowerCase().includes('cold storage') || e.category.toLowerCase().includes('warehous'))
    .reduce((s, e) => s + e.amount, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const inboundTotal = customerInflowTotal + b2bInflowTotal;
  const netCashflow = inboundTotal - refundTotal - farmerPayoutTotal - expenseTotal;

  const chartData = useMemo(
    () => [
      {
        name: 'Financial Divisions',
        CustomerInflow: customerInflowTotal,
        B2BInflow: b2bInflowTotal,
        FarmerPayouts: farmerPayoutTotal,
        Expenses: expenseTotal,
      },
    ],
    [customerInflowTotal, b2bInflowTotal, farmerPayoutTotal, expenseTotal],
  );

  const filteredPayments = payments.filter(
    p => typeFilter === 'all' || p.entityType === typeFilter,
  );

  const exportCsv = () => {
    const header = 'TransactionRef,Type,EntityId,Amount,Method,Status,RecordedAt\n';
    const rows = payments
      .map(
        p =>
          `"${p.transactionRef}","${p.entityType}","${p.entityId}",${p.amount},"${p.paymentMethod}","${p.status}","${p.recordedAt}"`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pure-krishi-financial-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.recordPayment({
        ...payForm,
        amount: Number(payForm.amount),
        transactionRef: payForm.transactionRef || `PK-TXN-${Date.now().toString().slice(-6)}`,
      });
      setPayModalOpen(false);
      setBanner({ type: 'success', message: 'Payment transaction recorded to ledger.' });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to record payment' });
    }
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.recordExpense({
        ...expForm,
        amount: Number(expForm.amount),
      });
      setExpModalOpen(false);
      setBanner({ type: 'success', message: 'Operational expense logged.' });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to log expense' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial & Settlement Hub"
        subtitle="Divided ledgers across Customer payments & refunds, Farmer payouts & pending dues, B2B receivables, and Cold Storage & operational expenses."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {canRecord && (
              <>
                <button
                  onClick={() => setExpModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Log Expense
                </button>
                <button
                  onClick={() => setPayModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Record Payment
                </button>
              </>
            )}
          </div>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      {/* Divided Finance Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-[#101C17] p-1 rounded-xl border border-slate-200 dark:border-emerald-900/60">
        {(
          [
            ['overview', 'Overview & Cashflow'],
            ['customer_payments', `Customer Payments & Refunds (${customerCheckoutPayments.length})`],
            ['farmer_payouts', `Farmer Payouts & Dues (${farmerDisbursements.length})`],
            ['b2b', `B2B Receivables (${buyerPayments.length})`],
            ['expenses', `Warehouse, Cold Storage & Ops Expenses (${expenses.length})`],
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Customer & B2B Inflow"
          value={`₹${inboundTotal.toLocaleString('en-IN')}`}
          hint={`Customer: ₹${customerInflowTotal.toLocaleString('en-IN')} • B2B: ₹${b2bInflowTotal.toLocaleString('en-IN')}`}
          icon={<ArrowDownLeft className="w-5 h-5" />}
          onClick={() => setTab('customer_payments')}
        />
        <KpiCard
          label="Farmer Payouts & Pending Dues"
          value={`₹${farmerPayoutTotal.toLocaleString('en-IN')}`}
          hint={`₹${pendingFarmerDues.toLocaleString('en-IN')} currently due to farmers`}
          icon={<ArrowUpRight className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
          onClick={() => setTab('farmer_payouts')}
        />
        <KpiCard
          label="Cold Storage & Ops Expenses"
          value={`₹${expenseTotal.toLocaleString('en-IN')}`}
          hint={`₹${coldStorageExpenseTotal.toLocaleString('en-IN')} warehousing & cold chain`}
          icon={<Warehouse className="w-5 h-5" />}
          accent="bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          onClick={() => setTab('expenses')}
        />
        <KpiCard
          label="Net Balance (After Refunds)"
          value={`₹${netCashflow.toLocaleString('en-IN')}`}
          hint={`₹${refundTotal.toLocaleString('en-IN')} customer refunds recorded`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
          onClick={() => setTab('overview')}
        />
      </div>

      {tab === 'overview' && (
        <>
          <DataCard
            title="Cashflow Breakdown by Division"
            subtitle="Customer inflow, B2B inflow, farmer payouts, and cold-storage/ops expenses"
          >
            <div className="p-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => `₹${Number(v).toLocaleString('en-IN')}`} />
                  <Legend />
                  <Bar dataKey="CustomerInflow" name="Customer Inflow" fill="#176B45" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="B2BInflow" name="B2B Inflow" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="FarmerPayouts" name="Farmer Payouts" fill="#d97706" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Expenses" name="Expenses" fill="#e11d48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </DataCard>

          <DataCard
            title="Unified Transactions Ledger"
            headerRight={
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              >
                <option value="all">All Payment Types</option>
                <option value="Customer Checkout">Customer Checkout</option>
                <option value="Customer Refund">Customer Refund</option>
                <option value="Buyer Inbound">Buyer Inbound</option>
                <option value="Farmer Disbursement">Farmer Disbursement</option>
              </select>
            }
          >
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading ledger...</div>
            ) : filteredPayments.length === 0 ? (
              <EmptyState
                icon={<BadgeIndianRupee className="w-6 h-6" />}
                title="No payment transactions found"
                description="Checkout payments, refunds, and disbursements appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Ref</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {filteredPayments.map(p => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono font-bold">{p.transactionRef}</td>
                        <td className="px-4 py-3">{p.entityType}</td>
                        <td className="px-4 py-3">{p.paymentMethod}</td>
                        <td className="px-4 py-3 font-extrabold">₹{p.amount.toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={
                              p.status === 'Success'
                                ? 'emerald'
                                : p.status === 'Failed' || p.status === 'Refunded'
                                ? 'rose'
                                : 'amber'
                            }
                          >
                            {p.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(p.recordedAt).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>
        </>
      )}

      {tab === 'customer_payments' && (
        <div className="space-y-6">
          <DataCard
            title="Customer Checkout Payments & Refunds"
            subtitle="All B2C collections and customer refund records"
          >
            {customerCheckoutPayments.length === 0 ? (
              <EmptyState
                icon={<Users className="w-6 h-6" />}
                title="No customer checkout transactions"
                description="Customer payments and refund records will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Ref</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {customerCheckoutPayments.map(p => (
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>

          <DataCard title="Customer Orders Settlement Status" subtitle="Recent B2C checkout payment telemetry">
            {customerOrders.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No B2C orders loaded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Order #</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Order Value</th>
                      <th className="px-4 py-3">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {customerOrders.slice(0, 20).map(ord => (
                      <tr key={ord.id}>
                        <td className="px-4 py-3 font-mono font-bold">{ord.orderNumber || ord.id.slice(0, 8)}</td>
                        <td className="px-4 py-3">{ord.customerName}</td>
                        <td className="px-4 py-3">{ord.paymentMethod || 'UPI'}</td>
                        <td className="px-4 py-3 font-extrabold">₹{ord.totalAmount.toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={
                              ord.paymentStatus === 'Paid'
                                ? 'emerald'
                                : ord.paymentStatus === 'Refunded'
                                ? 'rose'
                                : 'amber'
                            }
                          >
                            {ord.paymentStatus || 'Pending'}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'farmer_payouts' && (
        <div className="space-y-6">
          <DataCard
            title="Farmer Earnings & Pending Settlement Dues"
            subtitle="Settle farmer payouts directly and track completed disbursements"
          >
            {farmers.length === 0 ? (
              <EmptyState
                icon={<Tractor className="w-6 h-6" />}
                title="No farmer settlement accounts"
                description="Farmer payout accounts appear here once farmers register."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Farmer</th>
                      <th className="px-4 py-3">Region</th>
                      <th className="px-4 py-3">Total Earned</th>
                      <th className="px-4 py-3">Pending Due</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {farmers.map(f => (
                      <tr key={f.id}>
                        <td className="px-4 py-3 font-bold">{f.name}</td>
                        <td className="px-4 py-3">{f.district}, {f.state}</td>
                        <td className="px-4 py-3 font-bold text-[#176B45] dark:text-emerald-400">
                          ₹{f.totalEarnings.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-extrabold text-amber-600">
                          ₹{f.pendingPayment.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canRecord && (
                            <button
                              onClick={() => {
                                setPayForm({
                                  entityType: 'Farmer Disbursement',
                                  entityId: f.id,
                                  amount: Math.max(1, Math.round(f.pendingPayment || 1000)),
                                  paymentMethod: 'NEFT',
                                  status: 'Success',
                                  transactionRef: '',
                                });
                                setPayModalOpen(true);
                              }}
                              className="px-3 py-1 rounded-lg bg-[#176B45] text-white font-bold"
                            >
                              Record Payout
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>

          <DataCard title="Recorded Farmer Disbursements" subtitle="Historical payout transactions in ledger">
            {farmerDisbursements.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">No farmer disbursements recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-950">
                {farmerDisbursements.map(p => (
                  <div key={p.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-mono font-bold">{p.transactionRef}</div>
                      <div className="text-slate-500">
                        Farmer ID: {p.entityId.slice(0, 8)} • {p.paymentMethod} •{' '}
                        {new Date(p.recordedAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold">₹{p.amount.toLocaleString('en-IN')}</span>
                      <StatusBadge tone={p.status === 'Success' ? 'emerald' : 'amber'}>{p.status}</StatusBadge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'b2b' && (
        <div className="space-y-6">
          <DataCard title="B2B Wholesale Purchase Order Receivables" subtitle="Institutional buyer invoices and payment status">
            {purchaseOrders.length === 0 ? (
              <EmptyState
                icon={<RotateCcw className="w-6 h-6" />}
                title="No B2B purchase orders"
                description="Institutional buyer purchase orders appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">PO ID</th>
                      <th className="px-4 py-3">Buyer</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Order Status</th>
                      <th className="px-4 py-3">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                    {purchaseOrders.map(po => (
                      <tr key={po.id}>
                        <td className="px-4 py-3 font-mono font-bold">{po.id.slice(0, 8)}</td>
                        <td className="px-4 py-3">{po.buyerName || po.buyerId.slice(0, 8)}</td>
                        <td className="px-4 py-3 font-extrabold">₹{po.totalAmount.toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3">{po.status}</td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={po.paymentStatus === 'Paid' ? 'emerald' : 'amber'}>
                            {po.paymentStatus}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataCard>
        </div>
      )}

      {tab === 'expenses' && (
        <DataCard
          title="Warehouse, Cold Storage & Operational Expenses"
          subtitle="Track cold-chain electricity, logistics, quality testing, and hub maintenance outlays"
        >
          {expenses.length === 0 ? (
            <EmptyState
              icon={<Warehouse className="w-6 h-6" />}
              title="No operational expenses logged"
              description="Use Log Expense to record warehousing, cold storage, or transport bills."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {expenses.map(exp => (
                    <tr key={exp.id}>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            exp.category.toLowerCase().includes('cold storage') ? 'sky' : 'amber'
                          }
                        >
                          {exp.category}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">{exp.description}</td>
                      <td className="px-4 py-3 font-extrabold text-rose-600 dark:text-rose-400">
                        ₹{exp.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{exp.expenseDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataCard>
      )}

      <AdminModal isOpen={payModalOpen} onClose={() => setPayModalOpen(false)} title="Record Payment Transaction">
        <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Entity Type</label>
            <select
              value={payForm.entityType}
              onChange={e => setPayForm(p => ({ ...p, entityType: e.target.value as PaymentRecord['entityType'] }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="Farmer Disbursement">Farmer Disbursement</option>
              <option value="Buyer Inbound">Buyer Inbound</option>
              <option value="Customer Checkout">Customer Checkout</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Entity / Farmer / Order ID *</label>
            <input
              required
              value={payForm.entityId}
              onChange={e => setPayForm(p => ({ ...p, entityId: e.target.value }))}
              placeholder="UUID or reference ID"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Amount (₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={payForm.amount}
                onChange={e => setPayForm(p => ({ ...p, amount: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Method</label>
              <input
                required
                value={payForm.paymentMethod}
                onChange={e => setPayForm(p => ({ ...p, paymentMethod: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Record Transaction
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminModal isOpen={expModalOpen} onClose={() => setExpModalOpen(false)} title="Log Operational Expense">
        <form onSubmit={handleRecordExpense} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Category</label>
            <select
              value={expForm.category}
              onChange={e => setExpForm(x => ({ ...x, category: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            >
              <option value="Warehousing & Cold Storage">Warehousing & Cold Storage</option>
              <option value="Logistics & Transport">Logistics & Transport</option>
              <option value="Quality Testing Lab">Quality Testing Lab</option>
              <option value="Farm Extension Support">Farm Extension Support</option>
              <option value="Packaging Material">Packaging Material</option>
              <option value="Administrative">Administrative</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Amount (₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={expForm.amount}
                onChange={e => setExpForm(x => ({ ...x, amount: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Date</label>
              <input
                type="date"
                required
                value={expForm.expenseDate}
                onChange={e => setExpForm(x => ({ ...x, expenseDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Description *</label>
            <input
              required
              value={expForm.description}
              onChange={e => setExpForm(x => ({ ...x, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Log Expense
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
