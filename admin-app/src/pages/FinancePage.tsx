import React, { useEffect, useMemo, useState } from 'react';
import { BadgeIndianRupee, Download, Plus, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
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
import type { ExpenseRecord, PaymentRecord } from '../types/admin';

export const FinancePage: React.FC = () => {
  const { user } = useAdminAuth();
  const canRecord = canPerformAdminAction(user?.role, 'record_finance');

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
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
      const res = await adminApi.fetchFinanceBundle();
      setPayments(res.payments);
      setExpenses(res.expenses);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load financial data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const inboundTotal = payments
    .filter(p => p.status === 'Success' && p.entityType !== 'Farmer Disbursement')
    .reduce((s, p) => s + p.amount, 0);
  const farmerPayoutTotal = payments
    .filter(p => p.status === 'Success' && p.entityType === 'Farmer Disbursement')
    .reduce((s, p) => s + p.amount, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const netCashflow = inboundTotal - farmerPayoutTotal - expenseTotal;

  const chartData = useMemo(
    () => [
      {
        name: 'Ecosystem Ledger',
        Inbound: inboundTotal,
        FarmerPayouts: farmerPayoutTotal,
        Expenses: expenseTotal,
      },
    ],
    [inboundTotal, farmerPayoutTotal, expenseTotal],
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
        title="Payment & Financial Reports"
        subtitle="Customer checkout collections, B2B buyer inflows, farmer disbursements, and operational expense tracking."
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

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiCard
          label="Inbound Revenue"
          value={`₹${inboundTotal.toLocaleString('en-IN')}`}
          icon={<ArrowDownLeft className="w-5 h-5" />}
        />
        <KpiCard
          label="Farmer Disbursements"
          value={`₹${farmerPayoutTotal.toLocaleString('en-IN')}`}
          icon={<ArrowUpRight className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Operational Expenses"
          value={`₹${expenseTotal.toLocaleString('en-IN')}`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          accent="bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        />
        <KpiCard
          label="Net Operating Balance"
          value={`₹${netCashflow.toLocaleString('en-IN')}`}
          icon={<BadgeIndianRupee className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

      <DataCard title="Cashflow Breakdown" subtitle="Inbound collections vs farmer payouts & operating expenses">
        <div className="p-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.4} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => `₹${Number(v).toLocaleString('en-IN')}`} />
              <Legend />
              <Bar dataKey="Inbound" fill="#176B45" radius={[6, 6, 0, 0]} />
              <Bar dataKey="FarmerPayouts" name="Farmer Payouts" fill="#d97706" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Expenses" fill="#e11d48" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DataCard>

      <DataCard
        title="Payments Ledger"
        headerRight={
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
          >
            <option value="all">All Payment Types</option>
            <option value="Customer Checkout">Customer Checkout</option>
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
            description="Checkout payments and recorded disbursements appear here."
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
                      <StatusBadge tone={p.status === 'Success' ? 'emerald' : p.status === 'Failed' ? 'rose' : 'amber'}>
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
