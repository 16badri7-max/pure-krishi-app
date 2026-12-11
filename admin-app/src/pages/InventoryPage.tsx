import React, { useEffect, useState } from 'react';
import { Boxes, CheckCircle2, XCircle, ArrowLeftRight, Edit2, Search } from 'lucide-react';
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
  InventoryMovement,
  StockSubmission,
  WarehouseInventoryItem,
  WarehouseRecord,
} from '../types/admin';

export const InventoryPage: React.FC = () => {
  const { user } = useAdminAuth();
  const canAdjust = canPerformAdminAction(user?.role, 'adjust_inventory');

  const [tab, setTab] = useState<'stock_queue' | 'inventory' | 'movements'>('stock_queue');
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [inventory, setInventory] = useState<WarehouseInventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [stockSubs, setStockSubs] = useState<StockSubmission[]>([]);
  const [search, setSearch] = useState('');
  const [adjustItem, setAdjustItem] = useState<WarehouseInventoryItem | null>(null);
  const [newQty, setNewQty] = useState(0);
  const [reason, setReason] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminApi.fetchWarehouseAndInventory();
      setWarehouses(data.warehouses);
      setInventory(data.inventory);
      setMovements(data.movements);
      setStockSubs(data.stockSubmissions);
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load inventory' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleStockDecision = async (sub: StockSubmission, decision: 'approved' | 'rejected') => {
    if (!canAdjust) return;
    try {
      await adminApi.reviewStockSubmission(
        sub.id,
        decision,
        decision === 'approved' ? 'Verified inbound harvest quantity' : 'Rejected at QC dock',
      );
      setBanner({
        type: 'success',
        message: `Stock submission for ${sub.productName} (+${sub.submittedQuantity} ${sub.unit}) ${decision}.`,
      });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Stock approval failed' });
    }
  };

  const handleAdjustSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem || !canAdjust) return;
    try {
      await adminApi.adjustInventoryQuantity(adjustItem, Number(newQty), reason || 'Manual audit adjustment');
      setAdjustItem(null);
      setBanner({ type: 'success', message: `Adjusted stock for ${adjustItem.productName} & logged movement.` });
      await load();
    } catch (err) {
      setBanner({ type: 'error', message: err instanceof Error ? err.message : 'Adjustment failed' });
    }
  };

  const pendingStock = stockSubs.filter(s => s.status === 'pending');
  const filteredInv = inventory.filter(
    i =>
      i.productName.toLowerCase().includes(search.toLowerCase()) ||
      i.batchId.toLowerCase().includes(search.toLowerCase()) ||
      i.farmerName.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory & Harvest Stock Control"
        subtitle="Approve farmer harvest stock submissions, monitor warehouse batches, and audit stock movements."
      />

      <FeedbackBanner feedback={banner} onDismiss={() => setBanner(null)} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Pending Stock Submissions"
          value={pendingStock.length}
          hint={`${stockSubs.length} total harvest submissions`}
          icon={<Boxes className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
        />
        <KpiCard
          label="Available Warehouse Stock"
          value={`${inventory.reduce((s, i) => s + i.availableQuantityKg, 0).toLocaleString('en-IN')} kg`}
          hint={`${inventory.reduce((s, i) => s + i.reservedQuantityKg, 0).toLocaleString('en-IN')} kg reserved`}
          icon={<Boxes className="w-5 h-5" />}
        />
        <KpiCard
          label="Recent Movements Logged"
          value={movements.length}
          hint="Inbound, reservations & adjustments"
          icon={<ArrowLeftRight className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['stock_queue', `Stock Submissions (${pendingStock.length} pending)`],
            ['inventory', `Batch Inventory (${inventory.length})`],
            ['movements', `Movement Ledger (${movements.length})`],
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

      {tab === 'stock_queue' && (
        <DataCard
          title="Farmer Stock Submissions"
          subtitle="Approving adds stock directly to products & logs inbound inventory movement"
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading stock queue...</div>
          ) : stockSubs.length === 0 ? (
            <EmptyState
              icon={<Boxes className="w-6 h-6" />}
              title="No farmer stock submissions"
              description="Stock updates submitted from the Farmer Portal will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {stockSubs.map(sub => (
                <div key={sub.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{sub.productName}</span>
                      <StatusBadge
                        tone={sub.status === 'approved' ? 'emerald' : sub.status === 'rejected' ? 'rose' : 'amber'}
                      >
                        {sub.status}
                      </StatusBadge>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      Farmer: <strong>{sub.farmerName}</strong> • Qty:{' '}
                      <strong>
                        +{sub.submittedQuantity} {sub.unit}
                      </strong>{' '}
                      • Harvest: {sub.harvestDate} • Grade: {sub.expectedGrade || 'Standard'}
                    </p>
                    {sub.notes && <p className="text-slate-500">{sub.notes}</p>}
                  </div>
                  {canAdjust && sub.status === 'pending' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => void handleStockDecision(sub, 'rejected')}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                      <button
                        onClick={() => void handleStockDecision(sub, 'approved')}
                        className="px-3.5 py-1.5 rounded-xl bg-[#176B45] text-white font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Approve Stock
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      {tab === 'inventory' && (
        <DataCard
          title="Warehouse Batch Inventory"
          headerRight={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search product, batch, farmer..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#09120E]"
              />
            </div>
          }
        >
          {filteredInv.length === 0 ? (
            <EmptyState
              icon={<Boxes className="w-6 h-6" />}
              title="No inventory batches found"
              description="Approved warehouse harvest inventory batches appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#0C1612] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Product & Batch</th>
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3">Farmer</th>
                    <th className="px-4 py-3">Available</th>
                    <th className="px-4 py-3">Reserved</th>
                    <th className="px-4 py-3 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950">
                  {filteredInv.map(item => {
                    const wh = warehouses.find(w => w.id === item.warehouseId);
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3">
                          <div className="font-bold">{item.productName}</div>
                          <div className="font-mono text-[11px] text-[#176B45] dark:text-emerald-400">
                            {item.batchId} • {item.grade}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {wh ? `${wh.name} (${wh.city})` : item.warehouseId.slice(0, 8)}
                        </td>
                        <td className="px-4 py-3">{item.farmerName}</td>
                        <td className="px-4 py-3 font-extrabold text-[#176B45] dark:text-emerald-400">
                          {item.availableQuantityKg} kg
                        </td>
                        <td className="px-4 py-3">{item.reservedQuantityKg} kg</td>
                        <td className="px-4 py-3 text-right">
                          {canAdjust && (
                            <button
                              onClick={() => {
                                setAdjustItem(item);
                                setNewQty(item.availableQuantityKg);
                                setReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-emerald-950/60 font-bold"
                            >
                              <Edit2 className="w-3.5 h-3.5" /> Adjust
                            </button>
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

      {tab === 'movements' && (
        <DataCard title="Inventory Movement Ledger" subtitle="Immutable audit trail of warehouse stock movements">
          {movements.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="w-6 h-6" />}
              title="No inventory movements recorded"
              description="Inbound harvests, reservations, dispatches, and adjustments will appear here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-950">
              {movements.map(m => (
                <div key={m.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">{m.movementType}</div>
                    <div className="text-slate-500">
                      Batch: {m.batchId || 'N/A'} • {new Date(m.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <StatusBadge tone="emerald">{m.quantityKg} kg</StatusBadge>
                </div>
              ))}
            </div>
          )}
        </DataCard>
      )}

      <AdminModal
        isOpen={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Adjust Stock: ${adjustItem?.productName || ''}`}
      >
        <form onSubmit={handleAdjustSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold mb-1">New Available Quantity (kg)</label>
            <input
              type="number"
              min={0}
              required
              value={newQty}
              onChange={e => setNewQty(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Adjustment Reason *</label>
            <input
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="e.g. Spoilage reconciliation / cycle count"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#09120E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#176B45] text-white font-bold">
              Commit Adjustment
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
};
