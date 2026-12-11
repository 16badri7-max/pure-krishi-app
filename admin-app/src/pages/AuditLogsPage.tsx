import React, { useEffect, useMemo, useState } from 'react';
import { FileSearch, Download, Search, Eye } from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import {
  AdminModal,
  DataCard,
  EmptyState,
  FeedbackBanner,
  PageHeader,
  StatusBadge,
} from '../components/ui/Primitives';
import type { AuditLogRecord } from '../types/admin';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminApi
      .fetchAuditLogs(250)
      .then(setLogs)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load audit logs'))
      .finally(() => setLoading(false));
  }, []);

  const entities = useMemo(() => Array.from(new Set(logs.map(l => l.entityType))), [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter(l => {
      const matchQ =
        !q ||
        l.action.toLowerCase().includes(q) ||
        (l.actorName || '').toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q);
      const matchEnt = entityFilter === 'all' || l.entityType === entityFilter;
      return matchQ && matchEnt;
    });
  }, [logs, search, entityFilter]);

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pure-krishi-audit-logs-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Activity Audit Logs"
        subtitle="Tamper-evident chronological trail of all admin sign-ins, approvals, price changes, and status mutations."
        actions={
          <button
            onClick={exportLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#101C17] border border-slate-200 dark:border-emerald-900/60 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        }
      />

      {error && <FeedbackBanner feedback={{ type: 'error', message: error }} onDismiss={() => setError(null)} />}

      <DataCard
        title={`Audit Events (${filtered.length})`}
        headerRight={
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search action, actor, entity..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
            </div>
            <select
              value={entityFilter}
              onChange={e => setEntityFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
            >
              <option value="all">All Tables</option>
              {entities.map(ent => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading audit logs...</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FileSearch className="w-6 h-6" />}
            title="No audit events match filter"
            description="Admin and customer actions are recorded automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor & Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3 text-right">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                {filtered.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-emerald-950/20">
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold">{log.actorName || 'System'}</div>
                      <div className="text-[10px] text-slate-400">{log.actorRole || 'system'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone="emerald">{log.action}</StatusBadge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {log.entityType} ({log.entityId.slice(0, 12)})
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/50"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataCard>

      <AdminModal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit Event: ${selectedLog?.action || ''}`}
        subtitle={selectedLog ? `${selectedLog.entityType} • ${selectedLog.entityId}` : ''}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div>
              <strong>Old Values</strong>
              <pre className="mt-1 p-3 rounded-xl bg-slate-900 text-amber-300 text-[11px] overflow-x-auto">
                {JSON.stringify(selectedLog.oldValues || {}, null, 2)}
              </pre>
            </div>
            <div>
              <strong>New Values</strong>
              <pre className="mt-1 p-3 rounded-xl bg-slate-900 text-emerald-300 text-[11px] overflow-x-auto">
                {JSON.stringify(selectedLog.newValues || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
};
