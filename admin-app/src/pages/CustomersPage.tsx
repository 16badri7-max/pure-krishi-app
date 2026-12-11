import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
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
import type { CustomerFeedback, CustomerOrder, CustomerRecord } from '../types/admin';

export const CustomersPage: React.FC = () => {
  const { user, accessToken } = useAdminAuth();
  const canManage = canPerformAdminAction(user?.role, 'manage_customers');

  const [tab, setTab] = useState<'directory' | 'feedback'>('directory');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [feedbackList, setFeedbackList] = useState<CustomerFeedback[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState<CustomerFeedback | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<CustomerFeedback['status']>('resolved');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [{ customers: custs, orders: ords }, fb] = await Promise.all([
        adminApi.fetchCustomersAndOrders(),
        adminApi.fetchCustomerFeedback().catch(() => [] as CustomerFeedback[]),
      ]);
      setCustomers(custs);
      setOrders(ords);
      setFeedbackList(fb);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load customers' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Management & Support"
        subtitle="Inspect registered customer profiles, order purchases, account status, and complaints/feedback."
        actions={
          <div className="flex items-center gap-2 bg-white dark:bg-[#101C17] p-1 rounded-xl border border-slate-200 dark:border-emerald-900/60">
            <button
              onClick={() => setTab('directory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === 'directory'
                  ? 'bg-[#176B45] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/50'
              }`}
            >
              Customers ({customers.length})
            </button>
            <button
              onClick={() => setTab('feedback')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === 'feedback'
                  ? 'bg-[#176B45] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/50'
              }`}
            >
              Complaints & Feedback ({feedbackList.filter(f => f.status === 'open').length} open)
            </button>
          </div>
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Total Customers"
          value={customers.length}
          hint={`${customers.filter(c => c.status === 'active').length} active accounts`}
          icon={<Users className="w-5 h-5" />}
        />
        <KpiCard
          label="Total Customer Orders"
          value={orders.length}
          hint={`₹${orders.reduce((s, o) => s + o.totalAmount, 0).toLocaleString('en-IN')} GMV`}
          icon={<ShoppingBag className="w-5 h-5" />}
          accent="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
        />
        <KpiCard
          label="Open Complaints / Feedback"
          value={feedbackList.filter(f => f.status === 'open' || f.status === 'in_progress').length}
          hint={`${feedbackList.length} total tickets`}
          icon={<MessageSquare className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
      </div>

      {tab === 'directory' ? (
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
      ) : (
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
    </div>
  );
};
