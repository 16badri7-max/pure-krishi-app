import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Send } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { useAdminRealtime } from '../lib/useAdminRealtime';
import { useAdminAuth } from '../lib/auth';
import { canPerformAdminAction } from '../lib/rbac';
import {
  AdminModal,
  DataCard,
  EmptyState,
  FeedbackBanner,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type { AdminNotification } from '../types/admin';

export const NotificationsPage: React.FC = () => {
  const { user } = useAdminAuth();
  const canBroadcast = canPerformAdminAction(user?.role, 'send_broadcast_notifications');

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [form, setForm] = useState({
    recipientRole: 'all',
    type: 'info',
    title: '',
    message: '',
  });
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const items = await adminApi.fetchNotifications();
      setNotifications(items);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load notifications' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useAdminRealtime(['notifications'], load);

  const handleMarkRead = async (id: string) => {
    try {
      await adminApi.markNotificationRead(id);
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to mark notification read' });
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.broadcastNotification(form);
      setComposeOpen(false);
      setForm({ recipientRole: 'all', type: 'info', title: '', message: '' });
      setBanner({ type: 'success', message: 'Notification dispatched via shared database.' });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Broadcast failed' });
    }
  };

  const visible = notifications.filter(n => (filter === 'unread' ? !n.isRead : true));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Real-Time Notifications Centre"
        subtitle="System alerts, order updates, verification notices, and cross-portal broadcasts."
        actions={
          canBroadcast && (
            <button
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B45] text-white text-xs font-bold"
            >
              <Send className="w-3.5 h-3.5" /> Broadcast Notification
            </button>
          )
        }
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <DataCard
        title={`Notification Feed (${visible.length})`}
        headerRight={
          <div className="flex gap-1.5">
            {(['all', 'unread'] as const).map(k => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                  filter === k
                    ? 'bg-[#176B45] text-white'
                    : 'bg-slate-100 dark:bg-[#09120E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        }
      >
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading notifications...</div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6" />}
            title="All caught up"
            description="No notifications match your current filter."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-emerald-950">
            {visible.map(n => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 text-xs ${
                  !n.isRead ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{n.title}</span>
                    <StatusBadge tone="indigo">{n.type}</StatusBadge>
                    {n.recipientRole && <StatusBadge tone="slate">Target: {n.recipientRole}</StatusBadge>}
                    {!n.isRead && <StatusBadge tone="amber">Unread</StatusBadge>}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString('en-IN')}</p>
                </div>
                {!n.isRead && (
                  <button
                    onClick={() => void handleMarkRead(n.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/60 font-bold shrink-0"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </DataCard>

      <AdminModal isOpen={composeOpen} onClose={() => setComposeOpen(false)} title="Broadcast Notification">
        <form onSubmit={handleBroadcast} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Target Role</label>
              <select
                value={form.recipientRole}
                onChange={e => setForm(f => ({ ...f, recipientRole: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="all">All Users</option>
                <option value="farmer">Farmers</option>
                <option value="customer">Customers</option>
                <option value="warehouse_staff">Warehouse Staff</option>
                <option value="agricultural_expert">Agricultural Experts</option>
                <option value="delivery_partner">Delivery Partners</option>
                <option value="operations_admin">Operations Admins</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Notification Type</label>
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
              >
                <option value="info">General Info</option>
                <option value="alert">Operational Alert</option>
                <option value="order">Order Update</option>
                <option value="verification">Verification Notice</option>
                <option value="expert">Agronomy Advisory</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Title *</label>
            <input
              required
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Message *</label>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end pt-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Send Broadcast
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
